import "server-only";

import pino from "pino";

import { env } from "@/env";

/**
 * Structured logs: one JSON object per line on stdout, which is what Kubernetes log collectors
 * read. ISO timestamps and level names (not pino's numbers) keep them readable in any viewer.
 * Pass errors as `err` so pino records the stack: `logger.error({ err, ref }, "…")`.
 *
 * Credentials are redacted wherever they appear in a logged object. Never log request URLs:
 * setup links carry their token in the path.
 */
export const logger = pino({
  name: "xsemble",
  level: env.LOG_LEVEL,
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: { level: (label) => ({ level: label }) },
  redact: {
    paths: [
      "password",
      "*.password",
      "passwordHash",
      "*.passwordHash",
      "token",
      "*.token",
      "headers.cookie",
      "headers.authorization",
      "*.headers.cookie",
      "*.headers.authorization",
    ],
    censor: "[redacted]",
  },
});
