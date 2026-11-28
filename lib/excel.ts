import * as XLSX from "xlsx";
import {
  ALLOWED_EXTENSIONS,
  EMAIL_RE,
  EVENT_COLUMNS,
  EVENT_COLUMN_LABEL,
  GUEST_COLUMNS,
  GUEST_COLUMN_LABEL,
  MAX_FILE_BYTES,
  MAX_GUESTS,
  OWNER_EXPECTED_MAX_WINDOW_MIN,
  REQUIRED_EVENT_COLUMNS,
  REQUIRED_GUEST_COLUMNS,
  SHEET_EVENT,
  SHEET_GUESTS,
  VIP_FALSE,
  VIP_TRUE,
  normalizeKey,
} from "./format";
import type { EventInput, GuestInput, ValidationResult } from "./types";

type Cell = string | number | boolean | null;
interface Matrix {
  formatted: string[][]; // text as shown in Excel
  raw: Cell[][]; // underlying values (computed values for formulas)
}

const NOT_SENT = "No emails have been sent to guests.";

function fail(errors: string[], warnings: string[] = []): ValidationResult {
  return {
    ok: false,
    errors,
    warnings,
    event: {},
    guests: [],
    eventIdLabel: "",
    validHostEmail: null,
  };
}

/** Read a sheet into a matrix, filling merged cells with their top-left value. */
function sheetMatrix(ws: XLSX.WorkSheet): Matrix {
  const ref = ws["!ref"];
  if (!ref) return { formatted: [], raw: [] };
  const range = XLSX.utils.decode_range(ref);
  // Cap columns to something sane (protects against huge phantom ranges).
  const maxC = Math.min(range.e.c, range.s.c + 60);
  const maxR = Math.min(range.e.r, range.s.r + 5000);
  const formatted: string[][] = [];
  const raw: Cell[][] = [];
  for (let r = 0; r <= maxR; r++) {
    const fr: string[] = [];
    const rr: Cell[] = [];
    for (let c = 0; c <= maxC; c++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined;
      if (!cell || cell.t === "z" || cell.t === "e") {
        fr.push("");
        rr.push(null);
        continue;
      }
      const v = cell.v as Cell | Date | undefined;
      const rawV: Cell = v instanceof Date ? v.toISOString() : v ?? null;
      const text = cell.w != null ? String(cell.w) : rawV == null ? "" : String(rawV);
      fr.push(text.trim());
      rr.push(typeof rawV === "string" ? rawV.trim() : rawV);
    }
    formatted.push(fr);
    raw.push(rr);
  }
  for (const m of ws["!merges"] ?? []) {
    if (m.s.r > maxR || m.s.c > maxC) continue;
    const f = formatted[m.s.r]?.[m.s.c] ?? "";
    const v = raw[m.s.r]?.[m.s.c] ?? null;
    for (let r = m.s.r; r <= Math.min(m.e.r, maxR); r++)
      for (let c = m.s.c; c <= Math.min(m.e.c, maxC); c++) {
        if (formatted[r][c] === "") {
          formatted[r][c] = f;
          raw[r][c] = v;
        }
      }
  }
  return { formatted, raw };
}

const isMissing = (raw: Cell | undefined, text: string) => text === "" && (raw == null || String(raw).trim() === "");
const isBlankRow = (row: string[]) => row.every((c) => c.trim() === "");

function matchColumns<K extends string>(
  header: string[],
  spec: Record<K, readonly string[]>,
): { map: Partial<Record<K, number>>; unknown: string[] } {
  const map: Partial<Record<K, number>> = {};
  const unknown: string[] = [];
  header.forEach((h, idx) => {
    const n = normalizeKey(h);
    if (!n) return;
    const key = (Object.keys(spec) as K[]).find(
      (k) => map[k] === undefined && spec[k].some((a) => normalizeKey(a) === n),
    );
    if (key) map[key] = idx;
    else unknown.push(h.trim());
  });
  return { map, unknown };
}

