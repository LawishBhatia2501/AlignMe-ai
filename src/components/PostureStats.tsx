import {
  score,
  duration,
  clock,
  type Summary,
  type Sample,
} from "@/utils/postureClassifier";
export function Breakdown({ s }: { s: Summary }) {
  const total = duration(s);
  const sections = [
    ["good", "Good"],
    ["okay", "Okay"],
    ["bad", "Adjust"],
  ] as const;
  return (
    <>
      <div className="segments">
        {sections.map(([key]) => (
          <div
            key={key}
            className={key}
            style={{ width: (total ? (s[key] * 100) / total : 0) + "%" }}
          />
        ))}
      </div>
      <div className="legend">
        {sections.map(([key, name]) => (
          <span key={key}>
            <i className={key} />
            {name}{" "}
            <b>{total ? Math.round((s[key] * 100) / total) + "%" : "—"}</b>
          </span>
        ))}
      </div>
    </>
  );
}
export function Score({ s }: { s: Summary }) {
  const n = score(s);
  return (
    <div className="scoreBox">
      <div
        className="scoreRing"
        style={{
          background:
            "conic-gradient(var(--green) " +
            (n || 0) +
            "%, var(--borderline) 0)",
        }}
      >
        <b>{n ?? "—"}</b>
      </div>
      <div>
        <h2>Posture score</h2>
        <small>Good time earns full credit, okay time earns half.</small>
      </div>
    </div>
  );
}
export default function PostureStats({
  s,
  samples,
}: {
  s: Summary;
  samples: Sample[];
}) {
  const last = samples.slice(-60);
  return (
    <div className="panel readings">
      <div className="row">
        <h2>Back angle</h2>
        <small>Last 60 readings · 0–180°</small>
      </div>
      {last.length > 1 ? (
        <svg
          className="lineplot"
          role="img"
          aria-label="Back angle over time"
          viewBox="0 0 600 95"
          preserveAspectRatio="none"
        >
          {[0, 45, 90].map((y) => (
            <path
              key={y}
              d={"M0 " + (y + 2) + "H600"}
              stroke="var(--borderline)"
              strokeDasharray="4 3"
            />
          ))}
          <polyline
            stroke="var(--green)"
            fill="none"
            vectorEffect="non-scaling-stroke"
            strokeWidth="2.5"
            points={last
              .map((p, i) =>
                [(600 * i) / (last.length - 1), 92 - p.back / 2].join(","),
              )
              .join(" ")}
          />
        </svg>
      ) : (
        <p className="waiting">Your trend will appear after two readings.</p>
      )}
      <div className="row">
        <small>Untracked {clock(s.missing)}</small>
        <small>
          {s.reminders} posture {s.reminders === 1 ? "reminder" : "reminders"}
        </small>
      </div>
    </div>
  );
}
