import { isIP } from "node:net";

/**
 * 7.1 — the client's IP address for sign-in rate limits, from `X-Forwarded-For`.
 *
 * Each proxy appends the address it received the request from, so only the entries the trusted
 * proxies added are reliable; anything to their left was sent by the client and can be forged.
 * The client is therefore the entry `trustedProxies` places from the right:
 * - `next start` / `next dev` alone: Next.js sets the header to the socket address when the
 *   request has none, so 1.
 * - Behind one ingress controller, which appends its peer's address: 1.
 * - Behind a load balancer and then the ingress (each appending): 2.
 * Never the leftmost entry, which is whatever the client chose to send.
 *
 * Returns null when the header has fewer entries than that, which means the proxies are not set
 * up as `TRUSTED_PROXY_COUNT` says, or when that entry is not an IP address (it is stored as
 * `inet`, which refuses anything else). With null, the per-IP limit is skipped and the account
 * lockout still applies.
 */
export function clientIpFrom(
  forwardedFor: string | null,
  trustedProxies: number,
): string | null {
  const entries = (forwardedFor ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  const ip = entries.at(-trustedProxies);
  return ip && isIP(ip) ? ip : null;
}
