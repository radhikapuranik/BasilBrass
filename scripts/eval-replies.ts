/** Reply-reading suite: rules alone, and the full pipeline against real Gemini. Usage: npx tsx scripts/eval-replies.ts [--rules-only] */
import fs from "fs";
import { CASES, check } from "../tests/suite-lib";
import { ruleParse } from "../lib/ruleParser";
import { readReply, type AiCache } from "../lib/reader";
import type { ParsedReply } from "../lib/types";

for (const line of fs.readFileSync(".env.local", "utf8").split("\n")) {
  const m = /^([A-Z_]+)=(.*)$/.exec(line);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
}
const CACHE_FILE = ".cache/ai-eval.json";
fs.mkdirSync(".cache", { recursive: true });
const store: Record<string, ParsedReply> = fs.existsSync(CACHE_FILE) ? JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")) : {};
const cache: AiCache = { get: async (k) => store[k] ?? null, put: async (k, v) => { store[k] = v; } };

function score(name: string, results: { c: (typeof CASES)[number]; p: ParsedReply; err: string | null }[]) {
  const by = (d: string) => results.filter((r) => r.c.expect.decision === d);
  const pct = (rs: typeof results) => rs.length ? ((100 * rs.filter((r) => !r.err).length) / rs.length).toFixed(1) : "-";
  console.log(`${name}: overall ${pct(results)}% (${results.filter((r) => !r.err).length}/${results.length}) | YES ${pct(by("YES"))}% | NO ${pct(by("NO"))}% | OPT_OUT ${pct(by("OPT_OUT"))}% | CLARIFY ${pct(by("CLARIFY"))}%`);
  for (const r of results.filter((r) => r.err)) console.log(`  ✗ #${r.c.id} ${JSON.stringify(r.c.text).slice(0, 70)} → ${r.err} [${r.p.reason.slice(0, 80)}]`);
}

async function main() {
  const rules = CASES.map((c) => { const p = ruleParse(c.text, { otherGuestNames: c.context?.other_guests ?? [] }).parsed; return { c, p, err: check(c, p) }; });
  score("RULES ONLY (best guess for every case)", rules);
  if (process.argv.includes("--rules-only")) return;
  const out: { c: (typeof CASES)[number]; p: ParsedReply; err: string | null; parser: string }[] = new Array(CASES.length);
  let i = 0;
  const worker = async () => {
    while (i < CASES.length) {
      const idx = i++; const c = CASES[idx];
      const r = await readReply(c.text, { guestName: "Guest", asked: [], previous: [], otherGuestNames: c.context?.other_guests ?? [] }, cache, { budgetMs: 60000 });
      out[idx] = { c, p: r.parsed, err: check(c, r.parsed), parser: r.parser };
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  fs.writeFileSync(CACHE_FILE, JSON.stringify(store));
  const parsers = out.reduce((a, r) => ((a[r.parser] = (a[r.parser] ?? 0) + 1), a), {} as Record<string, number>);
  console.log("parsers used:", parsers);
  score("FULL PIPELINE (rules + Gemini " + (process.env.GEMINI_MODEL || "gemini-3.8-flash") + ")", out);
}
main();
