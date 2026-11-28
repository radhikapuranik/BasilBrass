/** Apply the database migration: npm run migrate */
import fs from "fs";
import { PgStore } from "../lib/store/pg";

for (const line of fs.existsSync(".env.local") ? fs.readFileSync(".env.local", "utf8").split("\n") : []) {
  const m = /^([A-Z_]+)=(.*)$/.exec(line);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
}
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
new PgStore(process.env.DATABASE_URL)
  .migrate(true)
  .then(() => console.log("Migration applied."))
  .catch((e) => {
    console.error("Migration failed:", e.message);
    process.exit(1);
  });
