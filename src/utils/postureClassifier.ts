import type { NormalizedLandmark } from "@mediapipe/pose";

export type Status = "good" | "okay" | "bad";
export type Reading = { back: number; shoulder: number; neck: number };
export type Settings = {
  audio: boolean;
  interval: number;
  sensitivity: number;
  breakMinutes: number;
  delay: number;
};
export const defaults: Settings = {
  audio: true,
  interval: 30,
  sensitivity: 2,
  breakMinutes: 30,
  delay: 5,
};
export type Summary = {
  id: string;
  date: number;
  good: number;
  okay: number;
  bad: number;
  missing: number;
  reminders: number;
  legacy?: boolean;
};
export type Sample = Reading & { time: number; status: Status };
export const duration = (s: Summary) => s.good + s.okay + s.bad;
export const score = (s: Summary) =>
  duration(s)
    ? Math.round((100 * (s.good + 0.5 * s.okay)) / duration(s))
    : null;
export function clock(ms: number) {
  const sec = Math.floor(ms / 1000);
  return [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
export function fresh(): Summary {
  return {
    id: crypto.randomUUID(),
    date: Date.now(),
    good: 0,
    okay: 0,
    bad: 0,
    missing: 0,
    reminders: 0,
  };
}

type Point = [number, number];
function angle(a: Point, b: Point, c: Point) {
  const x = a[0] - b[0],
    y = a[1] - b[1],
    u = c[0] - b[0],
    v = c[1] - b[1];
  if (Math.min(Math.hypot(x, y), Math.hypot(u, v)) < 1) return NaN;
  return (Math.atan2(Math.abs(x * v - y * u), x * u + y * v) * 180) / Math.PI;
}
export function measure(
  points: NormalizedLandmark[] | undefined,
  width: number,
  height: number,
): Reading | null {
  if (
    !points ||
    ![7, 8, 11, 12, 23, 24].every((i) => {
      const p = points[i];
      return (
        p &&
        (p.visibility ?? 0) >= 0.65 &&
        p.x >= 0 &&
        p.x <= 1 &&
        p.y >= 0 &&
        p.y <= 1
      );
    })
  )
    return null;
  const xy = (i: number): Point => [points[i].x * width, points[i].y * height];
  const mid = (i: number): Point => [
    (xy(i)[0] + xy(i + 1)[0]) / 2,
    (xy(i)[1] + xy(i + 1)[1]) / 2,
  ];
  const ear = mid(7),
    shoulder = mid(11),
    hip = mid(23);
  if (
    shoulder[1] - ear[1] < height * 0.035 ||
    hip[1] - shoulder[1] < height * 0.09 ||
    Math.abs(points[11].x - points[12].x) < 0.06
  )
    return null;
  const r = {
    back: angle(ear, shoulder, hip),
    neck: angle(xy(11), ear, xy(12)),
    shoulder: 100 * Math.abs(points[11].y - points[12].y),
  };
  return Object.values(r).every(Number.isFinite) ? r : null;
}
export function classify(
  r: Reading,
  sensitivity: number,
  baseline: Reading | null,
) {
  const adjustment = sensitivity - 2;
  const back = Math.max(155, (baseline?.back ?? 0) - 10) - adjustment * 5;
  const gap = 4 + Math.min(1.5, baseline?.shoulder ?? 0) + adjustment;
  const status: Status =
    r.back >= back && r.shoulder < gap
      ? "good"
      : r.back >= back - 20 && r.shoulder < gap + 3
        ? "okay"
        : "bad";
  return {
    status,
    tip:
      status === "good"
        ? "You’re within your target range."
        : r.shoulder >= gap
          ? "Relax your shoulders and check that your camera is level."
          : "Sit comfortably tall and bring your head back over your shoulders.",
  };
}

// One clock per session. A missing observation breaks both calibration and the alert streak.
export class Tracker {
  summary = fresh();
  samples: Sample[] = [];
  reading: Reading | null = null;
  status: Status | null = null;
  tip = "Frame your ears, shoulders and hips.";
  baseline: Reading | null = null;
  calibrating = false;
  progress = 0;
  breakDue = false;
  private calibration: Reading[] = [];
  private last: number | null = null;
  private lastSample = -1000;
  private lastReminder = -Infinity;
  private lastBreak = 0;
  private streak = 0;
  private held = 0;

  pause() {
    this.last = null;
    this.streak = 0;
    this.reading = null;
    this.status = null;
    this.clearCalibration();
  }
  private clearCalibration() {
    this.calibration = [];
    this.progress = 0;
    this.held = 0;
  }
  calibrate() {
    this.pause();
    this.calibrating = true;
    this.tip = "Hold a comfortable, upright position for four seconds.";
  }
  dismissBreak() {
    this.breakDue = false;
    this.lastBreak = duration(this.summary);
  }
  frame(now: number, r: Reading | null, cfg: Settings) {
    const dt = this.last === null ? 0 : Math.max(0, now - this.last);
    const wasTracking = !!this.status;
    this.last = now;
    this.reading = r;
    if (dt > 1500 || !r) {
      this.streak = 0;
      this.clearCalibration();
      if (!this.calibrating) this.summary.missing += dt;
      this.status = null;
      this.tip = "Move back until both ears, shoulders and hips are visible.";
      return false;
    }
    if (this.calibrating) {
      if (r.back < 150 || r.shoulder > 6) {
        this.clearCalibration();
        this.tip = "Sit upright with your shoulders level to set a baseline.";
        return false;
      }
      const first = this.calibration[0];
      if (
        first &&
        (Math.abs(first.back - r.back) > 7 ||
          Math.abs(first.shoulder - r.shoulder) > 2)
      )
        this.clearCalibration();
      if (this.calibration.length) this.held += dt;
      this.calibration.push(r);
      this.progress = Math.min(100, Math.floor(this.held / 40));
      this.tip = "Hold your position while we measure your baseline.";
      if (this.held >= 4000 && this.calibration.length >= 8) {
        const average = (key: keyof Reading) =>
          this.calibration.reduce((sum, item) => sum + item[key], 0) /
          this.calibration.length;
        this.baseline = {
          back: average("back"),
          shoulder: average("shoulder"),
          neck: average("neck"),
        };
        this.calibrating = false;
        this.tip = "Calibration complete.";
      }
      return false;
    }
    const { status, tip } = classify(r, cfg.sensitivity, this.baseline);
    const elapsed = wasTracking ? dt : 0;
    this.streak =
      status === "bad"
        ? this.status === "bad"
          ? this.streak + elapsed
          : 0
        : 0;
    this.status = status;
    this.tip = tip;
    this.summary[status] += elapsed;
    const total = duration(this.summary);
    if (now - this.lastSample >= 1000) {
      this.samples.push({ ...r, time: Date.now(), status });
      this.lastSample = now;
    }
    if (!cfg.breakMinutes) this.dismissBreak();
    else if (total - this.lastBreak >= cfg.breakMinutes * 60000)
      this.breakDue = true;
    if (
      this.streak >= cfg.delay * 1000 &&
      now - this.lastReminder >= cfg.interval * 1000
    ) {
      this.summary.reminders++;
      this.lastReminder = now;
      return true;
    }
    return false;
  }
}
