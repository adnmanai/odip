import { useState } from "react";

interface ProFeatureGateProps {
  title: string;
  description: string;
  ctaLabel: string;
  note: string;
}

export function ProFeatureGate({ title, description, ctaLabel, note }: ProFeatureGateProps) {
  const [showNote, setShowNote] = useState(false);

  return (
    <section className="pro-gate" aria-label={title}>
      <div className="pro-gate-body">
        <span className="pro-pill">PRO</span>
        <div>
          <h3>{title}</h3>
          <p>{description}</p>
          {showNote && <p className="pro-note">{note}</p>}
        </div>
      </div>
      <button type="button" className="pro-btn" onClick={() => setShowNote((v) => !v)}>
        {ctaLabel}
      </button>
    </section>
  );
}