/** Find the header row: the first row (in the first 10) matching at least 2 known columns. */
function findHeader<K extends string>(m: Matrix, spec: Record<K, readonly string[]>): number {
  for (let r = 0; r < Math.min(m.formatted.length, 10); r++) {
    const { map } = matchColumns(m.formatted[r], spec);
    if (Object.keys(map).length >= 2) return r;
  }
  return m.formatted.findIndex((row) => !isBlankRow(row));
}

function findSheet(wb: XLSX.WorkBook, wanted: string): XLSX.WorkSheet | null {
  const target = normalizeKey(wanted);
  const candidates = wb.SheetNames.filter((n) => normalizeKey(n) === target);
  if (candidates.length === 0) return null;
  const visible = candidates.find((n) => {
    const meta = wb.Workbook?.Sheets?.find((s) => s.name === n);
    return !meta?.Hidden;
  });
  return wb.Sheets[visible ?? candidates[0]] ?? null;
}

/** Parse a number from a cell that may hold text like " 60 " or "1,000". */
export function toNumber(v: Cell): number | null {
  if (v == null) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "boolean") return null;
  const s = String(v).trim().replace(/,/g, "");
  if (s === "") return null;
  if (!/^[-+]?\d*\.?\d+(e[-+]?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function parseVip(v: Cell, text: string): boolean | null {
  if (typeof v === "boolean") return v;
  const s = (text || (v == null ? "" : String(v))).trim().toLowerCase();
  if (VIP_TRUE.includes(s)) return true;
  if (VIP_FALSE.includes(s)) return false;
  return null;
}

export function isValidEmail(s: string): boolean {
  return EMAIL_RE.test(s.trim());
}

function readWorkbook(buf: Uint8Array): XLSX.WorkBook {
  return XLSX.read(buf, {
    type: "array",
    cellFormula: false,
    cellHTML: false,
    cellNF: false,
    cellText: true,
    cellDates: true,
    dense: false,
  });
}

/** Validate an uploaded file. Runs ALL checks and reports ALL problems at once. */
export function parseWorkbook(filename: string, data: Uint8Array): ValidationResult {
  const lower = (filename || "").toLowerCase().trim();
  if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return fail([
      `The file "${filename || "(no name)"}" is not an Excel file. Please upload a .xlsx or .xls file.`,
      NOT_SENT,
    ]);
  }
  if (!data || data.byteLength === 0) return fail(["The file is empty.", NOT_SENT]);
  if (data.byteLength > MAX_FILE_BYTES)
    return fail([
      `The file is too large (${(data.byteLength / 1024 / 1024).toFixed(1)} MB). The limit is 5 MB.`,
      NOT_SENT,
    ]);

  let wb: XLSX.WorkBook;
  try {
    wb = readWorkbook(data);
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    if (/password|encrypt/i.test(msg))
      return fail(["The file is password-protected. Please remove the password and upload again.", NOT_SENT]);
    return fail(["The file could not be read. It may be corrupt or not a real Excel file.", NOT_SENT]);
  }
  if (!wb.SheetNames || wb.SheetNames.length === 0)
    return fail(["The file could not be read. It has no sheets.", NOT_SENT]);

  const errors: string[] = [];
  const warnings: string[] = [];

  const knownSheets = [SHEET_GUESTS, SHEET_EVENT].map(normalizeKey);
  const extra = wb.SheetNames.filter((n) => !knownSheets.includes(normalizeKey(n)));
  if (extra.length) warnings.push(`Extra sheets were ignored: ${extra.join(", ")}.`);

  const gws = findSheet(wb, SHEET_GUESTS);
  const ews = findSheet(wb, SHEET_EVENT);
  if (!gws) errors.push(`The "${SHEET_GUESTS}" sheet is missing.`);
  if (!ews) errors.push(`The "${SHEET_EVENT}" sheet is missing.`);

  // ------------------------------------------------------------ Event sheet
  const event: Partial<EventInput> = {};
  let eventIdLabel = "";
  let validHostEmail: string | null = null;
  if (ews) {
    const res = parseEventSheet(sheetMatrix(ews));
    errors.push(...res.errors);
    warnings.push(...res.warnings);
    Object.assign(event, res.event);
    eventIdLabel = res.event.event_id ?? "";
    if (res.event.host_email && isValidEmail(res.event.host_email)) validHostEmail = res.event.host_email;
  }

  // ------------------------------------------------------------ Guests sheet
  const guests: GuestInput[] = [];
  if (gws) {
    const res = parseGuestSheet(sheetMatrix(gws));
    errors.push(...res.errors);
    warnings.push(...res.warnings);
    guests.push(...res.guests);
  }

  // ------------------------------------------------------------ Cross checks (warnings)
  if (event.reminder_gap_min && event.window_min && event.reminder_gap_min >= event.window_min)
    warnings.push(
      `The reminder gap (${event.reminder_gap_min} min) is not shorter than the RSVP window (${event.window_min} min), so no reminders will be sent.`,
    );
  if (event.window_min && event.window_min > OWNER_EXPECTED_MAX_WINDOW_MIN)
    warnings.push(
      `The RSVP window is ${event.window_min} minutes. The owner expects results within ${OWNER_EXPECTED_MAX_WINDOW_MIN} minutes of upload.`,
    );
  if (event.capacity && guests.length > event.capacity)
    warnings.push(
      `There are ${guests.length} guests but only ${event.capacity} seats, so a waitlist is likely.`,
    );
  if (event.host_email && guests.some((g) => g.email_lc === event.host_email!.toLowerCase()))
    warnings.push(`The host email (${event.host_email}) is also on the guest list.`);

  if (errors.length) errors.push(NOT_SENT);
  return {
    ok: errors.length === 0,
    errors,
    warnings,
    event,
    guests: errors.length ? [] : guests,
    eventIdLabel,
    validHostEmail,
  };
}

function parseEventSheet(m: Matrix): { errors: string[]; warnings: string[]; event: Partial<EventInput> } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const event: Partial<EventInput> = {};
  type K = keyof typeof EVENT_COLUMNS;
  const keys = Object.keys(EVENT_COLUMNS) as K[];

  // Values per key, either from a horizontal table (template) or vertical label/value pairs.
  let rowsOfValues: { raw: Partial<Record<K, Cell>>; text: Partial<Record<K, string>> }[] = [];
  const h = findHeader(m, EVENT_COLUMNS);
  const header = h >= 0 ? matchColumns(m.formatted[h], EVENT_COLUMNS) : { map: {}, unknown: [] };
  const horizontalHits = Object.keys(header.map).length;

  // Vertical fallback: column A labels, column B values.
  const vertical: { raw: Partial<Record<K, Cell>>; text: Partial<Record<K, string>> } = { raw: {}, text: {} };
  let verticalHits = 0;
  m.formatted.forEach((row, r) => {
    const n = normalizeKey(row[0]);
    const k = keys.find((kk) => EVENT_COLUMNS[kk].some((a) => normalizeKey(a) === n));
    if (k && vertical.text[k] === undefined) {
      vertical.text[k] = row[1] ?? "";
      vertical.raw[k] = m.raw[r][1] ?? null;
      verticalHits++;
    }
  });

  let missingCols: K[] = [];
  if (verticalHits > horizontalHits && verticalHits >= 3) {
    rowsOfValues = [vertical];
    missingCols = REQUIRED_EVENT_COLUMNS.filter((k) => vertical.text[k] === undefined);
  } else {
    if (h < 0) {
      errors.push(`The "Event" sheet is empty. It needs a header row and one row with the event details.`);
      return { errors, warnings, event };
    }
    missingCols = REQUIRED_EVENT_COLUMNS.filter((k) => header.map[k] === undefined);
    if (header.unknown.length) warnings.push(`Unknown columns in the "Event" sheet were ignored: ${header.unknown.join(", ")}.`);
    for (let r = h + 1; r < m.formatted.length; r++) {
      if (isBlankRow(m.formatted[r])) continue;
      const raw: Partial<Record<K, Cell>> = {};
      const text: Partial<Record<K, string>> = {};
      for (const k of keys) {
        const idx = header.map[k];
        if (idx === undefined) continue;
        raw[k] = m.raw[r][idx] ?? null;
        text[k] = m.formatted[r][idx] ?? "";
      }
      if (Object.values(text).every((t) => !t)) continue;
      rowsOfValues.push({ raw, text });
    }
  }

  for (const k of missingCols)
    errors.push(`The "Event" sheet is missing the required column "${EVENT_COLUMN_LABEL[k]}".`);
  if (missingCols.length) return { errors, warnings, event };

  if (rowsOfValues.length === 0) {
    errors.push(`The "Event" sheet has no event details (it needs one row under the headers).`);
    return { errors, warnings, event };
  }
  if (rowsOfValues.length > 1) {
    const sig = (x: (typeof rowsOfValues)[number]) => JSON.stringify(keys.map((k) => (x.text[k] ?? "").toLowerCase()));
    const distinct = new Set(rowsOfValues.map(sig));
    if (distinct.size > 1) {
      errors.push(
        `The "Event" sheet has ${rowsOfValues.length} different event rows. It must have exactly one event per file.`,
      );
      return { errors, warnings, event };
    }
    warnings.push(`The "Event" sheet repeats the same event row; the duplicate was ignored.`);
  }
  const row = rowsOfValues[0];
  const txt = (k: K) => (row.text[k] ?? "").trim();

  const eventId = txt("event_id");
  if (!eventId) errors.push(`Event: event_id is missing.`);
  else event.event_id = eventId;

  event.event_name = txt("event_name") || eventId || "your event";

  const host = txt("host_email");
  if (!host) errors.push(`Event: host_email is missing.`);
  else if (!isValidEmail(host)) {
    errors.push(`Event: host_email "${host}" is not a valid email address.`);
    event.host_email = host;
  } else event.host_email = host;

  const cap = toNumber(row.raw.venue_capacity ?? txt("venue_capacity"));
  if (isMissing(row.raw.venue_capacity, txt("venue_capacity"))) errors.push(`Event: venue_capacity is missing.`);
  else if (cap == null) errors.push(`Event: venue_capacity "${txt("venue_capacity")}" is not a number.`);
  else if (!Number.isInteger(cap)) errors.push(`Event: venue_capacity must be a whole number (got ${cap}).`);
  else if (cap <= 0) errors.push(`Event: venue_capacity must be more than 0 (got ${cap}).`);
  else event.capacity = cap;

  const gap = toNumber(row.raw.reminder_gap_minutes ?? txt("reminder_gap_minutes"));
  if (isMissing(row.raw.reminder_gap_minutes, txt("reminder_gap_minutes")))
    errors.push(`Event: reminder_gap_minutes is missing.`);
  else if (gap == null) errors.push(`Event: reminder_gap_minutes "${txt("reminder_gap_minutes")}" is not a number.`);
  else if (gap <= 0) errors.push(`Event: reminder_gap_minutes must be more than 0 (got ${gap}).`);
  else event.reminder_gap_min = gap;

  const win = toNumber(row.raw.rsvp_window_minutes ?? txt("rsvp_window_minutes"));
  if (isMissing(row.raw.rsvp_window_minutes, txt("rsvp_window_minutes")))
    errors.push(`Event: rsvp_window_minutes is missing.`);
  else if (win == null) errors.push(`Event: rsvp_window_minutes "${txt("rsvp_window_minutes")}" is not a number.`);
  else if (win <= 0) errors.push(`Event: rsvp_window_minutes must be more than 0 (got ${win}).`);
  else event.window_min = win;

  return { errors, warnings, event };
}

