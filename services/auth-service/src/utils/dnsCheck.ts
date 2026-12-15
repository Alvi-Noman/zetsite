// Works out whether a merchant's domain points at this platform, by asking
// the domain's own nameservers as well as the big public resolvers. A single
// cached resolver isn't enough: after it has once answered "no such record" it
// can keep saying so for an hour or more after the merchant has fixed it.
import { promises as dns } from 'dns';
import { BlockList } from 'net';

const { Resolver } = dns;
type DnsResolver = InstanceType<typeof Resolver>;

export type DnsState = 'here' | 'elsewhere' | 'proxied' | 'missing' | 'unreachable';

export interface DnsSource {
  id: string;
  name: string;
  state: DnsState;
}

export interface DnsInspection {
  connected: boolean;
  /** What is wrong, according to the most authoritative source that answered. */
  problem: Exclude<DnsState, 'here'> | null;
  sources: DnsSource[];
  /** The domain's own nameservers, or the default resolver if they can't be reached. */
  resolver: DnsResolver;
}

const PUBLIC_RESOLVERS = [
  { id: 'google', name: 'Google', ip: '8.8.8.8' },
  { id: 'cloudflare', name: 'Cloudflare', ip: '1.1.1.1' },
  { id: 'quad9', name: 'Quad9', ip: '9.9.9.9' },
  { id: 'opendns', name: 'OpenDNS', ip: '208.67.222.222' },
];

function blockList(ranges: string[]): BlockList {
  const list = new BlockList();
  for (const range of ranges) {
    const [ip, bits] = range.split('/');
    list.addSubnet(ip, Number(bits));
  }
  return list;
}

// https://www.cloudflare.com/ips-v4: a domain answering from these has
// Cloudflare's proxy switched on, which hides where it really points.
const CLOUDFLARE = blockList([
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18',
  '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17',
  '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
]);

// A merchant chooses their own nameservers, so never let one send our
// lookups into the internal network.
const PRIVATE = blockList([
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16',
  '172.16.0.0/12', '192.168.0.0/16', '198.18.0.0/15', '224.0.0.0/3',
]);

function resolverFor(servers?: string[]): DnsResolver {
  const resolver = new Resolver({ timeout: 2000, tries: 1 });
  if (servers) resolver.setServers(servers);
  return resolver;
}

async function ownNameservers(domain: string): Promise<DnsResolver | null> {
  const resolver = resolverFor();
  // A subdomain is normally served by its parent's nameservers. Skip asking
  // for the NS of a name that is a CNAME: the answer is the target's.
  const isAlias = await resolver.resolveCname(domain).then(() => true, () => false);
  const labels = domain.split('.');
  for (let i = isAlias ? 1 : 0; labels.length - i >= 2; i += 1) {
    const names = await resolver.resolveNs(labels.slice(i).join('.')).catch(() => []);
    if (names.length === 0) continue;
    const found = await Promise.all(names.slice(0, 3).map((ns) => resolver.resolve4(ns).catch(() => [])));
    const ips = found.flat().filter((ip) => !PRIVATE.check(ip));
    return ips.length ? resolverFor(ips) : null;
  }
  return null;
}

async function lookUp(resolver: DnsResolver, domain: string, root: string, rootIps: string[]): Promise<DnsState> {
  const [cname, a] = await Promise.allSettled([resolver.resolveCname(domain), resolver.resolve4(domain)]);
  const targets = cname.status === 'fulfilled' ? cname.value.map((c) => c.toLowerCase().replace(/\.$/, '')) : [];
  const ips = a.status === 'fulfilled' ? a.value : [];

  if (targets.some((t) => t === root || t.endsWith(`.${root}`))) return 'here';
  if (ips.some((ip) => rootIps.includes(ip))) return 'here';
  if (ips.length > 0 && ips.every((ip) => CLOUDFLARE.check(ip))) return 'proxied';
  if (targets.length > 0 || ips.length > 0) return 'elsewhere';

  const answered = [cname, a].some(
    (r) => r.status === 'rejected' && ['ENOTFOUND', 'ENODATA'].includes((r.reason as NodeJS.ErrnoException).code ?? ''),
  );
  return answered ? 'missing' : 'unreachable';
}

/** The platform's own IPs, looked up live so they never go stale. */
export async function platformIps(root: string): Promise<string[]> {
  return resolverFor()
    .resolve4(root)
    .catch(() => resolverFor(PUBLIC_RESOLVERS.map((r) => r.ip)).resolve4(root))
    .catch(() => []);
}

export async function inspectDns(domain: string, root: string): Promise<DnsInspection> {
  const [own, rootIps] = await Promise.all([ownNameservers(domain), platformIps(root)]);
  const sources: DnsSource[] = await Promise.all([
    (async () => ({
      id: 'own',
      name: 'Your DNS provider',
      state: own ? await lookUp(own, domain, root, rootIps) : ('unreachable' as const),
    }))(),
    ...PUBLIC_RESOLVERS.map(async ({ id, name, ip }) => ({
      id,
      name,
      state: await lookUp(resolverFor([ip]), domain, root, rootIps),
    })),
  ]);

  const connected = sources.some((s) => s.state === 'here');
  const firstAnswer = sources.find((s) => s.state !== 'unreachable')?.state ?? 'unreachable';
  return {
    connected,
    problem: connected || firstAnswer === 'here' ? null : firstAnswer,
    sources,
    resolver: own && sources[0].state !== 'unreachable' ? own : resolverFor(),
  };
}
