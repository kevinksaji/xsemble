/**
 * Applies pending migrations during a Vercel production deploy (`npm run vercel-build`), after
 * `next build` has succeeded: a failed build leaves the database alone, and a failed migration
 * (rolled back) fails the deploy, so the previous version keeps serving.
 *
 * Preview and development deploys skip it, so an unmerged branch never changes the production
 * schema. Kubernetes runs `npm run migrate` as its own Job instead (README).
 */
const target = process.env.VERCEL_ENV;

if (target === "production") {
  // Runs the migration script, which exits non-zero (failing the deploy) if anything goes wrong.
  void import("./migrate");
} else {
  console.info(
    `Skipping migrations: VERCEL_ENV is ${target ?? "not set"}, not production.`,
  );
}
