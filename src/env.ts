import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  server: {
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    DATABASE_URL: z.url(),
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
    APP_URL: z.url().default("http://localhost:3000"),
    SUPER_ADMIN_NAME: z.string().trim().optional(),
    SUPER_ADMIN_EMAIL: z.email().optional(),
    SUPER_ADMIN_PASSWORD: z.string().optional(),
    // How many proxies in front of the app append to X-Forwarded-For (7.1 sign-in limits). 1 for
    // `next dev` / `next start` alone, or behind one ingress; 2 with a load balancer in front of it.
    TRUSTED_PROXY_COUNT: z.coerce.number().int().min(1).max(10).default(1),
    // In-app scheduled jobs (development / Docker Compose); 0 on Kubernetes, which uses a CronJob.
    DEADLINE_SWEEP_INTERVAL_SECONDS: z.coerce.number().int().min(0).default(60),
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
  },
  client: {},
  experimental__runtimeEnv: {},
  skipValidation: process.env.SKIP_ENV_VALIDATION === "true",
  emptyStringAsUndefined: true,
});
