import { useState } from "react";
import {
  metrics,
  metricKeys,
  score,
  duration,
  clock,
  type Summary,
  type Sample,
  type Metric,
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
  const [selected, select] = useState<Metric | null>(null);
  const last = samples.slice(-60);
  const latest = last[last.length - 1];
  const available = metricKeys.filter((k) => last.some((r) => r[k] != null));
  const key = available.includes(selected)
    ? selected
    : available.find((k) => latest?.[k] != null);
  const [name, unit, limit] = key ? metrics[key] : ["", "", 0];
  const maximum = key
    ? Math.max(limit, ...last.map((r) => Math.ceil(r[key] ?? 0)))
    : 0;
  const points = key
    ? last.flatMap((r, i) => {
        if (r[key] == null) return [];
        const previous = last[i - 1];
        const connected =
          previous?.[key] != null &&
          !r.interrupted &&
          r.time - previous.time <= 2000;
        return [
          {
            x: 4 + (592 * i) / Math.max(1, last.length - 1),
            y: 92 - (89 * r[key]) / maximum,
            value: r[key],
            connected,
          },
        ];
      })
    : [];
  const line = points
    .map(({ x, y, connected }) => (connected ? "L" : "M") + x + " " + y)
    .join(" ");
  return (
    <div className="panel readings">
      <div className="row trendHeading">
        <h2>Measurement trend</h2>
        {key ? (
          <select
            aria-label="Trend measurement"
            value={key}
            onChange={(event) => select(event.target.value as Metric)}
          >
            {available.map((k) => (
              <option key={k} value={k}>
                {metrics[k][0]}
              </option>
            ))}
          </select>
        ) : (
          <small>Last 60 readings</small>
        )}
      </div>
      {points.length > 0 && (
        <div className="row trendLabels">
          <small>
            Last recorded{" "}
            <b>
              {points[points.length - 1].value.toFixed(1)}
              {unit}
            </b>
          </small>
          <small>
            Scale 0–{maximum}
            {unit}
          </small>
        </div>
      )}
      {last.length > 1 ? (
        <svg
          className="lineplot"
          role="img"
          aria-label={name + " in the last " + last.length + " readings"}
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
          {points.map(
            ({ x, y }, i) =>
              !points[i].connected &&
              !points[i + 1]?.connected && (
                <circle key={x} cx={x} cy={y} r="3" fill="var(--green)" />
              ),
          )}
        </svg>
      ) : (
        <p className="waiting">Your trend will appear after two readings.</p>
      )}
      {last.length > 1 && (
        <small>
          Last {last.length} readings · Gaps indicate a pause or missing data.
        </small>
      )}
      <div className="row trendLabels">
        <small>Untracked {clock(s.missing)}</small>
        <small>
          {s.reminders} posture {s.reminders === 1 ? "reminder" : "reminders"}
        </small>
      </div>
    </div>
  );
}
