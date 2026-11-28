/**
 * Deterministic first pass. Decides ONLY high-certainty replies (no AI call),
 * and always returns a best guess for fallback when the AI is unavailable.
 */
import { extractDietary } from "./dietary";
import type { Attending, ParsedReply } from "./types";

export interface RuleResult {
  parsed: ParsedReply;
  /** true = code is sure; no AI call needed. */
  certain: boolean;
}

const NUM_WORDS: Record<string, number> = {
  zero: 0, one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5,
};
const NUM = String.raw`(\d{1,3}|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)`;
const toNum = (s: string) => (/^\d+$/.test(s) ? Number(s) : NUM_WORDS[s] ?? NaN);

const REL_SINGLE = String.raw`(?:wife|wif|wifey|husband|hubby|hubbie|partner|spouse|friend|frnd|colleague|coworker|co-worker|mom|mum|mother|mommy|maa|mummy|dad|father|papa|son|daughter|kid|child|brother|sister|boyfriend|girlfriend|fiance|fiancee|fiancé|cousin|uncle|aunt|aunty|grandma|grandpa|grandmother|grandfather|mother-in-law|father-in-law|plus[\s-]?one|guest|better half)`;
const REL_PLURAL = String.raw`(?:kids|children|friends|colleagues|parents|family|folks|sons|daughters|brothers|sisters|cousins|guests|people|others|team|people)`;

