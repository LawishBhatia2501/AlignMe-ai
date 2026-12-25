import {
  metrics,
  metricKeys,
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
      {!!s.partial && (
        <small className="partialTime">
          {clock(s.partial)} scored without a full back measurement.
        </small>
      )}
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
        <small>
          Based on visible checks. Good earns full credit, okay earns half.
        </small>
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
  const latest = samples[samples.length - 1];
  const key = metricKeys.find((k) => latest?.[k] != null);
  const last = samples.slice(-60);
  const [name, unit, limit] = key ? metrics[key] : ["Live trend", "", 0];
  const maximum = key
    ? Math.max(limit, ...last.map((r) => Math.ceil(r[key] ?? 0)))
    : 0;
  let previous = false;
  const line = key
    ? last
        .map((r, i) => {
          if (r[key] == null) {
            previous = false;
            return "";
          }
          const cmd = previous ? "L" : "M";
          previous = true;
          return (
            cmd +
            (600 * i) / Math.max(1, last.length - 1) +
            " " +
            (92 - (90 * r[key]) / maximum)
          );
        })
        .join(" ")
    : "";

  return (
    <div className="panel readings">
      <div className="row">
        <h2>{name}</h2>
        <small>Last 60 readings{key ? " · 0–" + maximum + unit : ""}</small>
      </div>
      {line.includes("L") ? (
        <svg
          className="lineplot"
          role="img"
          aria-label={name + " over time"}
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
          <path
            d={line}
            stroke="var(--green)"
            fill="none"
            vectorEffect="non-scaling-stroke"
            strokeWidth="2.5"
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
