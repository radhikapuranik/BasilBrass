/** Builds demo/test Excel files in public/samples (npx tsx scripts/make-samples.ts). */
import fs from "fs";
import * as XLSX from "xlsx";

const GH = ["guest_id", "name", "email", "vip"];
const EH = ["event_id", "event_name", "venue_capacity", "host_email", "reminder_gap_minutes", "rsvp_window_minutes"];
function write(name: string, sheets: Record<string, unknown[][]>) {
  const wb = XLSX.utils.book_new();
  for (const [s, rows] of Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), s);
  fs.writeFileSync(`public/samples/${name}`, XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}
const people = ["Neha Joshi", "Rohan Mehta", "Priya Sharma", "Arjun Kulkarni", "Ananya Iyer", "Vikram Desai", "Kavya Nair", "Siddharth Rao", "Meera Pillai", "Aditya Gokhale"];
write("demo_10_guests_capacity_8.xlsx", {
  Guests: [GH, ...people.map((n, i) => [`G${String(i + 1).padStart(3, "0")}`, n, `${n.toLowerCase().replace(" ", ".")}@example.com`, i === 0 || i === 3 ? "Yes" : "No"])],
  Event: [EH, ["EV-DEMO", "Winter Client Dinner", 8, "host@example.com", 5, 20]],
});
write("broken_guest_list.xlsx", {
  Guests: [GH, ["G001", "Neha Joshi", "neha.joshi@example.com", "Yes"], ["G002", "Rohan Mehta", "", "No"], ["G002", "Priya Sharma", "priya@example", "maybe"]],
  Event: [EH, ["EV-BAD", "Broken Dinner", 0, "host@example.com", 15, 45]],
});
console.log("samples written");
