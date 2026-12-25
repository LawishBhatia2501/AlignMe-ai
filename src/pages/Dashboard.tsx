import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Download, History, Video } from "lucide-react";
import { toast } from "sonner";
import { api, guestSessions, writeGuest, exportSummary } from "../utils/data";
import { useApp } from "../hooks/useApp";
import {
  clock,
  duration,
  score,
  fresh,
  type Summary,
} from "../utils/postureClassifier";
import SessionHistory from "../components/SessionHistory";
import { Score, Breakdown } from "../components/PostureStats";
function merge(rows: Summary[]) {
  const s = fresh();
  for (const row of rows) {
    s.partial += row.partial ?? 0;
    for (const key of ["good", "okay", "bad", "missing", "reminders"] as const)
      s[key] += row[key];
  }
  return s;
}
const dateKey = (ts: number) => new Date(ts).toDateString();
export default function Dashboard() {
  const { user } = useApp();
  const [rows, setRows] = useState<Summary[]>([]),
    [range, select] = useState(7),
    [loading, setLoading] = useState(true),
    [error, report] = useState(""),
    [reload, retry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      report("");
      try {
        if (!user) {
          setRows(guestSessions());
          return;
        }
        const data = await api("sessions");
        if (data.username !== user)
          throw Error("Account changed. Refresh this page.");
        if (!cancelled) setRows(data.sessions);
      } catch (e) {
        if (!cancelled) report(e.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [user, reload]);
  async function remove(id: string) {
    if (!confirm("Permanently delete this session?")) return;
    try {
      if (user) await api("sessions/" + id, "DELETE", undefined, user);
      else writeGuest(guestSessions().filter((s) => s.id !== id));
      setRows((old) => old.filter((s) => s.id !== id));
    } catch (e) {
      toast.error(e.message);
    }
  }
  const dates = Array.from({ length: range }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i - range + 1);
    return d;
  });
  const groups = dates.map((d) =>
    rows.filter((s) => dateKey(s.date) === d.toDateString()),
  );
  const filtered = groups.flat(),
    s = merge(filtered);
  return (
    <>
      <div className="pageTitle">
        <div>
          <p className="kicker">
            {user ? "Synced · " + user : "On this device"}
          </p>
          <h1>Your progress</h1>
        </div>
        <div className="buttons">
          <Link className="cta" to="/monitor">
            <Video />
            Start monitoring
          </Link>
        </div>
      </div>
      {loading ? (
        <p className="empty">Loading history…</p>
      ) : error ? (
        <div role="alert" className="notice">
          {error} <button onClick={() => retry(reload + 1)}>Retry</button>
        </div>
      ) : (
        <>
          <div className="row range">
            <h2>Activity overview</h2>
            <div className="switcher">
              {[1, 7, 30].map((n, i) => (
                <button
                  key={n}
                  aria-pressed={range === n}
                  onClick={() => select(n)}
                >
                  {["Today", "7 days", "30 days"][i]}
                </button>
              ))}
            </div>
          </div>
          <div className="statsGrid">
            <section className="panel">
              <Score s={s} />
              <Breakdown s={s} />
            </section>
            <section className="panel minutes">
              {[
                ["Tracked time", clock(duration(s))],
                ["Sessions", filtered.length],
                ["Reminders", s.reminders],
                ["Untracked time", clock(s.missing)],
              ].map(([label, n]) => (
                <div key={label}>
                  <small>{label}</small>
                  <strong>{n}</strong>
                </div>
              ))}
            </section>
          </div>
          {range > 1 && (
            <section className="panel trends">
              <h2>Daily posture score</h2>
              {!filtered.length ? (
                <p className="waiting">No sessions in this period.</p>
              ) : (
                <div className="bars">
                  {groups.map((group, i) => {
                    const n = score(merge(group)),
                      d = dates[i];
                    return (
                      <div
                        className="bar"
                        key={d.toISOString()}
                        title={d.toDateString() + " · " + (n ?? "No session")}
                      >
                        <b>{n ?? ""}</b>
                        <span
                          style={{
                            height: n === null ? 2 : n + 3,
                            opacity: n === null ? 0.17 : 1,
                          }}
                        />
                        <small>
                          {range === 7
                            ? d.toLocaleDateString([], { weekday: "short" })
                            : i % 5 === 0
                              ? d.getDate()
                              : ""}
                        </small>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
          <section className="panel history">
            <div className="row">
              <h2>Session history</h2>
              <button
                className="secondary"
                disabled={!rows.length}
                onClick={() => exportSummary(rows)}
              >
                <Download />
                Export CSV
              </button>
            </div>
            {rows.length ? (
              <SessionHistory rows={rows} remove={remove} />
            ) : (
              <div className="empty">
                <History />
                <h2>No saved sessions yet</h2>
                <p>
                  End a monitoring session and choose Save session to see it
                  here.
                </p>
              </div>
            )}
          </section>
          {!user && (
            <Link to="/account" className="simLink">
              Sign in to sync new summaries across devices <ArrowRight />
            </Link>
          )}
        </>
      )}
    </>
  );
}
