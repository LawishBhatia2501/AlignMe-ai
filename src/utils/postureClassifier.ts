import type { NormalizedLandmark } from "@mediapipe/pose";

export type Status = "good" | "okay" | "bad";
export const metrics = {
  back: ["Back alignment", "°", 180],
  profile: ["Side alignment", "°", 180],
  shoulder: ["Shoulder height gap", "%", 15],
  tilt: ["Head tilt", "°", 45],
  offset: ["Head offset", "%", 60],
  torso: ["Torso lean", "°", 45],
  neck: ["Neck reference", "°", 180],
  leftElbow: ["Left elbow bend", "°", 180],
  rightElbow: ["Right elbow bend", "°", 180],
  leftKnee: ["Left knee bend", "°", 180],
  rightKnee: ["Right knee bend", "°", 180],
} as const;
export type Metric = keyof typeof metrics;
export const metricKeys = Object.keys(metrics) as Metric[];
export type Reading = Partial<Record<Metric, number>>;
const checks = [
  "back",
  "profile",
  "shoulder",
  "tilt",
  "offset",
  "torso",
] as const;
type Check = (typeof checks)[number];
export function scope(r: Reading) {
  if (r.back != null) return "Head, shoulders & torso";
  if (r.profile != null) return "Side view";
  if (r.torso != null) return "Torso & shoulders";
  if (r.shoulder != null)
    return r.offset != null || r.tilt != null
      ? "Head & shoulders"
      : "Shoulders only";
  if (r.tilt != null) return "Head only";
  return "Joint angles";
}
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
  partial?: number;
  legacy?: boolean;
};
export type Sample = Reading & {
  time: number;
  status: Status | null;
  interrupted: boolean;
};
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
    partial: 0,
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
export function visible(p: NormalizedLandmark | undefined) {
  return (
    p &&
    Number.isFinite(p.visibility) &&
    p.visibility >= 0.65 &&
    p.x >= 0 &&
    p.x <= 1 &&
    p.y >= 0 &&
    p.y <= 1
  );
}
export function measure(
  points: NormalizedLandmark[] | undefined,
  width: number,
  height: number,
): Reading | null {
  if (!points || width <= 0 || height <= 0) return null;
  const xy = (i: number): Point => [points[i].x * width, points[i].y * height];
  const has = (...indices: number[]) =>
    indices.every((i) => visible(points[i]));
  const mid = (a: number, b: number): Point => [
    (xy(a)[0] + xy(b)[0]) / 2,
    (xy(a)[1] + xy(b)[1]) / 2,
  ];
  const pair = (a: number, b: number, minWidth: number) =>
    has(a, b) && Math.abs(points[a].x - points[b].x) >= minWidth;
  const r: Reading = {};
  const eyes = pair(2, 5, 0.018);
  const ears = pair(7, 8, 0.025);
  // Prefer the line between eyes. A tilted head can still be measured without the torso.
  if (eyes || ears) {
    const [a, b] = eyes ? [2, 5] : [7, 8];
    r.tilt =
      (Math.atan2(
        Math.abs(xy(a)[1] - xy(b)[1]),
        Math.abs(xy(a)[0] - xy(b)[0]),
      ) *
        180) /
      Math.PI;
  }
  const shoulders = pair(11, 12, 0.06);
  if (shoulders) {
    const center = mid(11, 12);
    r.shoulder = 100 * Math.abs(points[11].y - points[12].y);
    const head = eyes ? mid(2, 5) : ears ? mid(7, 8) : has(0) ? xy(0) : null;
    if (head && center[1] - head[1] > height * 0.035) {
      r.offset =
        (100 * Math.abs(head[0] - center[0])) / Math.abs(xy(11)[0] - xy(12)[0]);
    }
    // Keep the original midpoint measurement when both ears are visible.
    const ear = has(7, 8) ? mid(7, 8) : null;
    const above = ear && center[1] - ear[1] > height * 0.035;
    if (above) r.neck = angle(xy(11), ear, xy(12));
    if (has(23, 24)) {
      const hip = mid(23, 24);
      if (hip[1] - center[1] > height * 0.09) {
        r.torso =
          (Math.atan2(Math.abs(hip[0] - center[0]), hip[1] - center[1]) * 180) /
          Math.PI;
        if (above) r.back = angle(ear, center, hip);
      }
    }
  }
  // In profile, use one continuous visible side and never infer a missing joint.
  for (const side of [0, 1]) {
    const ear = 7 + side,
      shoulder = 11 + side,
      hip = 23 + side;
    if (
      !shoulders &&
      r.profile == null &&
      has(ear, shoulder, hip) &&
      points[shoulder].y - points[ear].y > 0.035 &&
      points[hip].y - points[shoulder].y > 0.09
    )
      r.profile = angle(xy(ear), xy(shoulder), xy(hip));
    for (const start of [shoulder, hip]) {
      if (!has(start, start + 2, start + 4)) continue;
      const joint = angle(xy(start), xy(start + 2), xy(start + 4));
      if (start === hip) r[side ? "rightKnee" : "leftKnee"] = joint;
      else r[side ? "rightElbow" : "leftElbow"] = joint;
    }
  }
  for (const key of metricKeys) if (!Number.isFinite(r[key])) delete r[key];
  return Object.keys(r).length ? r : null;
}

