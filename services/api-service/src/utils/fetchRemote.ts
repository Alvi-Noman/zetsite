import http from 'http';
import https from 'https';
import net from 'net';
import { lookup as dnsLookup, type LookupAddress } from 'dns';

// Downloads a file from an address a merchant typed. The server can reach
// machines the merchant can't (the database, other services), so only public
// addresses are allowed. The check runs inside the connection's own DNS
// lookup, so the address that was checked is the one that is used.

const MAX_BYTES = 25 * 1024 * 1024;
const TIMEOUT_MS = 12_000;
const MAX_REDIRECTS = 4;

const blocked = new net.BlockList();
for (const [range, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24],
  ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blocked.addSubnet(range, bits, 'ipv4');
// Only global unicast IPv6 (2000::/3) is let through; these are inside it but wrap an IPv4 address.
for (const [range, bits] of [['2001::', 32], ['2002::', 16], ['2001:db8::', 32]] as const) blocked.addSubnet(range, bits, 'ipv6');
const globalV6 = new net.BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');

export function isPublicAddress(ip: string): boolean {
  if (net.isIPv4(ip)) return !blocked.check(ip, 'ipv4');
  return net.isIPv6(ip) && globalV6.check(ip, 'ipv6') && !blocked.check(ip, 'ipv6');
}

const publicLookup: net.LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (err, addresses: LookupAddress[]) => {
    if (err) return callback(err, '', 4);
    const safe = addresses.filter((a) => isPublicAddress(a.address));
    if (!safe.length) return callback(new Error('Address not allowed'), '', 4);
    if (options.all) (callback as unknown as (e: null, a: LookupAddress[]) => void)(null, safe);
    else callback(null, safe[0].address, safe[0].family);
  });
};

function get(url: URL, deadline: AbortSignal, accept: string): Promise<{ redirect: string } | { body: Buffer; mimetype: string }> {
  return new Promise((resolve, reject) => {
    const host = url.hostname.replace(/^\[|\]$/g, '');
    // An address written as numbers never goes through the lookup above.
    if (!/^https?:$/.test(url.protocol) || (url.port && !['80', '443'].includes(url.port)) || (net.isIP(host) && !isPublicAddress(host))) {
      reject(new Error('Address not allowed'));
      return;
    }
    const req = (url.protocol === 'https:' ? https : http).get(
      url,
      { lookup: publicLookup, signal: deadline, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; product-import)', Accept: accept, 'Accept-Language': 'en' } },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.destroy();
          resolve({ redirect: res.headers.location });
          return;
        }
        if (status !== 200 || Number(res.headers['content-length']) > MAX_BYTES) {
          res.destroy();
          reject(new Error(status !== 200 ? `The website answered ${status}` : 'The file is too big'));
          return;
        }
        const parts: Buffer[] = [];
        let size = 0;
        res.on('data', (part: Buffer) => {
          size += part.length;
          if (size > MAX_BYTES) res.destroy(new Error('The file is too big'));
          else parts.push(part);
        });
        res.on('end', () => resolve({ body: Buffer.concat(parts), mimetype: String(res.headers['content-type'] ?? '').split(';')[0] }));
        res.on('error', reject);
      },
    );
    req.on('error', reject);
  });
}

export async function fetchRemoteFile(address: string, accept = 'image/*,video/*;q=0.8,*/*;q=0.5'): Promise<{ body: Buffer; mimetype: string; name: string }> {
  const deadline = AbortSignal.timeout(TIMEOUT_MS);
  let url = new URL(address);
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const answer = await get(url, deadline, accept);
    if ('body' in answer) {
      let name = url.pathname.split('/').pop() ?? '';
      try {
        name = decodeURIComponent(name);
      } catch {
        // Not valid encoding; keep it as written.
      }
      return { ...answer, name: name.slice(0, 200) || 'Picture' };
    }
    url = new URL(answer.redirect, url);
  }
  throw new Error('Too many redirects');
}
