import { CASES, check } from "../tests/suite-lib";
import { ruleParse } from "../lib/ruleParser";
let ok = 0, decided = 0; const fails: string[] = [];
for (const c of CASES) {
  const r = ruleParse(c.text, { otherGuestNames: c.context?.other_guests ?? [] });
  if (!r.certain && !r.parsed.opt_out) continue;
  decided++;
  const e = check(c, r.parsed);
  if (e) fails.push(`#${c.id} ${JSON.stringify(c.text)}: ${e}`); else ok++;
}
console.log(`rules decided alone (no AI): ${decided}/${CASES.length}, correct ${ok}, wrong ${decided - ok}`);
if (fails.length) console.log(fails.join("\n"));
