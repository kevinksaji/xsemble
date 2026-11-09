import "./src/env";

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-hosted in Docker (and Kubernetes later) — see Dockerfile.
  output: "standalone",
  // Cache Components is deliberately off: every page is per-user and session-gated,
  // so it would add Suspense/`instant` ceremony with no caching benefit.
  serverExternalPackages: ["@node-rs/argon2", "exceljs"],
  experimental: {
    authInterrupts: true,
    serverActions: {
      // Excel imports are read by Server Actions; keep headroom over MAX_UPLOAD_MB (10 MB by
      // default). File Upload cells go through the /api/files route handlers instead (1.3).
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
