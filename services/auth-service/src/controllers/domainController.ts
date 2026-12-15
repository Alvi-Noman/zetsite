import type { Request, Response } from 'express';
import { promises as dns } from 'dns';
import tls from 'tls';
import { ObjectId } from 'mongodb';
import { getDb } from '../utils/db.js';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { defaultHost, displayRoot, primaryHost } from '../utils/storeHosts.js';
import { inspectDns, platformIps, type DnsInspection } from '../utils/dnsCheck.js';

const MAX_DOMAINS_PER_STORE = 5;

function normalizeDomain(input: string): string | null {
  let host = input.trim().toLowerCase();
  // Accept a pasted URL as well as a bare hostname — Shopify's own "Connect
  // existing domain" field does the same.
  host = host.replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
  if (!/^[a-z0-9]([a-z0-9-]{0,62}\.)+[a-z]{2,}$/.test(host)) return null;
  return host;
}

function isReserved(domain: string): boolean {
  const root = displayRoot();
  return domain === root || domain.endsWith(`.${root}`);
}

function isApexDomain(domain: string): boolean {
  return domain.split('.').length === 2;
}

interface DnsRecordDiff {
  type: 'A' | 'CNAME';
  name: string;
  currentValue: string | null;
  targetValue: string;
  action: 'add' | 'update';
}

type Lookup = DnsInspection['resolver'];

async function currentCname(resolver: Lookup, fqdn: string): Promise<string | null> {
  try {
    const targets = await resolver.resolveCname(fqdn);
    return targets[0]?.toLowerCase().replace(/\.$/, '') ?? null;
  } catch {
    return null;
  }
}

async function currentA(resolver: Lookup, fqdn: string): Promise<string | null> {
  try {
    const ips = await resolver.resolve4(fqdn);
    return ips[0] ?? null;
  } catch {
    return null;
  }
}

// Live diff between what a domain's DNS actually has right now and what it
// needs, in the same "current value -> update to" shape registrars and other
// platforms' domain-connection screens use — built from real lookups rather
// than generic prose, so a merchant sees exactly what to change.
async function computeDnsRecords(domain: string, resolver: Lookup = new dns.Resolver({ timeout: 2000, tries: 1 })): Promise<DnsRecordDiff[]> {
  // displayRoot() falls back to the product domain when SITE_ROOT_DOMAIN is
  // unset (local dev), so the setup instructions are never silently empty.
  const root = displayRoot();
  const rootIps = await platformIps(root);
  const primaryIp = rootIps[0] ?? '';

  if (isApexDomain(domain)) {
    const [currentApexA, currentWwwCname] = await Promise.all([currentA(resolver, domain), currentCname(resolver, `www.${domain}`)]);
    const records: DnsRecordDiff[] = [];
    if (currentWwwCname !== root) {
      records.push({ type: 'CNAME', name: 'www', currentValue: currentWwwCname, targetValue: root, action: currentWwwCname ? 'update' : 'add' });
    }
    if (primaryIp && currentApexA !== primaryIp) {
      records.push({ type: 'A', name: '@', currentValue: currentApexA, targetValue: primaryIp, action: currentApexA ? 'update' : 'add' });
    }
    return records;
  }

  // The DNS record's "Name" is the label relative to the *merchant's own*
  // domain (e.g. "shop" for shop.brownbazarbd.com) — never relative to our
  // root domain, since a connected domain is never actually a subdomain of
  // ours. Strips the last two dot-separated labels (registrable root +
  // TLD); good enough for the common single-part-TLD case this product
  // targets (.com/.net/.org/etc — not eTLDs like .co.uk).
  const parts = domain.split('.');
  const label = parts.slice(0, -2).join('.') || parts[0];
  const currentTarget = await currentCname(resolver, domain);
  if (currentTarget === root) return [];
  return [{ type: 'CNAME', name: label, currentValue: currentTarget, targetValue: root, action: currentTarget ? 'update' : 'add' }];
}

