import type { Instrumentation } from "next";

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Skip during `next build` — there's no database to talk to.
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const { bootstrap } = await import("./lib/bootstrap");
  await bootstrap();
}

/**
 * Logs every error the Next.js server catches (rendering, route handlers, server actions, proxy)
 * with its `digest`, the identifier an error page shows the user, so a report can be matched to
 * its log entry. Failures `defineAction` turns into results never reach here; it logs those.
 */
export const onRequestError: Instrumentation.onRequestError = async (
  err,
  request,
  context,
) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { logger } = await import("./lib/logger");
  const digest =
    typeof err === "object" && err !== null && "digest" in err
      ? String(err.digest)
      : undefined;
  logger.error(
    {
      err,
      digest,
      method: request.method,
      // The route's file path, not the URL: a URL can carry a secret (setup links do).
      routePath: context.routePath,
      routeType: context.routeType,
    },
    "Request failed",
  );
};
