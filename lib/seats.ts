import { SKIP_AND_CONTINUE, SPLIT_PARTIES } from "./format";
import type { Guest, SeatState } from "./types";

export const partySize = (g: Pick<Guest, "plus_ones">) => 1 + Math.max(0, g.plus_ones);

/**
 * Seat order: VIPs with a clear YES first (by confirmed_at), then everyone else
 * (by confirmed_at), ties broken by original row order.
 */
export function seatOrder(guests: Guest[]): Guest[] {
  return guests
    .filter((g) => g.state === "YES")
    .sort((a, b) => {
      if (a.is_vip !== b.is_vip) return a.is_vip ? -1 : 1;
      const ta = a.confirmed_at ? Date.parse(a.confirmed_at) : Number.MAX_SAFE_INTEGER;
      const tb = b.confirmed_at ? Date.parse(b.confirmed_at) : Number.MAX_SAFE_INTEGER;
      if (ta !== tb) return ta - tb;
      return a.row_order - b.row_order;
    });
}

/**
 * Pure seat allocation. Returns the seat state for every guest (null for non-YES guests).
 * Never splits a party; never exceeds capacity; skips a party that doesn't fit and keeps going.
 */
export function allocateSeats(guests: Guest[], capacity: number): Map<string, SeatState> {
  const out = new Map<string, SeatState>();
  for (const g of guests) out.set(g.id, null);
  let remaining = Math.max(0, capacity);
  let blocked = false;
  for (const g of seatOrder(guests)) {
    const size = partySize(g);
    if (!blocked && size <= remaining) {
      out.set(g.id, "SEATED");
      remaining -= size;
    } else {
      out.set(g.id, "WAITLISTED");
      if (!SKIP_AND_CONTINUE) blocked = true;
    }
  }
  void SPLIT_PARTIES; // parties are never split (documented constant)
  return out;
}

export function seatedTotal(guests: Guest[]): number {
  return guests.filter((g) => g.state === "YES" && g.seat_state === "SEATED").reduce((s, g) => s + partySize(g), 0);
}
