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
import { Tracker, duration, clock } from "@/utils/postureClassifier";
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
        "Back (degrees)",
        "Shoulder gap (%)",
        "Neck reference (degrees)",
        "Status",
      ],
      ...t.samples.map((x) => [
        new Date(x.time).toISOString(),
        x.back.toFixed(1),
        x.shoulder.toFixed(1),
        x.neck.toFixed(1),
        x.status,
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
          ? "Adjust framing"
          : {
              good: "Good posture",
              okay: "Okay posture",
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
                <i className={running && ready ? "good" : ""} />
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
                        : "Face the camera in good light. Keep both ears, shoulders and hips in the frame."}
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
          <section className="panel">
            <h2>Live measurements</h2>
            {(
              [
                ["Back alignment", t.reading?.back, "°"],
                ["Shoulder height gap", t.reading?.shoulder, "%"],
                ["Neck reference", t.reading?.neck, "°"],
              ] as const
            ).map(([label, n, unit]) => (
              <div className="metric row" key={label}>
                <span>{label}</span>
                <strong>{n == null ? "—" : n.toFixed(1) + unit}</strong>
              </div>
            ))}
            <small>
              Shoulder gap is a percentage of frame height. Neck angle is for
              reference only.
            </small>
          </section>
          <section className="panel mint">
            <ScanLine />
            <h2>Personal calibration</h2>
            <p>
              {t.baseline
                ? "Baseline set at " +
                  t.baseline.back.toFixed(1) +
                  "°. Recalibrate if you move your camera."
                : "Choose Calibrate below the camera preview, then sit comfortably upright for four seconds. Until then, standard thresholds apply."}
            </p>
          </section>
        </div>
      </div>
    </>
  );
}
