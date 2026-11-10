/**
 * Liveness probe: the server process is up and answering. Deliberately does not touch the
 * database, so a database outage makes pods unready (see ./ready) rather than restarting them.
 */
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ status: "ok" });
}
