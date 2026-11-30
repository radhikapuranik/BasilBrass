import Link from "next/link";
import { IconHelp, IconUpload } from "@/components/ui/icons";

export default function NotFound() {
  return (
    <div className="shell page">
      <div className="card empty" style={{ maxWidth: 560, margin: "24px auto" }}>
        <div className="art">
          <IconHelp size={32} />
        </div>
        <div className="eyebrow">404</div>
        <h1 style={{ fontSize: 32 }}>This page isn&apos;t on the guest list</h1>
        <p className="muted">It may have moved, or the link may be mistyped. Nothing has been sent or changed.</p>
        <div className="row" style={{ justifyContent: "center" }}>
          <Link className="btn" href="/">
            <IconUpload size={18} /> Upload a guest list
          </Link>
          <Link className="btn secondary" href="/events">
            See events
          </Link>
        </div>
      </div>
    </div>
  );
}
