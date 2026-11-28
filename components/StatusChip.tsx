const ICON: Record<string, string> = { ATTENDING: "✓", WAITLISTED: "⏳", DECLINED: "✕", NO_REPLY: "…", CLARIFYING: "?" };
const LABEL: Record<string, string> = { ATTENDING: "Attending", WAITLISTED: "Waitlisted", DECLINED: "Declined", NO_REPLY: "No reply", CLARIFYING: "Asked to clarify" };

export function StatusChip({ status }: { status: string }) {
  return (
    <span className={`chip ${status}`} title={status}>
      <span aria-hidden>{ICON[status] ?? "•"}</span>
      {LABEL[status] ?? status}
    </span>
  );
}
