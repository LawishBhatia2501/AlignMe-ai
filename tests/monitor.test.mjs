import test from "node:test";
import assert from "node:assert/strict";
import {
  measure,
  Tracker,
  defaults,
  score,
  duration,
  classify,
} from "../src/utils/postureClassifier.ts";
const upright = { back: 175, shoulder: 1, neck: 60 };
const low = { ...upright, back: 120 };
test("measurement uses pixel geometry and rejects invisible or unframed landmarks", () => {
  const pose = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    visibility: 0.99,
  }));
  pose[11].x = 0.35;
  pose[12].x = 0.65;
  for (const i of [7, 8]) {
    pose[i].x = 0.4;
    pose[i].y = 0.3;
  }
  for (const i of [23, 24]) pose[i].y = 0.85;
  assert.equal(measure(pose, 1000, 500).back, 135);
  pose[23].visibility = 0;
  assert.equal(measure(pose, 1000, 500), null);
  pose[23].visibility = 1;
  pose[7].x = -0.5;
  assert.equal(measure(pose, 1000, 500), null);
  assert.equal(measure([], 100, 100), null);
});
test("calibration requires stable measurements and changes the personal threshold", () => {
  const t = new Tracker();
  t.calibrate();
  for (let i = 0; i < 4000; i += 250) t.frame(i, upright, defaults);
  assert.equal(t.baseline, null);
  t.frame(4000, null, defaults);
  assert.equal(t.progress, 0);
  for (let i = 4250; i <= 8250; i += 250) t.frame(i, upright, defaults);
  assert.equal(t.baseline.back, 175);
  assert.equal(duration(t.summary), 0);
  const borderline = { ...upright, back: 160 };
  assert.equal(classify(borderline, 2, t.baseline).status, "okay");
  assert.equal(classify(borderline, 3, t.baseline).status, "good");
});
test("uncertain frames interrupt a streak, cooldown survives new frames, pausing excludes idle time", () => {
  const t = new Tracker();
  const alerts = [];
  for (let i = 0; i <= 40000; i += 100) {
    if (t.frame(i, i === 4000 ? null : low, defaults)) alerts.push(i);
  }
  assert.deepEqual(alerts, [9100, 39100]);
  const before = duration(t.summary);
  t.pause();
  t.frame(500000, low, defaults);
  assert.equal(duration(t.summary), before);
  assert.equal(score(t.summary), 0);
  assert.equal(new Tracker().summary.reminders, 0);
});
test("score weights time rather than frame rate and breaks can be dismissed", () => {
  const t = new Tracker();
  const cfg = { ...defaults, breakMinutes: 1 };
  for (let i = 0; i <= 30000; i += 50) t.frame(i, upright, cfg);
  for (let i = 31000; i <= 60000; i += 1000)
    t.frame(i, { ...upright, back: 145 }, cfg);
  assert.equal(score(t.summary), 75);
  assert.equal(t.breakDue, true);
  t.dismissBreak();
  t.frame(61000, upright, cfg);
  assert.equal(t.breakDue, false);
  assert.equal(score(new Tracker().summary), null);
});
