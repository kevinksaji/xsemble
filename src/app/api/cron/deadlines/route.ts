import { timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { env } from "@/env";
import { runDeadlineSweep } from "@/lib/bootstrap";
import { problemResponse } from "@/lib/errors/problem";
import { failure } from "@/lib/errors/result";
import { problemFromError } from "@/lib/errors/server";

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
  if (!authorized(request)) return problemResponse(failure("unauthenticated"));
  try {
    return NextResponse.json(await runDeadlineSweep());
  } catch (error) {
    return problemFromError(error, { route: "cron.deadlines" });
  }
}
