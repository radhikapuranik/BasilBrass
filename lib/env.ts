export interface AppConfig {
  appUrl: string;
  from: string;
  /** Max real emails per rolling 24 h (Gmail allows ~500/day on a personal account; we stop at 400). */
  dailyCap: number;
  /** Send a short reply-back to a decline or opt-out? Default false: a declined guest is never emailed again. */
  ackOnDecline: boolean;
}

export function config(): AppConfig {
  const url = (process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "") || "http://localhost:3000").replace(/\/$/, "");
  return {
    appUrl: url,
    from: `Basil & Brass RSVP <${(process.env.GMAIL_SENDER || "rsvp@not-configured.invalid").trim()}>`,
    dailyCap: Number(process.env.EMAIL_DAILY_CAP || 400),
    ackOnDecline: process.env.ACK_ON_DECLINE === "true",
  };
}
