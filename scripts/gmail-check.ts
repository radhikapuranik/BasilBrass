// npm run gmail:check: harmless test of the Gmail connection (reads the profile). Prints "works" or what to fix.
try { process.loadEnvFile(".env.local"); } catch { /* none */ }
async function main() {
  const { gmailConfigured, profile } = await import("../lib/email/gmail");
  if (!gmailConfigured()) { console.log("doesn't work: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN or GMAIL_SENDER is missing in .env.local"); process.exit(1); }
  try {
    const p = await profile();
    console.log(p.emailAddress?.toLowerCase() === process.env.GMAIL_SENDER?.toLowerCase() ? "works: signed in as the GMAIL_SENDER account" : "works, but GMAIL_SENDER does not match the signed-in account; run npm run gmail:auth again");
  } catch (e) { console.log(`doesn't work: ${String((e as Error).message)}`); process.exit(1); }
}
main();
