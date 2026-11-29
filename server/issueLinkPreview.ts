import { Resolver } from "node:dns/promises";
import { get as httpGet, type IncomingMessage } from "node:http";
import { get as httpsGet } from "node:https";
import { BlockList, isIP } from "node:net";
import { loadBuffer } from "cheerio";
import { issueLinkCard } from "../shared/issueLinkCard";

const blocked = new BlockList();
for (const [address, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(address, bits, "ipv4");

const MAX_HEAD_BYTES = 192 * 1024;
const redirects = new Set([301, 302, 303, 307, 308]);

export function parseIssueLinkMetadata(html: Buffer, href: string) {
  const $ = loadBuffer(html);
  function readMeta(...keys: string[]) {
    for (const key of keys) {
      const value = $(`head meta[property="${key}"], head meta[name="${key}"]`).first().attr("content")?.trim();
      if (value) return value;
    }
  }
  return issueLinkCard({
    href,
    siteName: readMeta("og:site_name", "application-name"),
    description: readMeta("og:description", "description", "twitter:description"),
  });
}

async function getPublicPage(url: URL, signal: AbortSignal) {
  const host = url.hostname.replace(/\.$/, "");
  if (!host.includes(".") || isIP(host) || url.port || url.username || url.password) return null;
  const resolver = new Resolver({ timeout: 1400, tries: 1 });
  const addresses = await resolver.resolve4(host);
  if (!addresses.length || addresses.some(address => blocked.check(address, "ipv4"))) return null;
  signal.throwIfAborted();

  return new Promise<IncomingMessage>((resolve, reject) => {
    const get = url.protocol === "https:" ? httpsGet : httpGet;
    // Pin the validated address while keeping the URL hostname for TLS and Host.
    const request = get(url, {
      signal,
      agent: false,
      family: 4,
      lookup: (_name, _options, callback) => callback(null, addresses[0], 4),
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "Accept-Encoding": "identity",
        "User-Agent": "ContentsViewLinkPreview/1.0",
      },
    }, resolve);
    request.on("error", reject);
  });
}

export async function fetchIssueLinkPreview(href: string) {
  const fallback = issueLinkCard({ href });
  if (!fallback) return null;
  const signal = AbortSignal.timeout(4500);
  let target = new URL(fallback.href);

  try {
    for (let hop = 0; hop <= 2; hop++) {
      if (!issueLinkCard({ href: target.href })) break;
      const response = await getPublicPage(target, signal);
      if (!response) break;
      if (redirects.has(response.statusCode ?? 0) && response.headers.location) {
        response.destroy();
        target = new URL(response.headers.location, target);
        continue;
      }
      if (response.statusCode !== 200 || !/^(text\/html|application\/xhtml\+xml)\b/i.test(response.headers["content-type"] ?? "")) {
        response.destroy();
        break;
      }
      const chunks: Buffer[] = [];
      let bytes = 0;
      let tail = "";
      for await (const chunk of response) {
        const part = Buffer.from(chunk).subarray(0, MAX_HEAD_BYTES - bytes);
        chunks.push(part);
        bytes += part.length;
        const boundary = tail + part.toString();
        if (bytes >= MAX_HEAD_BYTES || /<\/head\s*>/i.test(boundary)) break;
        tail = boundary.slice(-16);
      }
      return parseIssueLinkMetadata(Buffer.concat(chunks, bytes), fallback.href) ?? fallback;
    }
  } catch {
    // An unavailable or incompatible site can still be attached as a link.
  }
  return fallback;
}
