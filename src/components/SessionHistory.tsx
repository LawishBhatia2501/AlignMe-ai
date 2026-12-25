import { Trash2 } from "lucide-react";
import {
  clock,
  duration,
  score,
  type Summary,
} from "@/utils/postureClassifier";
import { Breakdown } from "./PostureStats";
export default function SessionHistory({
  rows,
  remove,
}: {
  rows: Summary[];
  remove: (id: string) => void;
}) {
  return (
    <div>
      {rows.map((s) => (
        <article className="session" key={s.id}>
          <details>
            <summary>
              <strong>
                {new Date(s.date).toLocaleString([], {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </strong>
              <span>{clock(duration(s))}</span>
              <b>{score(s)}/100</b>
            </summary>
            <Breakdown s={s} />
            <small>
              {s.legacy
                ? "Estimated from an older frame-based session."
                : s.reminders +
                  " reminders · " +
                  clock(s.missing) +
                  " untracked"}
            </small>
          </details>
          <button
            className="icon"
            aria-label="Delete session"
            onClick={() => remove(s.id)}
          >
            <Trash2 />
          </button>
        </article>
      ))}
    </div>
  );
}
