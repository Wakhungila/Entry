import type { ReactNode } from "react";

type StatusViewProps = {
  code: string;
  eyebrow: string;
  title: ReactNode;
  copy: string;
  actions: ReactNode;
  note?: ReactNode;
  artLabel?: string;
};

export default function StatusView({ code, eyebrow, title, copy, actions, note, artLabel = "Keep this stub. It will not get you in." }: StatusViewProps) {
  return (
    <section className="status-page">
      <div className="container status-grid">
        <div className="status-copy reveal">
          <p className="eyebrow">{eyebrow}</p>
          <div className="status-code" aria-hidden="true">
            {code}
            <i />
          </div>
          <h1>{title}</h1>
          <p className="status-text">{copy}</p>
          <div className="status-actions">{actions}</div>
          {note ? <p className="status-note">{note}</p> : null}
        </div>

        <div className="status-art" aria-hidden="true">
          <div className="status-ticket">
            <div className="status-ticket-head">
              <span>Entry</span>
              <span>Admit one</span>
            </div>
            <div className="status-ticket-code">{code}</div>
            <div className="status-ticket-rule" />
            <p>{artLabel}</p>
            <div className="status-barcode" />
            <div className="status-ticket-foot">
              <span>Good nights start here</span>
              <span>No. {code}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
