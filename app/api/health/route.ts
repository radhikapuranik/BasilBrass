import { aiModel } from "@/lib/ai";
import { gmailConfigured } from "@/lib/email/gmail";
import { getDeps, json, options } from "@/lib/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const OPTIONS = options;

/** Never throws. */
export async function GET() {
  const out = { ok: true, db: false, email: false, ai: false, delivery_mode: "live", email_provider: "gmail", ai_model: aiModel(), inbound: gmailConfigured(), webhook: false, time: new Date().toISOString() };
  try {
    const deps = getDeps();
    out.db = deps.store.kind === "pg" ? await Promise.race([deps.store.ping(), new Promise<boolean>((r) => setTimeout(() => r(false), 8000))]) : false;
  } catch {
    out.db = false;
  }
  out.email = gmailConfigured();
  out.ai = !!process.env.GEMINI_API_KEY;
  return json(out);
}
