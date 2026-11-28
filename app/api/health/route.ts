import { aiModel } from "@/lib/ai";
import { config } from "@/lib/env";
import { getDeps, json, options } from "@/lib/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const OPTIONS = options;

/** Never throws. */
export async function GET() {
  const out = { ok: true, db: false, email: false, ai: false, delivery_mode: config().deliveryMode, ai_model: aiModel(), inbound: !!process.env.RESEND_INBOUND_ADDRESS, webhook: !!process.env.RESEND_WEBHOOK_SECRET, time: new Date().toISOString() };
  try {
    const deps = getDeps();
    out.db = deps.store.kind === "pg" ? await Promise.race([deps.store.ping(), new Promise<boolean>((r) => setTimeout(() => r(false), 8000))]) : false;
  } catch {
    out.db = false;
  }
  out.email = !!process.env.RESEND_API_KEY;
  out.ai = !!process.env.GEMINI_API_KEY;
  return json(out);
}
