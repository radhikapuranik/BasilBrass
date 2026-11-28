import { randomBytes } from "crypto";

const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789"; // 32 chars, no look-alikes
export const TOKEN_RE = /\bbb[a-z2-9]{22}\b/i;

/** Random, unguessable per-guest token (~110 bits). */
export function newToken(): string {
  const bytes = randomBytes(22);
  let s = "bb";
  for (const b of bytes) s += ALPHABET[b % 32];
  return s;
}

/** Find a token: "Ref: <token>", a +token / token@ address, or a bare token. Search BEFORE stripping quotes. */
export function extractToken(...sources: (string | null | undefined)[]): string | null {
  for (const src of sources) {
    if (!src) continue;
    const ref = /ref[:\s]+\s*(bb[a-z2-9]{22})\b/i.exec(src);
    if (ref) return ref[1].toLowerCase();
  }
  for (const src of sources) {
    if (!src) continue;
    const m = TOKEN_RE.exec(src);
    if (m) return m[0].toLowerCase();
  }
  return null;
}

const ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  "#39": "'",
};

export function htmlToText(html: string): string {
  let s = html;
  s = s.replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, " ");
  // Mark quoted blocks so the quote stripper can drop them.
  s = s.replace(/<blockquote[\s\S]*?<\/blockquote>/gi, "\n");
  s = s.replace(/<div[^>]*class="?(gmail_quote|gmail_extra|yahoo_quoted)[^>]*>[\s\S]*$/i, "\n");
  s = s.replace(/<div[^>]*id="?(divRplyFwdMsg|appendonsend)[^>]*>[\s\S]*$/i, "\n");
  s = s.replace(/<hr[^>]*>[\s\S]*$/i, "\n");
  s = s.replace(/<br\s*\/?>/gi, "\n");
  s = s.replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n");
  s = s.replace(/<[^>]+>/g, "");
  s = s.replace(/&(#?\w+);/g, (m, e: string) => {
    if (ENTITIES[e]) return ENTITIES[e];
    if (/^#\d+$/.test(e)) return String.fromCodePoint(Number(e.slice(1)));
    if (/^#x[0-9a-f]+$/i.test(e)) return String.fromCodePoint(parseInt(e.slice(2), 16));
    return m;
  });
  return s;
}

const QUOTE_HEADERS: RegExp[] = [
  /^\s*on\b.{0,200}\bwrote:?\s*$/i, // On Mon, 1 Jan, X <x@y> wrote:
  /^\s*le\b.{0,200}\ba écrit\s*:?\s*$/i,
  /^\s*am\b.{0,200}\bschrieb\b.*$/i,
  /^-{2,}\s*original message\s*-{2,}/i,
  /^-{2,}\s*forwarded message\s*-{2,}/i,
  /^\s*begin forwarded message:?/i,
  /^_{5,}\s*$/, // Outlook separator
  /^\s*from:\s.+$/i, // From:/Sent:/To: block
  /^\s*sent from my (iphone|ipad|android|samsung|mobile|phone|galaxy|blackberry)/i,
  /^\s*get outlook for (ios|android)/i,
  /^\s*sent from (outlook|mail|yahoo mail|gmail)\b/i,
];

const SIGNATURE_OPENERS = /^\s*(regards|best regards|kind regards|warm regards|thanks|thank you|thanks & regards|thanks and regards|cheers|best|sincerely|yours truly|br|rgds|thx|dhanyavaad|shukriya)[,!.\s]*$/i;

/**
 * Clean a reply: strip quoted history, signatures, and collapse whitespace.
 * Keeps emojis and Devanagari.
 */
export function cleanReply(text: string, html?: string | null): string {
  let src = text && text.trim() ? text : html ? htmlToText(html) : "";
  src = src.replace(/\r\n?/g, "\n").replace(/ /g, " ");
  const lines = src.split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (QUOTE_HEADERS.some((re) => re.test(line))) {
      // "From:" counts as a quote header only when followed shortly by Sent:/To:/Subject:/Date:
      if (/^\s*from:\s/i.test(line)) {
        const next = lines.slice(i + 1, i + 5).join("\n");
        if (!/^\s*(sent|to|subject|date|cc):/im.test(next)) {
          out.push(line);
          continue;
        }
      }
      break;
    }
    // "On Mon, 1 Jan 2025 at 10:00, Basil & Brass <x@y>" split across two lines before "wrote:"
    if (/^\s*on\b.{0,200}$/i.test(line) && /^\s*.{0,120}wrote:\s*$/i.test(lines[i + 1] ?? "") && /\d/.test(line)) break;
    if (/^\s*>/.test(line)) continue; // quoted line
    if (/^\s*--\s*$/.test(line)) break; // signature delimiter
    if (SIGNATURE_OPENERS.test(line) && out.some((l) => l.trim())) {
      // Drop the sign-off and whatever follows (usually the name) if the rest is short.
      const rest = lines.slice(i + 1).filter((l) => l.trim());
      if (rest.length <= 4 && rest.every((l) => l.trim().length <= 60)) break;
    }
    if (/^\s*ref:\s*bb[a-z2-9]{22}\s*$/i.test(line)) continue;
    out.push(line);
  }
  let result = out.join("\n");
  result = result.replace(/\bref:\s*bb[a-z2-9]{22}\b/gi, " ");
  result = result.replace(/[ \t]+/g, " ").replace(/\n{2,}/g, "\n").trim();
  return result;
}

export interface MailMeta {
  subject?: string | null;
  headers?: Record<string, string | string[] | undefined> | null;
  from?: string | null;
}

function header(h: MailMeta["headers"], name: string): string {
  if (!h) return "";
  const key = Object.keys(h).find((k) => k.toLowerCase() === name.toLowerCase());
  if (!key) return "";
  const v = h[key];
  return Array.isArray(v) ? v.join(",") : String(v ?? "");
}

/** Auto-replies / out-of-office: never a real RSVP. */
export function isAutoReply(meta: MailMeta): boolean {
  const auto = header(meta.headers, "auto-submitted").toLowerCase();
  if (auto && auto !== "no") return true;
  if (header(meta.headers, "x-autoreply") || header(meta.headers, "x-autorespond")) return true;
  if (/^(auto_reply|bulk|junk|list)$/i.test(header(meta.headers, "precedence").trim())) return true;
  if (header(meta.headers, "x-auto-response-suppress") && /oof|all/i.test(header(meta.headers, "x-auto-response-suppress")) && /out of office|automatic reply/i.test(meta.subject ?? ""))
    return true;
  const subj = (meta.subject ?? "").trim();
  return /^(out of (the )?office|automatic reply|auto(matic)?[- ]?reply|auto:|autoreply|away from|away:|ooo\b|on leave|on vacation|abwesenheit|réponse automatique)/i.test(
    subj.replace(/^(re|fw|fwd):\s*/i, ""),
  );
}

/** Delivery bounce / failure notices. */
export function isBounce(meta: MailMeta): boolean {
  const from = (meta.from ?? "").toLowerCase();
  const subj = (meta.subject ?? "").toLowerCase();
  if (/mailer-daemon|postmaster@|mail delivery (subsystem|system)/.test(from)) return true;
  return /(undeliverable|delivery status notification|delivery has failed|mail delivery failed|returned mail|failure notice|undelivered mail|message not delivered|address not found)/.test(
    subj,
  );
}

/** Extract a bare email address from a From header like `Name <a@b.com>`. */
export function bareAddress(s: string | null | undefined): string {
  if (!s) return "";
  const m = /<([^>]+)>/.exec(s);
  return (m ? m[1] : s).trim().toLowerCase();
}

/** "[EV-01]" from a subject. */
export function subjectEventId(subject: string | null | undefined): string | null {
  const m = /\[([^\]\s]{1,64})\]/.exec(subject ?? "");
  return m ? m[1] : null;
}
