import "./src/env";

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-hosted in Docker (and Kubernetes later) — see Dockerfile.
  output: "standalone",
  // Cache Components is deliberately off: every page is per-user and session-gated,
  // so it would add Suspense/`instant` ceremony with no caching benefit.
  serverExternalPackages: ["@node-rs/argon2", "exceljs"],
  experimental: {
    // Next.js's agent-assisted upgrades: offer security releases only.
    agentUpgrade: "security",
    authInterrupts: true,
    serverActions: {
      // Excel and CSV files are read by Server Actions; keep headroom over the 10 MB limit
      // `src/lib/spreadsheet.ts` enforces, so an oversized file gets that clear message.
      bodySizeLimit: "12mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