function serializeDomain(doc: any) {
  return {
    id: doc._id.toString(),
    domain: doc.domain,
    status: doc.status,
    createdAt: doc.createdAt,
    verifiedAt: doc.verifiedAt ?? null,
  };
}

// Whether a verified domain is already being served over HTTPS with a valid
// certificate. Caddy issues the certificate on the first HTTPS request after
// verification, so "pending" for a minute or two right after connecting is
// normal. Cached briefly so the Domains page stays fast.
const sslCache = new Map<string, { at: number; active: boolean }>();
const SSL_CACHE_MS = 5 * 60 * 1000;

async function probeSsl(domain: string): Promise<boolean> {
  // Ask our own server for this domain's certificate, not whatever address a
  // cached lookup still gives (which may be the merchant's previous host).
  const [ip] = await platformIps(displayRoot());
  return new Promise((resolve) => {
    const socket = tls.connect({ host: ip ?? domain, port: 443, servername: domain, timeout: 4000 }, () => {
      const ok = socket.authorized;
      socket.end();
      resolve(ok);
    });
    socket.on('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.on('error', () => resolve(false));
  });
}

async function sslStatus(domain: string, fresh = false): Promise<'active' | 'pending'> {
  const hit = sslCache.get(domain);
  // Only an *active* result is cached — a pending one is re-checked each time.
  if (!fresh && hit && hit.active && Date.now() - hit.at < SSL_CACHE_MS) return 'active';
  const active = await probeSsl(domain);
  sslCache.set(domain, { at: Date.now(), active });
  return active ? 'active' : 'pending';
}

// Promotes a domain waiting to become primary (autoPrimary) once its SSL
// certificate is active and the store still has no primary domain.
async function promoteIfReady(storeId: ObjectId): Promise<string | null> {
  const db = getDb();
  const waiting = await db.collection('custom_domains').findOne({ storeId, status: 'verified', autoPrimary: true });
  if (!waiting) return null;
  const store = await db.collection('stores').findOne({ _id: storeId });
  if (store?.primaryDomain) {
    await db.collection('custom_domains').updateOne({ _id: waiting._id }, { $unset: { autoPrimary: '' } });
    return null;
  }
  if ((await sslStatus(waiting.domain)) !== 'active') return null;
  await db.collection('stores').updateOne({ _id: storeId }, { $set: { primaryDomain: waiting.domain } });
  await db.collection('custom_domains').updateOne({ _id: waiting._id }, { $unset: { autoPrimary: '' } });
  return waiting.domain;
}

export async function listDomains(req: AuthenticatedRequest, res: Response) {
  const db = getDb();
  const storeId = new ObjectId(req.user!.store!.id);
  await promoteIfReady(storeId);
  const [domains, store] = await Promise.all([
    db.collection('custom_domains').find({ storeId }).sort({ createdAt: -1 }).toArray(),
    db.collection('stores').findOne({ _id: storeId }),
  ]);
  const withRecords = await Promise.all(
    domains.map(async (d) => ({
      ...serializeDomain(d),
      primary: store?.primaryDomain === d.domain,
      ssl: d.status === 'verified' ? await sslStatus(d.domain) : null,
      records: d.status === 'pending' ? await computeDnsRecords(d.domain) : [],
    })),
  );
  const slug = store?.slug ?? req.user!.store!.slug;
  res.json({
    success: true,
    // Always-on platform address (like <store>.myshopify.com).
    defaultDomain: defaultHost(slug),
    subdomain: slug,
    rootDomain: defaultHost(slug).slice(slug.length + 1),
    primaryDomain: store?.primaryDomain ?? null,
    primaryHost: primaryHost({ slug, primaryDomain: store?.primaryDomain }),
    domains: withRecords,
  });
}

// Makes a verified domain the store's primary address — every other address
// (the default subdomain, www/apex twin, other connected domains) redirects
// to it. Pass id "default" to go back to the platform subdomain.
export async function setPrimaryDomain(req: AuthenticatedRequest, res: Response) {
  const db = getDb();
  const storeId = new ObjectId(req.user!.store!.id);
  if (req.params.id === 'default') {
    await db.collection('stores').updateOne({ _id: storeId }, { $set: { primaryDomain: null } });
    res.json({ success: true, primaryDomain: null });
    return;
  }
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ success: false, message: 'Invalid id' });
    return;
  }
  const doc = await db.collection('custom_domains').findOne({ _id: new ObjectId(req.params.id), storeId });
  if (!doc) {
    res.status(404).json({ success: false, message: 'Domain not found' });
    return;
  }
  if (doc.status !== 'verified') {
    res.status(400).json({ success: false, message: 'Finish connecting this domain before making it primary' });
    return;
  }
  if ((await sslStatus(doc.domain, true)) !== 'active') {
    res.status(400).json({ success: false, message: 'The SSL certificate for this domain is still being issued — try again in a minute or two' });
    return;
  }
  await db.collection('stores').updateOne({ _id: storeId }, { $set: { primaryDomain: doc.domain } });
  res.json({ success: true, primaryDomain: doc.domain });
}