function parseGuestSheet(m: Matrix): { errors: string[]; warnings: string[]; guests: GuestInput[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const guests: GuestInput[] = [];
  type K = keyof typeof GUEST_COLUMNS;

  const h = findHeader(m, GUEST_COLUMNS);
  if (h < 0) {
    errors.push(`The guest list is empty (the "Guests" sheet has no rows).`);
    return { errors, warnings, guests };
  }
  const { map, unknown } = matchColumns(m.formatted[h], GUEST_COLUMNS);
  const missing = REQUIRED_GUEST_COLUMNS.filter((k) => map[k] === undefined);
  for (const k of missing) errors.push(`The "Guests" sheet is missing the required column "${GUEST_COLUMN_LABEL[k]}".`);
  if (map.vip === undefined && !missing.length)
    warnings.push(`The "Guests" sheet has no "vip" column, so nobody is treated as a VIP.`);
  if (unknown.length) warnings.push(`Unknown columns in the "Guests" sheet were ignored: ${unknown.join(", ")}.`);
  if (missing.length) return { errors, warnings, guests };

  const get = (r: number, k: K) => {
    const idx = map[k];
    return idx === undefined ? "" : (m.formatted[r][idx] ?? "").trim();
  };

  const dataRows: number[] = [];
  for (let r = h + 1; r < m.formatted.length; r++) {
    if (isBlankRow(m.formatted[r])) continue;
    const keyCells = (["guest_id", "name", "email", "vip"] as K[]).map((k) => get(r, k));
    if (keyCells.every((c) => c === "")) continue; // only unknown columns filled: treat as blank
    dataRows.push(r);
  }
  if (dataRows.length === 0) {
    errors.push(`The guest list is empty (no guests under the headers in the "Guests" sheet).`);
    return { errors, warnings, guests };
  }
  if (dataRows.length > MAX_GUESTS) {
    errors.push(`The guest list has ${dataRows.length} guests. The limit is ${MAX_GUESTS} per file.`);
    return { errors, warnings, guests };
  }

  const seenIds = new Map<string, number>();
  const seenEmails = new Map<string, number>();
  dataRows.forEach((r, i) => {
    const sheetRow = r + 1;
    const id = get(r, "guest_id");
    const name = get(r, "name");
    const email = get(r, "email");
    const label = `Row ${sheetRow}${id ? ` (${id})` : ""}`;
    let rowOk = true;
    if (!id) {
      errors.push(`${label}: guest_id is missing.`);
      rowOk = false;
    }
    if (!name) {
      errors.push(`${label}: name is missing.`);
      rowOk = false;
    }
    if (!email) {
      errors.push(`${label}: email is missing.`);
      rowOk = false;
    } else if (!isValidEmail(email)) {
      errors.push(`${label}: email "${email}" is not a valid email address.`);
      rowOk = false;
    }
    let vip = false;
    if (map.vip !== undefined) {
      const parsed = parseVip(m.raw[r][map.vip] ?? null, get(r, "vip"));
      if (parsed === null) {
        errors.push(`${label}: vip value "${get(r, "vip")}" is not understood (use Yes or No).`);
        rowOk = false;
      } else vip = parsed;
    }
    if (id) {
      const prev = seenIds.get(id);
      if (prev !== undefined) {
        errors.push(`${label}: guest_id "${id}" is used twice (also on row ${prev}).`);
        rowOk = false;
      } else seenIds.set(id, sheetRow);
    }
    if (email && isValidEmail(email)) {
      const lc = email.toLowerCase();
      const prev = seenEmails.get(lc);
      if (prev !== undefined) {
        errors.push(`${label}: email "${email}" is used twice (also on row ${prev}).`);
        rowOk = false;
      } else seenEmails.set(lc, sheetRow);
    }
    if (rowOk)
      guests.push({
        guest_id: id,
        name,
        email,
        email_lc: email.toLowerCase(),
        is_vip: vip,
        row_order: i,
        sheet_row: sheetRow,
      });
  });
  return { errors, warnings, guests };
}
