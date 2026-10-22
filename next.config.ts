import "./src/env";

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-hosted in Docker (and Kubernetes later) — see Dockerfile.
  output: "standalone",
  // Cache Components is deliberately off: every page is per-user and session-gated,
  // so it would add Suspense/`instant` ceremony with no caching benefit. See docs/PLAN.md.
  serverExternalPackages: ["@node-rs/argon2", "exceljs"],
  experimental: {
    authInterrupts: true,
    serverActions: {
      // File Upload cells and Excel imports go through actions / route handlers (1.3 ~10 MB)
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
