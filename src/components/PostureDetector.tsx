import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Video,
  Pause,
  Play,
  Square,
  ScanLine,
  Check,
  Download,
  RotateCcw,
  Volume2,
  VolumeX,
  Timer,
  ShieldCheck,
  Settings,
  PersonStanding,
  CameraOff,
} from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/hooks/useApp";
import { useCamera } from "@/hooks/useCamera";
import {
  Tracker,
  duration,
  clock,
  scope,
  metricKeys,
  metrics,
  checkMetric,
  type Reading,
  type Sample,
} from "@/utils/postureClassifier";
import {
  api,
  csv,
  guestSessions,
  writeGuest,
  exportSummary,
} from "@/utils/data";
import PostureStats, { Score, Breakdown } from "./PostureStats";
type Mode = "idle" | "running" | "paused" | "ended";
export default function PostureDetector() {
  const { settings, setSettings, user, openSettings } = useApp();
  const [mode, change] = useState<Mode>("idle");
  const [t, replace] = useState(() => new Tracker());
  const [, render] = useState(0),
    [error, report] = useState("");
  const [saved, mark] = useState(false),
    [saving, busy] = useState(false);
  const audio = useRef<HTMLAudioElement>(null),
    last = useRef(0);
  const running = mode === "running",
    ended = mode === "ended";
  const { video, canvas, ready } = useCamera(
    running,
    (r) => {
      const now = Math.round(performance.now());
      if (duration(t.summary) + t.summary.missing >= 23 * 3600000) {
        stop("ended");
        toast("Session limit reached. Save your summary to continue.");
        return;
      }
      if (t.frame(now, r, settings)) {
        toast(t.tip);
        if (settings.audio && audio.current) {
          audio.current.currentTime = 0;
          audio.current
            .play()
            .catch(() =>
              toast("Audio blocked. Check your browser’s sound settings."),
            );
        }
      }
      if (now - last.current > 160) {
        last.current = now;
        render(now);
      }
    },
    (message) => {
      t.pause();
      report(message);
      change("paused");
    },
  );
  const s = t.summary,
    total = duration(s);
  const valid = total >= 1000;
  useEffect(() => {
    if (!settings.audio || !running) audio.current?.pause();
    if (!running) return;
    function hide() {
      if (document.hidden) {
        t.pause();
        change("paused");
      }
    }

    document.addEventListener("visibilitychange", hide);

    return () => {
      document.removeEventListener("visibilitychange", hide);
    };
  }, [running, t, settings.audio]);
  useEffect(() => {
    if (saved || mode === "idle") return;
    const leaving = (e: BeforeUnloadEvent) => {
      if (duration(t.summary) > 0) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    const navigation = (e: MouseEvent) => {
      if (
        !e.ctrlKey &&
        !e.metaKey &&
        e.target instanceof Element &&
        e.target.closest("a[href]") &&
        duration(t.summary) > 0 &&
        !confirm("Leave and discard this unsaved session?")
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", leaving);
    document.addEventListener("click", navigation, true);
    return () => {
      window.removeEventListener("beforeunload", leaving);
      document.removeEventListener("click", navigation, true);
    };
  }, [saved, t, mode]);
  function launch() {
    report("");
    if (!total) s.date = Date.now();
    change("running");
  }
  function stop(next: Mode) {
    t.pause();
    change(next);
    report("");
  }
  function reset() {
    if (total && !saved && !confirm("Discard this unsaved session?")) return;
    replace(new Tracker());
    report("");
    mark(false);
    change("idle");
  }
  async function save() {
    busy(true);
    report("");
    try {
      if (user) await api("sessions", "POST", s, user);
      else writeGuest([s, ...guestSessions().filter((x) => x.id !== s.id)]);
      mark(true);
      toast.success("Session saved");
    } catch (e) {
      report(e.message || "Save failed. Export a copy before leaving.");
    } finally {
      busy(false);
    }
  }
  function download() {
    csv("alignme-readings", [
      [
        "Time (UTC)",
        "View",
        ...metricKeys.map(
          (key) => metrics[key][0] + " (" + metrics[key][1] + ")",
        ),
        "Status",
      ],
      ...t.samples.map((x) => [
        new Date(x.time).toISOString(),
        scope(x).replace(",", ""),
        ...metricKeys.map((key) => x[key]?.toFixed(1) ?? ""),
        x.status ?? "Reference only",
      ]),
    ]);
  }
  const status = !running
    ? ended
      ? "Session complete"
      : mode === "paused"
        ? "Paused"
        : "Camera off"
    : !ready
      ? "Starting camera…"
      : t.calibrating
        ? "Calibrating"
        : !t.status
          ? t.reading
            ? "Reference only"
            : "Waiting for a person"
          : {
              good: t.reading?.back != null ? "Good posture" : "Within range",
              okay: "Slight deviation",
              bad: "Adjust posture",
            }[t.status];
  return (
    <>
      <div className="pageTitle">
        <div>
          <p className="kicker">Posture monitor</p>
          <h1>{ended ? "Session summary" : "Your desk session"}</h1>
        </div>
        <div className="buttons">
          <button
            className="secondary"
            onClick={() => setSettings({ ...settings, audio: !settings.audio })}
          >
            {settings.audio ? <Volume2 /> : <VolumeX />}Sound{" "}
            {settings.audio ? "on" : "off"}
          </button>
          <button className="secondary" onClick={openSettings}>
            <Settings />
            Settings
          </button>
        </div>
      </div>
      <audio ref={audio} preload="auto" src="/alert.wav" />
      {error && (
        <div className="notice" role="alert">
          {error}
        </div>
      )}
      {t.breakDue && running && settings.breakMinutes > 0 && (
        <div className="notice row" role="status">
          <PersonStanding />
          Time for a movement break.
          <div className="buttons">
            <button
              onClick={() => {
                t.dismissBreak();
                stop("paused");
              }}
            >
              Pause now
            </button>
            <button
              onClick={() => {
                t.dismissBreak();
                render((n) => n + 1);
              }}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
      <div className="monitorGrid">
        <div className="stack">
          <section className="panel cameraCard">
            <div className="row">
              <strong className="camState">
                <i className={running && ready && t.status ? t.status : ""} />
                {status}
              </strong>
              <span className="timer">
                <Timer size={16} />
                {clock(total)}
              </span>
            </div>
            <div className="feed">
              <video ref={video} playsInline muted hidden={!running} />
              <canvas ref={canvas} hidden={!running || !ready} />
              {running && ready && t.reading && (
                <span className="viewLabel">
                  <ScanLine size={16} />
                  {scope(t.reading)}
                </span>
              )}
              {(!running || !ready) && (
                <div className="cameraIntro">
                  {ended ? <Check /> : running ? <ScanLine /> : <CameraOff />}
                  <h2>
                    {ended
                      ? saved
                        ? "Session saved"
                        : "Ready to save"
                      : running
                        ? "Preparing your camera"
                        : mode === "paused"
                          ? "Camera paused"
                          : "Set up your camera"}
                  </h2>
                  <p>
                    {ended
                      ? saved
                        ? "Open Progress to review your history."
                        : user
                          ? "Save the summary to your account."
                          : "Save the summary on this device."
                      : running
                        ? "Allow camera access and wait for the pose model to load."
                        : "Sit naturally. AlignMe checks what’s visible, even if the camera only shows your face or shoulders."}
                  </p>
                  {!running && !ended && (
                    <button className="cta" onClick={launch}>
                      {mode === "paused" ? <Play /> : <Video />}
                      {error
                        ? "Retry camera"
                        : mode === "paused"
                          ? "Resume"
                          : "Enable camera"}
                    </button>
                  )}
                  {ended &&
                    (saved ? (
                      <Link className="cta" to="/dashboard">
                        View progress
                      </Link>
                    ) : (
                      <button
                        className="cta"
                        onClick={save}
                        disabled={saving || !valid}
                      >
                        {saving ? "Saving…" : "Save session"}
                      </button>
                    ))}
                </div>
              )}
            </div>
            {running && ready ? (
              <div className="tip" aria-live="polite">
                {t.tip}
                {t.calibrating && <progress max={100} value={t.progress} />}
              </div>
            ) : (
              <p className="privacy">
                <ShieldCheck size={16} />
                No images leave your device.{" "}
                {user
                  ? "Only saved summaries sync."
                  : "Guest history stays here."}
              </p>
            )}
            <div className="buttons">
              {running && ready && (
                <button
                  className="secondary"
                  onClick={() => {
                    if (t.calibrating) {
                      t.calibrating = false;
                      t.pause();
                    } else t.calibrate();
                    render((n) => n + 1);
                  }}
                >
                  <ScanLine />
                  {t.calibrating
                    ? "Cancel calibration"
                    : t.baseline
                      ? "Recalibrate"
                      : "Calibrate"}
                </button>
              )}
              {running && (
                <button className="secondary" onClick={() => stop("paused")}>
                  <Pause />
                  Pause
                </button>
              )}
              {(running || mode === "paused") && (
                <button
                  className="cta"
                  onClick={() => stop("ended")}
                  disabled={!valid}
                >
                  <Square />
                  End session
                </button>
              )}
              {mode !== "idle" && (
                <button className="secondary" disabled={saving} onClick={reset}>
                  <RotateCcw />
                  {ended ? "New session" : "Reset"}
                </button>
              )}
              {!valid && t.samples.length > 0 && (
                <button className="secondary" onClick={download}>
                  <Download />
                  Readings CSV
                </button>
              )}
              {ended && (
                <>
                  <button className="secondary" onClick={download}>
                    <Download />
                    Readings CSV
                  </button>
                  <button
                    className="secondary"
                    onClick={() => exportSummary([s])}
                  >
                    <Download />
                    Summary CSV
                  </button>
                </>
              )}
            </div>
          </section>
          <PostureStats s={s} samples={t.samples} />
        </div>
        <div className="stack">
          <section className="panel">
            <Score s={s} />
            <Breakdown s={s} />
          </section>
          {ended ? (
            <SessionRecap samples={t.samples} />
          ) : (
            <>
              <Measurements
                reading={t.reading}
                baseline={t.baseline}
                sensitivity={settings.sensitivity}
              />
              <section className="panel mint">
                <ScanLine />
                <h2>Personal calibration</h2>
                <p>
                  {t.baseline
                    ? "Baseline set at " +
                      metricKeys
                        .filter((k) => t.baseline[k] != null)
                        .map(
                          (k) =>
                            metrics[k][0].toLowerCase() +
                            " " +
                            t.baseline[k].toFixed(1) +
                            metrics[k][1],
                        )
                        .join(" · ") +
                      ". New measurements use standard thresholds."
                    : "Choose Calibrate, then sit comfortably for four seconds. Only consistently visible areas are calibrated."}
                </p>
              </section>
            </>
          )}
        </div>
      </div>
    </>
  );
}

function Measurements({
  reading: r,
  baseline,
  sensitivity,
}: {
  reading: Reading | null;
  baseline: Reading | null;
  sensitivity: number;
}) {
  const available = metricKeys.filter((key) => r?.[key] != null);
  return (
    <section className="panel measurements">
      <h2>Live measurements</h2>
      {!available.length ? (
        <p>
          Visible areas are measured independently. A close-up can show head
          tilt, and a wider view can add shoulders and torso.
        </p>
      ) : (
        <>
          {available.map((key) => {
            const [name, unit] = metrics[key];
            const result = checkMetric(key, r[key], sensitivity, baseline);
            return (
              <div className="metric row" key={key}>
                <div>
                  <span>{name}</span>
                  <small>
                    {result
                      ? `Target ${result.alignment ? "≥" : "<"} ${+result.threshold.toFixed(2)}${unit}`
                      : "Reference only"}
                  </small>
                </div>
                <div className="metricValue">
                  <strong>
                    {r[key].toFixed(1)}
                    {unit}
                  </strong>
                  {result && (
                    <small>
                      <i className={result.status} />
                      {
                        { good: "Good", okay: "Okay", bad: "Adjust" }[
                          result.status
                        ]
                      }
                    </small>
                  )}
                </div>
              </div>
            );
          })}
          <details className="metricNotes">
            <summary>How to read these values</summary>
            <small>
              The lowest rating among visible checks sets your current posture
              rating. Calibration and sensitivity change the targets.
            </small>
            {r.shoulder != null && (
              <small>Shoulder gap is a percentage of frame height.</small>
            )}
            {r.offset != null && (
              <small>Head offset is measured relative to shoulder width.</small>
            )}
            {r.tilt != null && (
              <small>
                Head tilt measures sideways tilt relative to the camera.
              </small>
            )}
            {r.back == null && r.profile == null && (
              <small>Back alignment is excluded from this reading.</small>
            )}
            {available.some(
              (k) => k === "neck" || k.includes("Elbow") || k.includes("Knee"),
            ) && <small>Neck and limb angles are for reference only.</small>}
          </details>
        </>
      )}
    </section>
  );
}

function SessionRecap({ samples }: { samples: Sample[] }) {
  return (
    <section className="panel recap">
      <h2>Session ranges</h2>
      {samples.length ? (
        <>
          <p>Lowest and highest values while each area was visible.</p>
          {metricKeys.map((key) => {
            let low = Infinity,
              high = -Infinity,
              count = 0;
            for (const sample of samples) {
              const value = sample[key];
              if (value == null) continue;
              low = Math.min(low, value);
              high = Math.max(high, value);
              count++;
            }
            if (!count) return null;
            const [name, unit] = metrics[key];
            const min = low.toFixed(1),
              max = high.toFixed(1);
            return (
              <div key={key} className="metric row">
                <div>
                  {name}
                  <small>
                    {count} {count === 1 ? "reading" : "readings"}
                  </small>
                </div>
                <b>
                  {min === max ? min : min + "–" + max}
                  {unit}
                </b>
              </div>
            );
          })}
          <p>
            Download the readings CSV to keep these details. Saved sessions
            contain only the summary.
          </p>
        </>
      ) : (
        <p>No measurements were recorded during this session.</p>
      )}
    </section>
  );
}
