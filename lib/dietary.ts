import { DIETARY_CATEGORIES, type DietaryCategory } from "./format";
import type { DietaryItem } from "./types";

/** Ordered: more specific patterns first (vegan before veg, non-veg before veg). */
const LEXICON: [DietaryCategory, RegExp][] = [
  ["None", /\b(non[\s-]?veg(etarian)?|nonveg|eat (every|any)thing|anything (is )?(fine|ok|okay|works)|no (dietary )?(restrictions?|requirements?|preferences?)|no special (diet|requirements?|needs)|nothing special|no allergies|none)\b/],
  ["Vegan", /\b(vegan|plant[\s-]?based)\b/],
  ["Jain", /\b(jain|no onion|no garlic|without onion|without garlic)\b/],
  ["Eggetarian", /\b(egg(e|i)?tarian|eggs? (are |is )?(ok|okay|fine)|eat eggs)\b/],
  ["Vegetarian", /\b(pure veg|vegetarian|vegitarian|vegeterian|vegetarain|veggie|veg|no meat|shakahari|शाकाहारी)\b/],
  ["Gluten-free", /\b(gluten|celiac|coeliac)\b/],
  ["Nut allergy", /\b(nuts?|peanuts?|cashews?|almonds?|tree nut)\b/],
  ["Dairy-free", /\b(lactose|dairy|no milk|milk allergy)\b/],
  ["Halal", /\bhalal\b/],
  ["Kosher", /\bkosher\b/],
  ["No beef", /\b(no beef|don'?t eat beef|without beef|beef free)\b/],
  ["No pork", /\b(no pork|don'?t eat pork|without pork|pork free)\b/],
  ["Seafood allergy", /\b(sea ?food|shell ?fish|prawns?|shrimps?|crab|fish allergy|allergic to fish)\b/],
  ["Diabetic", /\b(diabetic|diabetes|no sugar|sugar[\s-]?free)\b/],
];

const OTHER_RE = /\b(allerg(y|ic|ies)|intoleran(t|ce)|can'?t eat|cannot eat|don'?t eat|no (?!one\b|thanks\b|problem\b|worries\b)[a-z]+ (please|for me))\b/;

/** Map one free-text phrase to a category, or null if nothing dietary is mentioned. */
export function categorize(text: string): DietaryCategory | null {
  const t = text.toLowerCase();
  for (const [cat, re] of LEXICON) if (re.test(t)) return cat;
  if (OTHER_RE.test(t)) return "Other";
  return null;
}

/** Normalize a category label coming from the AI ("vegetarian", "gluten free"…). */
export function normalizeCategory(label: string): DietaryCategory {
  const l = label.trim().toLowerCase().replace(/[_\s]+/g, " ");
  const exact = DIETARY_CATEGORIES.find((c) => c.toLowerCase() === l || c.toLowerCase().replace("-", " ") === l);
  if (exact) return exact;
  return categorize(l) ?? "Other";
}

const PLUS_ONE_WORDS =
  /\b(wife|wif|wifey|husband|hubby|hubbie|partner|spouse|friend|frnd|colleague|coworker|mom|mum|mother|maa|dad|father|papa|son|daughter|kid|kids|child|children|brother|sister|boyfriend|girlfriend|fiance|fiancee|fiancé|guest|she|he|her|him|they|plus[\s-]?one|\+1|cousin|uncle|aunt|grandma|grandpa)\b/;
const BOTH_RE = /\b(we('re| are)? both|both of us|both|we are all|all of us|we all)\b/;

/** Rule-based dietary extraction (used by the rule parser and to back up the AI). */
export function extractDietary(text: string): { items: DietaryItem[]; spans: string[] } {
  const t = text.toLowerCase();
  const clauses = t.split(/[.;,!\n]|\band\b|\bbut\b|\bwhile\b|\bwhereas\b|&/).map((c) => c.trim()).filter(Boolean);
  const items: DietaryItem[] = [];
  const spans: string[] = [];
  for (const c of clauses) {
    const cat = categorize(c);
    if (!cat) continue;
    spans.push(c);
    const note = c.slice(0, 120);
    if (BOTH_RE.test(c)) {
      items.push({ who: "guest", category: cat, note });
      items.push({ who: "plus_one", category: cat, note });
    } else if (PLUS_ONE_WORDS.test(c) && !/\b(i'?m|i am|me|myself|i)\b/.test(c.replace(PLUS_ONE_WORDS, ""))) {
      items.push({ who: "plus_one", category: cat, note });
    } else {
      items.push({ who: "guest", category: cat, note });
    }
  }
  // One category per person: keep the first guest item; plus-one items in order.
  const guest = items.find((i) => i.who === "guest");
  const plus = items.filter((i) => i.who === "plus_one");
  return { items: [...(guest ? [guest] : []), ...plus], spans };
}
