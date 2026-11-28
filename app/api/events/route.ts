import { createRunFromUpload } from "@/lib/engine";
import { MAX_FILE_BYTES } from "@/lib/format";
import { fail, getDeps, json, options, route } from "@/lib/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const OPTIONS = options;

/** Upload one Excel file: multipart field `file`, or JSON {filename, file_base64}. */
export const POST = route(async (req: Request) => {
  const type = req.headers.get("content-type") || "";
  let filename = "";
  let data: Uint8Array | null = null;
  if (type.includes("multipart/form-data")) {
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return fail(400, "Could not read the upload. Send the Excel file as multipart field \"file\".");
    }
    const f = form.get("file") ?? [...form.values()].find((v) => typeof v === "object");
    if (!f || typeof f === "string") return fail(400, "No file found. Send the Excel file in the multipart field \"file\".");
    const file = f as File;
    filename = file.name || "upload.xlsx";
    if (file.size > MAX_FILE_BYTES) data = new Uint8Array(MAX_FILE_BYTES + 1);
    else data = new Uint8Array(await file.arrayBuffer());
  } else {
    let body: Record<string, unknown>;
    try {
      body = JSON.parse((await req.text()) || "{}");
    } catch {
      return fail(400, "The request body is not valid JSON. Send multipart field \"file\" or JSON {filename, file_base64}.");
    }
    const b64 = String(body.file_base64 ?? body.file ?? body.content_base64 ?? "");
    filename = String(body.filename ?? body.name ?? "upload.xlsx");
    if (!b64) return fail(400, "No file found. Send multipart field \"file\" or JSON {filename, file_base64}.");
    try {
      data = new Uint8Array(Buffer.from(b64.replace(/^data:[^,]*,/, ""), "base64"));
    } catch {
      return fail(400, "file_base64 is not valid base64.");
    }
  }
  const r = await createRunFromUpload(getDeps(), filename, data);
  if (!r.ok)
    return json({ ok: false, errors: r.errors, warnings: r.warnings, guest_emails_sent: 0, host_notified: r.host_notified, event_id: r.event_id, upload_id: r.upload_id }, 422);
  return json(
    {
      ok: true,
      run_id: r.run_id,
      event_id: r.event_id,
      guests: r.guests,
      warnings: r.warnings,
      errors: [],
      invites_sent: r.invites_sent,
      first_email_at: r.first_email_at,
      closes_at: r.closes_at,
      links: { status: `/api/events/${r.run_id}`, report: `/api/events/${r.run_id}/report`, outbox: `/api/events/${r.run_id}/outbox`, dashboard: `/events/${r.run_id}` },
    },
    201,
  );
});

/** List recent runs. */
export const GET = route(async (req: Request) => {
  const limit = Math.min(200, Math.max(1, Number(new URL(req.url).searchParams.get("limit")) || 50));
  const runs = await getDeps().store.listRuns(limit);
  return json({ ok: true, runs });
});
