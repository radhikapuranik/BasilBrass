import { IconBan, IconCheck, IconDots, IconHelp, IconHourglass, IconX } from "./ui/icons";

/** Every status has an icon AND a word, never colour alone. */
const META: Record<string, { label: string; Icon: (p: { size?: number }) => React.ReactNode }> = {
  ATTENDING: { label: "Attending", Icon: IconCheck },
  WAITLISTED: { label: "Waitlisted", Icon: IconHourglass },
  DECLINED: { label: "Declined", Icon: IconX },
  NO_REPLY: { label: "No reply", Icon: IconDots },
  CLARIFYING: { label: "Waiting for clarification", Icon: IconHelp },
  OPTED_OUT: { label: "Opted out", Icon: IconBan },
};

export function statusLabel(status: string) {
  return META[status]?.label ?? status;
}

export function StatusChip({ status, short = false }: { status: string; short?: boolean }) {
  const m = META[status];
  const label = m ? (short && status === "CLARIFYING" ? "Clarifying" : m.label) : status;
  return (
    <span className={`chip st-${status}`} data-status={status}>
      {m && <m.Icon size={14} />}
      {label}
    </span>
  );
}
