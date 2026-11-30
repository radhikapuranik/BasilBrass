/** The slim "where you are / what happens next" strip shown under the header on every page. */
export function NextStrip({ children, live = false }: { children: React.ReactNode; live?: boolean }) {
  return (
    <div className="nextstrip" role="status" aria-live="polite">
      <div className="shell">
        <span className={`pin${live ? " live" : ""}`} aria-hidden />
        <span>{children}</span>
      </div>
    </div>
  );
}
