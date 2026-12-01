import { NextResponse } from "next/server";
import { config } from "./env";
import type { Deps } from "./engine";
import { FakeMailer, type Mailer } from "./mailer";
import { GmailMailer, gmailConfigured } from "./email/gmail";
import { MemoryStore } from "./store/memory";
import { PgStore } from "./store/pg";
import type { Store } from "./store/types";

const g = globalThis as unknown as { __bbStore?: Store; __bbMailer?: Mailer; __bbRate?: Map<string, { n: number; t: number }> };

export function getDeps(): Deps {
  if (!g.__bbStore) g.__bbStore = process.env.DATABASE_URL ? new PgStore(process.env.DATABASE_URL) : new MemoryStore();
  if (!g.__bbMailer) g.__bbMailer = gmailConfigured() ? new GmailMailer() : new FakeMailer();
  return { store: g.__bbStore, mailer: g.__bbMailer, config: config(), now: () => new Date(), useAi: !!process.env.GEMINI_API_KEY };
}

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Cache-Control": "no-store",
};

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: CORS });
}

export function fail(status: number, ...errors: string[]) {
  return json({ ok: false, errors }, status);
}

/** Very generous per-instance limit (2000/min/IP) so a test script is never blocked. */
function rateLimited(req: Request): boolean {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  g.__bbRate ??= new Map();
  const now = Date.now();
  const cur = g.__bbRate.get(ip);
  if (!cur || now - cur.t > 60_000) {
    g.__bbRate.set(ip, { n: 1, t: now });
    if (g.__bbRate.size > 5000) g.__bbRate.clear();
    return false;
  }
  cur.n++;
  return cur.n > 2000;
}

/** Wrap a route: JSON errors only, never HTML, never a stack trace. */
export function route<C>(fn: (req: Request, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    if (rateLimited(req)) return fail(429, "Too many requests; please slow down a little.");
    try {
      return await fn(req, ctx);
    } catch (e) {
      console.error("[api error]", (e as Error)?.message ?? e);
      return fail(500, "Something went wrong on our side. Please try again.");
    }
  };
}

export const options = async () => new Response(null, { status: 204, headers: CORS });

export async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const t = await req.text();
    if (!t.trim()) return {};
    const v = JSON.parse(t);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