const feedback: Record<Check, string> = {
  back: "Bring your head back over your shoulders and sit comfortably tall.",
  profile:
    "Your ear, shoulder and hip are out of line in side view. Try sitting comfortably tall.",
  shoulder:
    "One shoulder appears higher. Relax both shoulders and check that your camera is level.",
  tilt: "Your head appears tilted. Gently level your head if comfortable.",
  offset:
    "Your head looks off-center. Bring it back over the middle of your shoulders.",
  torso:
    "Your torso appears to lean sideways. Try centering your shoulders over your hips.",
};
const limits: Record<Check, [number, number]> = {
  back: [155, 20],
  profile: [155, 20],
  shoulder: [4, 3],
  tilt: [7, 7],
  offset: [12, 10],
  torso: [8, 7],
};

export function checkMetric(
  key: Metric,
  value: number,
  sensitivity: number,
  baseline: Reading | null,
) {
  const check = checks.find((k) => k === key);
  if (!check) return null;
  const adjustment = sensitivity - 2;
  const [target, margin] = limits[check];
  const ref = baseline?.[key];
  const alignment = key === "back" || key === "profile";
  const threshold = alignment
    ? Math.max(target, (ref ?? 0) - 10) - 5 * adjustment
    : target + Math.min(target * 0.375, ref ?? 0) + (adjustment * target) / 4;
  const delta = alignment ? threshold - value : value - threshold;
  const status: Status = alignment
    ? delta <= 0
      ? "good"
      : delta <= margin
        ? "okay"
        : "bad"
    : delta < 0
      ? "good"
      : delta < margin
        ? "okay"
        : "bad";

  return { status, threshold, alignment };
}

export function classify(
  r: Reading,
  sensitivity: number,
  baseline: Reading | null,
) {
  let status: Status | null = null;
  let issue: Check | null = null;
  for (const key of checks) {
    if (r[key] == null) continue;

    const { status: next } = checkMetric(key, r[key], sensitivity, baseline);
    if (status === null || status === "good" || next === "bad") {
      status = next;
      issue = next === "good" ? null : key;
    }
    if (status === "bad") break;
  }
  const joint = metricKeys.find(
    (k) => (k.includes("Elbow") || k.includes("Knee")) && r[k] != null,
  );
  let tip = "Waiting for a reliable measurement.";
  if (joint) {
    const name = metrics[joint][0].replace(" bend", "");
    const position =
      r[joint] >= 155
        ? "nearly straight"
        : r[joint] >= 110
          ? "partly bent"
          : r[joint] >= 70
            ? "bent at about a right angle"
            : "sharply bent";
    tip =
      name +
      " appears " +
      position +
      ". Joint angles alone do not count toward the posture score.";
  }
  if (issue) tip = feedback[issue];
  else if (status) {
    if (r.back != null)
      tip = "Your head, shoulders and torso are within your target range.";
    else if (r.profile != null)
      tip = "Your visible ear, shoulder and hip are aligned in side view.";
    else if (r.torso != null)
      tip = "Your torso looks upright and your shoulders appear level.";
    else if (r.offset != null)
      tip = "Your head appears centered above level shoulders.";
    else if (r.shoulder != null) tip = "Your shoulders appear level.";
    else tip = "Your head appears level. Only sideways tilt is being measured.";
  }
  return { status, tip, issue };
}
// One clock per session. A missing observation breaks both calibration and the alert streak.
export class Tracker {
  summary = fresh();
  samples: Sample[] = [];
  reading: Reading | null = null;
  status: Status | null = null;
  tip = "Looking for visible body landmarks.";
  private issue: Check | null = null;
  baseline: Reading | null = null;
  calibrating = false;
  progress = 0;
  breakDue = false;
  private calibration: Reading[] = [];
  private last: number | null = null;
  private lastSample = -1000;
  private interrupted = true;
  private lastReminder = -Infinity;
  private lastBreak = 0;
  private streak = 0;
  private held = 0;

