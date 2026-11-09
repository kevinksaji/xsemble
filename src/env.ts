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
    UPLOAD_DIR: z.string().default("./uploads"),
    MAX_UPLOAD_MB: z.coerce.number().int().positive().default(10),
    // Set on Vercel (Blob store connected): File Upload cells go to Vercel Blob instead of disk.
    BLOB_READ_WRITE_TOKEN: z.string().optional(),
    // Bearer secret Vercel Cron sends to /api/cron/deadlines (also set it on any external pinger).
    CRON_SECRET: z.string().min(16).optional(),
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
