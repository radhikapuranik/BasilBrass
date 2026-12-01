// npm run gmail:auth: one-time Google sign-in for the app's Gmail account (loopback OAuth for a Desktop app client).
// Opens the browser; you sign in and click Allow; the refresh token and the signed-in address are written into .env.local
// as GOOGLE_REFRESH_TOKEN and GMAIL_SENDER. Nothing secret is printed.
import { createServer } from "node:http";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";


try { process.loadEnvFile(".env.local"); } catch { /* no .env.local yet */ }
const id = process.env.GOOGLE_CLIENT_ID, secret = process.env.GOOGLE_CLIENT_SECRET;
if (!id || !secret) {
  console.error("Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env.local first (from the Desktop app OAuth client).");
  process.exit(1);
}
const SCOPES = ["https://www.googleapis.com/auth/gmail.send", "https://www.googleapis.com/auth/gmail.modify"];
const state = randomBytes(16).toString("hex");

function setEnv(key: string, value: string) {
  const path = ".env.local";
  const lines = existsSync(path) ? readFileSync(path, "utf8").split("\n") : [];
  const line = `${key}="${value}"`;
  const i = lines.findIndex((l) => l.startsWith(`${key}=`));
  if (i >= 0) lines[i] = line; else lines.push(line);
  writeFileSync(path, lines.join("\n").replace(/\n*$/, "\n"));
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  if (url.pathname !== "/callback") { res.writeHead(404).end(); return; }
  const code = url.searchParams.get("code");
  if (url.searchParams.get("state") !== state || !code) {
    res.writeHead(400).end(`Sign-in failed: ${url.searchParams.get("error") ?? "missing code"}. You can close this tab.`);
    console.error(`Sign-in failed: ${url.searchParams.get("error") ?? "missing code"}`);
    server.close(); return;
  }
  const port = (server.address() as { port: number }).port;
  const t = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: id, client_secret: secret, redirect_uri: `http://127.0.0.1:${port}/callback`, grant_type: "authorization_code" }),
  }).then((r) => r.json() as Promise<{ refresh_token?: string; access_token?: string; error?: string; error_description?: string }>);
  if (!t.refresh_token || !t.access_token) {
    res.writeHead(500).end("No refresh token returned. Close this tab and see the terminal.");
    console.error(`No refresh token: ${t.error ?? ""} ${t.error_description ?? ""}`.trim());
    server.close(); return;
  }
  const prof = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile", { headers: { Authorization: `Bearer ${t.access_token}` } }).then((r) => r.json() as Promise<{ emailAddress?: string }>);
  setEnv("GOOGLE_REFRESH_TOKEN", t.refresh_token);
  if (prof.emailAddress) setEnv("GMAIL_SENDER", prof.emailAddress);
  res.writeHead(200, { "Content-Type": "text/plain" }).end("Done. Basil & Brass RSVP can now send and read email from this account. You can close this tab.");
  console.log(`Saved GOOGLE_REFRESH_TOKEN and GMAIL_SENDER to .env.local (signed in as ${prof.emailAddress ? "the account you chose" : "unknown"}).`);
  server.close();
});

server.listen(0, "127.0.0.1", () => {
  const port = (server.address() as { port: number }).port;
  const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  auth.search = new URLSearchParams({
    client_id: id, redirect_uri: `http://127.0.0.1:${port}/callback`, response_type: "code",
    scope: SCOPES.join(" "), access_type: "offline", prompt: "consent", state,
    ...(process.env.GMAIL_LOGIN_HINT ? { login_hint: process.env.GMAIL_LOGIN_HINT } : {}),
  }).toString();
  console.log("Opening your browser to sign in to Google. If it does not open, paste this link into a browser:\n" + auth.toString());
  if (!process.env.NO_OPEN) execFile(process.platform === "darwin" ? "open" : "xdg-open", [auth.toString()], () => undefined);
});