  private sample(now: number, r: Reading) {
    if (now - this.lastSample >= 1000) {
      this.samples.push({
        ...r,
        time: Date.now(),
        status: this.status,
        interrupted: this.interrupted,
      });
      this.interrupted = false;
      this.lastSample = now;
    }
  }
  pause() {
    this.interrupted = true;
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
    const gap = dt > 1500;
    if (gap || !r) this.interrupted = true;
    const wasTracking = !!this.status && !gap;
    this.last = now;
    this.reading = r;
    const assessment = r ? classify(r, cfg.sensitivity, this.baseline) : null;
    // Do not score a processing delay, but still give feedback for the new frame.
    if (gap || !assessment?.status) {
      this.streak = 0;
      this.issue = null;
      this.clearCalibration();
      if (!this.calibrating) this.summary.missing += dt;
      this.status = null;
    }
    if (!assessment?.status) {
      this.tip =
        assessment?.tip ??
        "Waiting for a visible face or body. Scoring and reminders are paused.";
      if (r && !this.calibrating) this.sample(now, r);
      return false;
    }
    if (this.calibrating) {
      // Retain only checks visible throughout the calibration window.
      let stable = checks.filter(
        (k) =>
          r[k] != null &&
          (k === "back" || k === "profile"
            ? r[k] >= 150
            : r[k] <= { shoulder: 6, tilt: 12, offset: 19, torso: 13 }[k]),
      );
      if (!stable.length) {
        this.clearCalibration();
        this.tip = "Hold a comfortable, upright position to set a baseline.";
        return false;
      }
      const first = this.calibration[0];
      if (first) {
        const shared = stable.filter(
          (k) =>
            first[k] != null &&
            Math.abs(first[k] - r[k]) <= (k === "shoulder" ? 2 : 7),
        );
        if (!shared.length) this.clearCalibration();
        else {
          stable = shared;
          this.held += dt;
          for (const key of checks)
            if (!shared.includes(key)) delete first[key];
        }
      }
      this.calibration.push(Object.fromEntries(stable.map((k) => [k, r[k]])));
      this.progress = Math.min(100, Math.floor(this.held / 40));
      this.tip = "Hold still while we measure your visible posture.";
      if (this.held >= 4000 && this.calibration.length >= 8) {
        this.baseline = {};
        for (const k of stable)
          this.baseline[k] =
            this.calibration.reduce((sum, entry) => sum + entry[k], 0) /
            this.calibration.length;
        this.calibrating = false;
        this.tip = "Calibration complete.";
      }
      return false;
    }
    const { status, tip, issue } = assessment;
    const elapsed = wasTracking ? dt : 0;
    this.streak =
      status === "bad" && this.status === "bad" && issue === this.issue
        ? this.streak + elapsed
        : 0;
    this.status = status;
    this.issue = issue;
    this.tip = tip;
    this.summary[status] += elapsed;
    if (r.back == null) this.summary.partial += elapsed;
    this.sample(now, r);
    const total = duration(this.summary);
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
