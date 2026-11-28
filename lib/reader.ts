import { AiUnavailable, aiCacheKey, aiRead, type AiContext } from "./ai";
import { extractDietary } from "./dietary";
import { ruleParse } from "./ruleParser";
import type { ParsedReply } from "./types";

export interface AiCache {
  get(key: string): Promise<ParsedReply | null>;
  put(key: string, value: ParsedReply): Promise<void>;
}

export interface ReadResult {
  parsed: ParsedReply;
  parser: "rule" | "ai" | "fallback";
  aiError?: string;
}

/**
 * Read one cleaned reply: rules first (opt-out + very simple replies),
 * Gemini for everything else, rules' best guess if Gemini is unavailable.
 */
export async function readReply(text: string, ctx: AiContext, cache?: AiCache, opts: { useAi?: boolean; budgetMs?: number } = {}): Promise<ReadResult> {
  const rule = ruleParse(text, { otherGuestNames: ctx.otherGuestNames, guestName: ctx.guestName });

  // Clarification answers that are just a number / "just me" when we only asked for the count.
  if (ctx.asked.includes("count") && !ctx.asked.includes("attendance")) {
    const m = /^\s*(\d{1,2})\s*(people|persons|guests|more|extra|plus[\s-]?ones?)?\s*[.!]?\s*$/i.exec(text.trim());
    if (m) {
      const n = Number(m[1]);
      const plus = /people|persons/i.test(m[2] ?? "") ? Math.max(0, n - 1) : n;
      return {
        parsed: { ...rule.parsed, attending: "YES", plus_ones: plus, plus_ones_certain: plus <= 10, confidence: 0.95, reason: `Answered the count question: ${n}${m[2] ? " " + m[2] : ""}.`, dietary: extractDietary(text).items },
        parser: "rule",
      };
    }
  }

  if (rule.certain || rule.parsed.opt_out) return { parsed: rule.parsed, parser: "rule" };
  if (!text.trim()) return { parsed: rule.parsed, parser: "rule" };
  if (opts.useAi === false) return fallback(rule.parsed, "AI disabled");

  const key = aiCacheKey(text, ctx);
  try {
    const cached = cache ? await cache.get(key).catch(() => null) : null;
    if (cached) return { parsed: cached, parser: "ai" };
    const ai = await aiRead(text, ctx, opts.budgetMs);
    if (!ai) return fallback(rule.parsed, "AI output invalid after retries");
    // Opt-out phrases are decided by code: the AI can add an opt-out but never remove one.
    if (rule.parsed.opt_out) ai.opt_out = true;
    if (cache) await cache.put(key, ai).catch(() => undefined);
    return { parsed: ai, parser: "ai" };
  } catch (e) {
    const msg = e instanceof AiUnavailable ? e.message : String((e as Error)?.message ?? e);
    return fallback(rule.parsed, msg);
  }
}

/** Rules' best guess, used only when it is confident; otherwise UNCLEAR. */
function fallback(p: ParsedReply, why: string): ReadResult {
  const usable = (p.attending === "YES" || p.attending === "NO") && p.confidence >= 0.75;
  const parsed: ParsedReply = usable
    ? p
    : { ...p, attending: p.attending === "MAYBE" ? "MAYBE" : "UNCLEAR", confidence: Math.min(p.confidence, 0.5) };
  return { parsed: { ...parsed, reason: `${parsed.reason} (AI unavailable: ${why}; rules used.)` }, parser: "fallback", aiError: why };
}