export async function addDomain(req: AuthenticatedRequest, res: Response) {
  const raw = typeof req.body?.domain === 'string' ? req.body.domain : '';
  const domain = normalizeDomain(raw);
  if (!domain) {
    res.status(400).json({ success: false, message: 'Enter a valid domain, e.g. shop.example.com' });
    return;
  }
  if (isReserved(domain)) {
    res.status(400).json({ success: false, message: 'That domain is reserved by the platform' });
    return;
  }

  const db = getDb();
  const storeId = new ObjectId(req.user!.store!.id);

  const existingForStore = await db.collection('custom_domains').countDocuments({ storeId });
  if (existingForStore >= MAX_DOMAINS_PER_STORE) {
    res.status(400).json({ success: false, message: `You can connect up to ${MAX_DOMAINS_PER_STORE} domains` });
    return;
  }

  const claimed = await db.collection('custom_domains').findOne({ domain });
  if (claimed) {
    res.status(409).json({ success: false, message: 'This domain is already connected to a store' });
    return;
  }

  const result = await db.collection('custom_domains').insertOne({
    storeId,
    domain,
    status: 'pending',
    createdAt: new Date(),
    verifiedAt: null,
  });

  const doc = await db.collection('custom_domains').findOne({ _id: result.insertedId });
  const records = await computeDnsRecords(domain);
  res.status(201).json({ success: true, domain: { ...serializeDomain(doc), records } });
}

function dnsMessage(domain: string, problem: DnsInspection['problem']): string {
  switch (problem) {
    case 'proxied':
      return `${domain} is behind Cloudflare’s proxy, so we can’t see where it points. In Cloudflare, switch the record from “Proxied” to “DNS only” (grey cloud).`;
    case 'elsewhere':
      return `${domain} still points somewhere else. Update the record shown above.`;
    case 'missing':
      return `No record for ${domain} yet. If you’ve just added it, your DNS provider may need a few minutes to publish it.`;
    default:
      return 'We couldn’t reach the DNS servers just now. We’ll try again.';
  }
}

