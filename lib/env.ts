export interface AppConfig {
  appUrl: string;
  from: string;
  deliveryMode: "safe" | "live";
  testInbox: string;
  inboundAddress: string;
  /** Max real emails per rolling 24 h (Resend free plan allows 100/day). */
  dailyCap: number;
}

export function config(): AppConfig {
  const url = (process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "") || "http://localhost:3000").replace(/\/$/, "");
  return {
    appUrl: url,
    from: process.env.RESEND_FROM || "Basil & Brass RSVP <onboarding@resend.dev>",
    deliveryMode: process.env.DELIVERY_MODE === "live" ? "live" : "safe",
    testInbox: (process.env.TEST_INBOX || "").trim(),
    inboundAddress: (process.env.RESEND_INBOUND_ADDRESS || "").trim(),
    dailyCap: Number(process.env.EMAIL_DAILY_CAP || 90),
  };
}