const OPT_OUT_RE =
  /(leave me alone|stop (e-?mailing|emailing|mailing|sending|messaging|contacting|spamming|texting|bothering)|^\s*stop\W*$|^\s*stop (it|this|now|please)\W*$|please stop|unsubscribe|un-subscribe|remove me|take me off|opt[\s-]?out|(don'?t|do not|never) (contact|e-?mail|message|write to|mail) me|no more (e-?mails|emails|messages|reminders)|stop all (e-?mails|emails|messages))/i;

const MAYBE_RE =
  /(\bmaybe\b|\bmayb\b|\bmight\b|\bprobably\b|\bprobabl\b|\bnot sure\b|\bunsure\b|\bdepends?\b|\bdepending\b|\bif\b|\bwill try\b|\btry to\b|\btrying to\b|\b50[\s-/]?50\b|\bfifty[\s-]fifty\b|\bi think so\b|\bget back to you\b|\bconfirm (later|soon|closer)\b|\bwill confirm\b|\blet me (check|see|confirm|know)\b|\bcheck and\b|\btentative(ly)?\b|\bpossibly\b|\bperhaps\b|\bhopefully\b|\bshayad\b|\bdekhte hai\b|\bdekhta hoon\b|\bnot certain\b|\bunclear\b|\bdon'?t know\b|\bdunno\b|\bidk\b|\bno idea\b|\bwill see\b|\bwe'?ll see\b|\blikely\b|\bunlikely\b|\bmost probably\b|\bcan'?t (say|confirm|promise)\b|\byet to (decide|confirm)\b|\bas of now\b|\bnot yet\b|शायद|पता नहीं)/i;

const NO_RE =
  /(^\s*(no|nope|nah|noo+|nop|na|nahi|nahin|nai|nhi|nahi re)\b|^\s*(नहीं|नही|ना)(?=[\s,.!]|$)|\bcan'?t (make it|come|attend|join|be there|do it|go)|\bcannot (make it|come|attend|join|be there)|\bcant (make it|come|attend|join|be there)|\bcan not (make it|come|attend)|\bwon'?t be (able|there|coming|attending|joining)|\bwill not be (able|there|coming|attending)|\bwont be (able|there|coming)|\bnot (able|going) to (make it|come|attend|join)|\bunable to (attend|come|make it|join)|\bwill miss\b|\bhave to miss\b|\bgonna miss\b|\bregrets?\b|\bregretfully\b|\bn(a)?hi aa (paunga|paungi|sakta|sakti|sakenge|payenge|raha|rahi)\b|\bnahi aaunga\b|\bnahi aaungi\b|\bnot this time\b|\bcount me out\b|\bi'?ll pass\b|\bi will pass\b|\bpass this time\b|\bnot coming\b|\bnot attending\b|\bwon'?t come\b|\bwont come\b|\bwill not come\b|\bwon'?t make it\b|\bwont make it\b|\bdecline\b|\bdeclining\b|\bunavailable\b|\bnot available\b|\bout of (town|station|country)\b|\bsorry,? (i'?m |i am )?travel+ing\b|\btravel+ing\b|\bsorry,? (i )?can'?t( come| make it| attend| join| be there)?\b|\bunfortunately\b|\bno can do\b|👎|❌|🚫|^\s*n\s*$)/i;

const YES_RE =
  /(^\s*(y|ys|yse|yes+|yess+|yus|yas|yeah|yea|yeh|yah|ya|yaa|yep|yup|yupp|yep+|sure|surely|haan|haa|haan ji|han|ha|ji haan|ji|hn|okay sure|ok sure)\b|^\s*(हाँ|हां|हा|जी हाँ|जी)(?=[\s,.!]|$)|\byes+\b|\bsure\b|\bcount me in\b|\bi'?ll be there\b|\bi will be there\b|\bwill be there\b|\bbe there\b|\bcoming\b|\bcmoing\b|\bcomming\b|\bcomin\b|\bcoimng\b|\bi'?ll come\b|\bi will come\b|\bwill come\b|\bi can come\b|\bi can make it\b|\bwill make it\b|\bi'?ll make it\b|\bdefinitely\b|\bdefinately\b|\babsolutely\b|\bof course\b|\bofc\b|\bpakka\b|\bpakka hai\b|\bzaroor\b|\bjaroor\b|\bbilkul\b|\baa raha (hoon|hu|hun)\b|\baa rahi (hoon|hu|hun)\b|\baa rahe hain\b|\baaunga\b|\baaungi\b|\baa jaunga\b|\baa jaungi\b|आ रहा|आ रही|आऊंगा|आऊँगा|आऊंगी|ज़रूर|जरूर|\battending\b|\bwill attend\b|\bi'?ll attend\b|\bi accept\b|\baccepted\b|\bgladly\b|\bhappy to (come|attend|join)\b|\bwouldn'?t miss it\b|\bsee you there\b|\bsee you (then|soon)\b|\bconfirmed?\b|\bin\b(?= *$)|👍|✅|✔️|✔|☑️|🙋)/i;

/** Words that carry no extra meaning once yes/no/party have been read. */
const FILLER_RE =
  /\b(hi|hello|hey|dear|team|basil|brass|thanks?|thank you|thx|ty|sorry|one|come|go|so much|very much|for the|for inviting|inviting|the invite|invite|invitation|me|i|i'?m|i am|am|is|are|be|there|will|would|shall|we|us|our|both|of|the|a|an|and|also|too|to|my|with|just|really|please|pls|plz|sir|ma'?am|great|lovely|wonderful|awesome|cool|nice|sounds good|looking forward|look forward|it|that|this|event|dinner|party|evening|night|for sure|indeed|happy|glad|delighted|excited|yaar|ji|bhai|hoon|hu|hun|hain|aa|raha|rahi|rahe|ke|ki|saath|sath|main|mai|hum|bringing|bring|make|have|another|commitment|prior|week|weekend|afraid|but|m|for|work|wishes|love|would|d|sent from my iphone|iphone|ok|okay|alright|so|then|see you|cheers|regards|best|warm|kind|sure thing|time|again|you|your|all|good|it'?ll|be|attend|attending|join|joining|along|here|haha|lol|:\)|:-\)|🙂|😊|😀|🎉|🥳|🙏|❤️)\b/gi;

function normalize(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[\u{1F3FB}-\u{1F3FF}]/gu, "") // emoji skin tones
    .replace(/️/g, "️")
    .replace(/\bcan not\b/g, "cannot")
    .replace(/\bwont\b/g, "won't")
    .replace(/\bcant\b/g, "can't")
    .replace(/\bim\b/g, "i'm")
    .replace(/\bill\b(?= (be|come|attend|make|bring|pass))/g, "i'll")
    .replace(/\bw\/\s*/g, "with ")
    .replace(/\s+/g, " ")
    .trim();
}

function blank(): ParsedReply {
  return {
    attending: "UNCLEAR",
    plus_ones: null,
    plus_ones_certain: false,
    plus_one_names: [],
    dietary: [],
    opt_out: false,
    mentions_other_invited_guest: null,
    confidence: 0.3,
    reason: "",
  };
}

export interface RuleContext {
  /** Other invited guests' names in this run (to spot double counting). */
  otherGuestNames?: string[];
  /** This guest's own name (sign-offs). */
  guestName?: string;
}

export function isOptOut(text: string): boolean {
  return OPT_OUT_RE.test(normalize(text));
}

export function ruleParse(rawText: string, ctx: RuleContext = {}): RuleResult {
  const p = blank();
  const t = normalize(rawText);
  if (!t) {
    p.reason = "Empty reply after cleaning.";
    return { parsed: p, certain: false };
  }

  if (OPT_OUT_RE.test(t)) {
    p.attending = "NO";
    p.opt_out = true;
    p.plus_ones = 0;
    p.plus_ones_certain = true;
    p.confidence = 1;
    p.reason = "Asked not to be contacted (opt-out).";
    return { parsed: p, certain: true };
  }

  // Other invited guests mentioned by name → let the AI decide; flag it.
  for (const n of ctx.otherGuestNames ?? []) {
    const first = n.trim().split(/\s+/)[0]?.toLowerCase();
    if (first && first.length >= 3 && new RegExp(`\\b${escapeRe(first)}\\b`, "i").test(t)) {
      p.mentions_other_invited_guest = n;
    }
  }

  const diet = extractDietary(t);
  p.dietary = diet.items;

  // Working copy: matched spans are blanked as we go; whatever is left must be filler.
  let rest = ` ${t} `;
  for (const span of diet.spans) rest = rest.replace(span, " ");
  // Diet spans can contain "no" ("no nuts"), so polarity checks run on the text without them.
  const polarityText = rest;

  const maybe = MAYBE_RE.test(polarityText) || /\?\s*$/.test(t) && !/\bcan i bring\b/.test(t);

  // Companions who are NOT coming: "but my wife can't".
  let companionNo = false as boolean;
  let companionYesInstead = false as boolean;
  rest = rest.replace(
    new RegExp(String.raw`(but |though |however )?(my |our )?${REL_SINGLE} (can'?t|cannot|won'?t|will not|isn'?t|is not|not)( be able to)?( come| make it| attend| join| coming| able)?`, "g"),
    () => {
      companionNo = true;
      return " ";
    },
  );
  rest = rest.replace(
    new RegExp(String.raw`(but |though |however )(my |our )?${REL_SINGLE} (will|can|would|is going to)( come| make it| attend| join| be there)?`, "g"),
    () => {
      companionYesInstead = true;
      return " ";
    },
  );

  // Party size.
  let plus = 0;
  let numbered = 0;
  let countKnown = true as boolean;
  let partyHit = false as boolean;
  let explicit = null as number | null;
  const take = (re: RegExp, fn: (m: RegExpExecArray) => void) => {
    rest = rest.replace(re, (...args) => {
      const m = args.slice(0, -2) as unknown as RegExpExecArray;
      fn(m);
      return " ";
    });
  };
  take(new RegExp(String.raw`\bfamily of ${NUM}\b`, "g"), (m) => {
    explicit = toNum(m[1]) - 1;
    partyHit = true;
  });
  take(new RegExp(String.raw`\b(party|group|total) of ${NUM}\b|\bwe(?: are|'re| will be|'ll be) ${NUM}\b|\b${NUM} of us\b`, "g"), (m) => {
    const n = toNum(m[2] ?? m[3] ?? m[4]);
    explicit = n - 1;
    partyHit = true;
  });
  take(/\b(just me|only me|me only|alone|solo|by myself|myself only|just myself|only myself|on my own|no plus[\s-]?ones?|no one else|nobody else|no guests?|just 1|only 1|only one|just one)\b/g, () => {
    explicit = explicit ?? 0;
    partyHit = true;
  });
  take(new RegExp(String.raw`(?:\+\s*|\bplus\s*)${NUM}\b(?! (?:kids|children|friends|guests))`, "g"), (m) => {
    explicit = (explicit ?? 0) + toNum(m[1]);
    partyHit = true;
  });
  take(new RegExp(String.raw`\bplus[\s-]?ones?\b|\bplus 1\b`, "g"), () => {
    explicit = (explicit ?? 0) + 1;
    partyHit = true;
  });
  take(new RegExp(String.raw`\b${NUM} (more |other )?(kids|children|friends|colleagues|guests|people|persons|others|sons|daughters|members|adults)\b`, "g"), (m) => {
    numbered += toNum(m[1]);
    partyHit = true;
  });
  take(/\b(the two of us|both of us|we (will |shall |are going to )?both( be)?( come| coming| attend| there| make it)?|we both|we're both|we are both|couple|as a couple)\b/g, () => {
    explicit = Math.max(explicit ?? 0, 1);
    partyHit = true;
  });
  // Singular relations: each counts one person ("wife + son" = 2).
  take(new RegExp(String.raw`\b(my|a|the|our|with|w|bring|bringing|n|and|&|\+)?\s*${REL_SINGLE}\b`, "g"), () => {
    plus += 1;
    partyHit = true;
  });
  // Plural relations without a number, "and family", "someone" → count unknown.
  take(new RegExp(String.raw`\b(my |our |the |with |and |& )?${REL_PLURAL}\b|\bsomeone\b|\bsomebody\b|\bfew (people|friends)\b|\bothers\b`, "g"), () => {
    countKnown = false;
    partyHit = true;
  });
  if (/\bwe('| wi)ll\b|\bwe will\b|\bwe are coming\b|\bwe're coming\b|\bwe can\b|\bwe'd love\b/.test(t) && explicit === null && plus === 0) countKnown = false;
  // A bare number answer like "2" is ambiguous (2 people? 2 guests?).
  if (/^\s*\d+\s*$/.test(t)) countKnown = false;

  // explicit = a stated total ("+2", "family of four", "we are 3"); relations/numbered = people named.
  const named = plus + numbered;
  const plusOnes: number | null = explicit !== null ? explicit : named;
  if (explicit !== null && named > 0 && explicit !== named) {
    if (explicit === 0) countKnown = false; // "just me" + "with my wife": contradictory
    else if (named > explicit) countKnown = false; // "+1 with my wife and son": unclear
  }
  if (plusOnes !== null && (plusOnes < 0 || Number.isNaN(plusOnes))) countKnown = false;

  // "can I bring my wife?" = YES with that party (spec), not a question to clarify.
  const canIBring = /\bcan i (bring|come with|get)\b/.test(t);

  const hasNo = NO_RE.test(polarityText.replace(/\bno (one|plus[\s-]?ones?|guests?)\b/g, " ")) || /^\s*(👎|❌)+\s*$/u.test(t);
  // Blank the "no" phrases first so "won't be there" / "not coming" don't also read as yes.
  const hasYes = YES_RE.test(polarityText.replace(new RegExp(NO_RE.source, "gi"), " ")) || canIBring;
  // Blank what polarity patterns matched so only fillers should remain.
  rest = rest.replace(new RegExp(NO_RE.source, "gi"), " ").replace(new RegExp(YES_RE.source, "gi"), " ");
  rest = rest.replace(new RegExp(MAYBE_RE.source, "gi"), " ");
  rest = rest.replace(/\bcan i (bring|come with|get)\b/g, " ");
  if (ctx.guestName) for (const part of ctx.guestName.toLowerCase().split(/\s+/)) if (part.length > 1) rest = rest.replace(new RegExp(`\\b${escapeRe(part)}\\b`, "g"), " ");
  const residual = rest
    .replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF\ufe0f]/gu, (e) => (/[👍✅✔☑👎❌🚫]/u.test(e) ? e : " "))
    .replace(/हूँ|हूं|है|हैं|जी/g, " ")
    .replace(FILLER_RE, " ")
    .replace(/[!.,;:?'"()\-–—*~_/\\|+&]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // ---- Decide a best guess.
  let attending: Attending = "UNCLEAR";
  if (maybe) attending = "MAYBE";
  else if (hasNo && !hasYes) attending = "NO";
  else if (hasYes && !hasNo) attending = "YES";
  else if (!hasYes && !hasNo && partyHit && !companionNo) attending = "YES"; // "will bring my wife", "+1"
  else if (hasYes && hasNo) {
    // "Yes, no plus-ones" is caught above; "I'll come but my wife can't" handled by companionNo.
    attending = "UNCLEAR";
  }
  if (companionNo && hasYes && !hasNo) attending = "YES";
  if (companionNo && !hasYes && !hasNo && !maybe) attending = "UNCLEAR";

  p.attending = attending;
  if (attending === "YES") {
    p.plus_ones = countKnown ? plusOnes : null;
    p.plus_ones_certain = countKnown && plusOnes !== null && plusOnes <= 10;
  } else if (attending === "NO") {
    p.plus_ones = 0;
    p.plus_ones_certain = true;
    if (companionYesInstead) p.reason = "Guest can't come but said someone else would; an uninvited plus-one cannot attend alone.";
  } else {
    p.plus_ones = countKnown && partyHit ? plusOnes : null;
    p.plus_ones_certain = false;
  }

  // A plus-one dietary note implies a plus-one we didn't count → not certain.
  const plusDiet = p.dietary.filter((d) => d.who === "plus_one").length;
  const dietMismatch = attending === "YES" && plusDiet > (p.plus_ones ?? 0);

  // A plain "maybe" (no yes/no words, nothing else said) needs no AI: it always gets the one clarification.
  const plainMaybe = maybe && !hasYes && !hasNo && !partyHit && residual === "" && !p.mentions_other_invited_guest;
  if (plainMaybe) {
    p.attending = "MAYBE";
    p.plus_ones = null;
    p.plus_ones_certain = false;
    p.confidence = 0.9;
    p.reason = "Sounds unsure (maybe / not decided yet).";
    return { parsed: p, certain: true };
  }

  const certain =
    !maybe &&
    residual === "" &&
    !p.mentions_other_invited_guest &&
    !dietMismatch &&
    ((attending === "YES" && p.plus_ones_certain) || attending === "NO");

  if (certain) {
    p.confidence = 0.97;
    if (!p.reason)
      p.reason =
        attending === "YES"
          ? `Clear yes${p.plus_ones ? ` with ${p.plus_ones} plus-one${p.plus_ones > 1 ? "s" : ""}` : ", just the guest"}.`
          : "Clear no.";
  } else {
    p.confidence = attending === "UNCLEAR" ? 0.2 : maybe ? 0.4 : 0.6;
    if (!p.reason)
      p.reason = maybe
        ? "Sounds unsure (maybe / conditional)."
        : attending === "UNCLEAR"
          ? "Could not tell if the guest is coming."
          : residual
            ? `Rules are not sure (extra words: "${residual.slice(0, 40)}").`
            : "Number of people is not clear.";
  }
  return { parsed: p, certain };
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
