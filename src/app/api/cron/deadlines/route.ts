import { timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { env } from "@/env";
import { runDeadlineSweep } from "@/lib/bootstrap";

export const dynamic = "force-dynamic";

function authorized(request: Request): boolean {
  const secret = env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Epic 5 — deadline auto-approve sweep, run by Vercel Cron (or any pinger with the bearer secret). */
export async function GET(request: Request) {
  if (!authorized(request))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await runDeadlineSweep());
  } catch (e) {
    console.error("[xsemble] Deadline cron failed", e);
    return NextResponse.json({ error: "Sweep failed" }, { status: 500 });
  }
}
