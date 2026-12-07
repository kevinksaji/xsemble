import { describe, expect, it } from "vitest";

import { clientIpFrom } from "./client-ip";

describe("clientIpFrom", () => {
  it("reads the entry the trusted proxies added, not the client's own", () => {
    // The client forged 1.1.1.1; the ingress appended the real peer address.
    expect(clientIpFrom("1.1.1.1, 203.0.113.7", 1)).toBe("203.0.113.7");
    // A load balancer appended the client, then the ingress appended the load balancer.
    expect(clientIpFrom("1.1.1.1, 203.0.113.7, 10.0.0.5", 2)).toBe(
      "203.0.113.7",
    );
  });

  it("uses a single entry set by Next.js or the ingress", () => {
    expect(clientIpFrom("::1", 1)).toBe("::1");
  });

  it("returns null when the proxies did not add enough entries", () => {
    expect(clientIpFrom(null, 1)).toBeNull();
    expect(clientIpFrom(" , ", 1)).toBeNull();
    expect(clientIpFrom("203.0.113.7", 2)).toBeNull();
  });

  it("returns null when the entry is not an IP address", () => {
    expect(clientIpFrom("unknown", 1)).toBeNull();
    expect(clientIpFrom("203.0.113.7:51234", 1)).toBeNull();
  });
});