// Checks whether the domain's DNS points at this platform: a CNAME to our root
// domain (or anything under it), or, for root domains that can't have a CNAME,
// an A record with the same IP as our root domain.
export async function verifyDomain(req: AuthenticatedRequest, res: Response) {
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ success: false, message: 'Invalid id' });
    return;
  }
  const db = getDb();
  const storeId = new ObjectId(req.user!.store!.id);
  const doc = await db.collection('custom_domains').findOne({ _id: new ObjectId(req.params.id), storeId });
  if (!doc) {
    res.status(404).json({ success: false, message: 'Domain not found' });
    return;
  }

  const check = await inspectDns(doc.domain, displayRoot());
  if (!check.connected) {
    const records = await computeDnsRecords(doc.domain, check.resolver);
    res.json({
      success: true,
      verified: false,
      message: dnsMessage(doc.domain, check.problem),
      sources: check.sources,
      records,
    });
    return;
  }

  await db
    .collection('custom_domains')
    .updateOne({ _id: doc._id }, { $set: { status: 'verified', verifiedAt: new Date() } });
  // The first domain a store connects becomes its primary, as on Shopify —
  // but only once its certificate is live, so visitors are never redirected
  // to an address that fails HTTPS. The probe also triggers Caddy to issue
  // the certificate (it does so on the first HTTPS request).
  const store = await db.collection('stores').findOne({ _id: storeId });
  const wantsPrimary = !store?.primaryDomain;
  if (wantsPrimary) await db.collection('custom_domains').updateOne({ _id: doc._id }, { $set: { autoPrimary: true } });
  const ssl = await sslStatus(doc.domain, true);
  const madePrimary = await promoteIfReady(storeId);
  res.json({ success: true, verified: true, domain: doc.domain, ssl, primary: madePrimary === doc.domain });
}

export async function deleteDomain(req: AuthenticatedRequest, res: Response) {
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ success: false, message: 'Invalid id' });
    return;
  }
  const db = getDb();
  const storeId = new ObjectId(req.user!.store!.id);
  const doc = await db.collection('custom_domains').findOne({ _id: new ObjectId(req.params.id), storeId });
  if (!doc) {
    res.status(404).json({ success: false, message: 'Domain not found' });
    return;
  }
  await db.collection('custom_domains').deleteOne({ _id: doc._id });
  // Removing the primary domain falls back to the default subdomain.
  await db.collection('stores').updateOne({ _id: storeId, primaryDomain: doc.domain }, { $set: { primaryDomain: null } });
  sslCache.delete(doc.domain);
  res.json({ success: true });
}

// An apex connection's setup instructions also tell the merchant to point
// `www` here as a companion record (see computeDnsRecords), but a merchant
// only ever registers the one hostname they typed (e.g. "brownbazarbd.com")
// as a `custom_domains` entry — never "www.brownbazarbd.com" separately. So
// both the TLS gate and store resolution below need to treat the bare and
// www-prefixed forms of a connected domain as the same connection, or the
// www form would fail to even get a certificate despite DNS being set up
// exactly as instructed.
function domainVariants(host: string): string[] {
  const bare = host.startsWith('www.') ? host.slice(4) : host;
  return [bare, `www.${bare}`];
}

// Internal, unauthenticated lookup used by api-service and the storefront
// app to resolve a request's Host header to a store when it isn't a
// `*.<rootDomain>` subdomain — i.e. it's a connected custom domain.
export async function resolveDomain(req: Request, res: Response) {
  const host = typeof req.query.host === 'string' ? req.query.host.toLowerCase().split(':')[0] : '';
  if (!host) {
    res.status(400).json({ success: false, message: 'host is required' });
    return;
  }

  const db = getDb();
  const doc = await db.collection('custom_domains').findOne({ domain: { $in: domainVariants(host) }, status: 'verified' });
  if (!doc) {
    res.status(404).json({ success: false, message: 'No store connected to this domain' });
    return;
  }

  const store = await db.collection('stores').findOne({ _id: doc.storeId });
  if (!store) {
    res.status(404).json({ success: false, message: 'Store not found' });
    return;
  }

  res.json({ success: true, slug: store.slug });
}

// Caddy's on_demand_tls "ask" directive calls this before issuing a
// certificate — a connected-but-not-yet-verified domain doesn't get one,
// closing off cert issuance as a way to probe/claim domains you don't
// control.
export async function isDomainConnected(domain: string): Promise<boolean> {
  const db = getDb();
  const doc = await db
    .collection('custom_domains')
    .findOne({ domain: { $in: domainVariants(domain.toLowerCase()) }, status: 'verified' });
  return !!doc;
}
