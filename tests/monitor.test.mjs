import test from "node:test";
import assert from "node:assert/strict";
import {
  measure,
  Tracker,
  defaults,
  score,
  duration,
  classify,
  checkMetric,
  scope,
} from "../src/utils/postureClassifier.ts";
const upright = { back: 175, shoulder: 1, neck: 60 };
const low = { ...upright, back: 120 };
test("measurements use pixel geometry and drop only checks with missing landmarks", () => {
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
  assert.equal(measure(pose, 1000, 500).back, undefined);
  assert.equal(measure(pose, 1000, 500).shoulder, 0);
  pose[23].visibility = 1;
  pose[7].x = -0.5;
  assert.equal(measure(pose, 1000, 500).back, undefined);
  assert.equal(measure(pose, 1000, 500).shoulder, 0);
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

function capture(entries) {
  const points = [];
  for (const [i, x, y] of entries) points[i] = { x, y, visibility: 0.9 };
  return measure(points, 800, 600);
}
test("close webcam views: head, shoulders and horizontal offset work independently", () => {
  const eyes = [
    [2, 0.44, 0.2],
    [5, 0.56, 0.2],
  ];
  const shoulders = [
    [11, 0.3, 0.5],
    [12, 0.7, 0.5],
  ];
  const upper = capture([...eyes, ...shoulders]);
  assert.equal(scope(upper), "Head & shoulders");
  assert.deepEqual(upper, { tilt: 0, offset: 0, shoulder: 0 });
  assert.equal(scope(capture(eyes)), "Head only");
  assert.equal(scope(capture(shoulders)), "Shoulders only");
  assert.equal(
    classify(
      capture([
        [2, 0.44, 0.2],
        [5, 0.56, 0.26],
      ]),
      2,
      null,
    ).issue,
    "tilt",
  );
  assert.equal(
    classify(capture([...shoulders, [0, 0.65, 0.2]]), 2, null).issue,
    "offset",
  );
  assert.equal(
    classify(
      capture([
        [11, 0.3, 0.5],
        [12, 0.7, 0.59],
      ]),
      2,
      null,
    ).issue,
    "shoulder",
  );
  assert.equal(capture([[2, 0.3, 0.5]]), null);
});
test("side and torso views use visible endpoints, isolated limbs are descriptive only", () => {
  const side = capture([
    [7, 0.4, 0.2],
    [11, 0.4, 0.5],
    [23, 0.4, 0.8],
  ]);
  assert.equal(side.profile, 180);
  assert.equal(scope(side), "Side view");
  const torso = capture([
    [11, 0.3, 0.4],
    [12, 0.7, 0.4],
    [23, 0.4, 0.9],
    [24, 0.6, 0.9],
  ]);
  assert.equal(torso.torso, 0);
  assert.equal(torso.back, undefined);
  const joints = capture([
    [11, 0.3, 0.25],
    [13, 0.3, 0.45],
    [15, 0.6, 0.45],
    [24, 0.4, 0.55],
    [26, 0.6, 0.55],
    [28, 0.6, 0.85],
  ]);
  assert.equal(joints.leftElbow, 90);
  assert.equal(joints.rightKnee, 90);
  assert.equal(classify(joints, 2, null).status, null);
  const t = new Tracker();
  for (let i = 0; i <= 6000; i += 500) t.frame(i, joints, defaults);
  assert.equal(t.summary.reminders, 0);
  assert.equal(duration(t.summary), 0);
  assert.equal(t.samples[0].leftElbow, 90);
});
test("head-only calibration, partial time and separate alert streaks", () => {
  const t = new Tracker();
  t.calibrate();
  for (let i = 0; i <= 4000; i += 250) t.frame(i, { tilt: 2 }, defaults);
  assert.deepEqual(t.baseline, { tilt: 2 });
  for (let i = 4250; i <= 8250; i += 250) t.frame(i, { tilt: 24 }, defaults);
  for (let i = 8500; i <= 10500; i += 250)
    t.frame(i, { shoulder: 9 }, defaults);
  assert.equal(t.summary.reminders, 0);
  assert.equal(t.summary.partial, duration(t.summary));
  assert.equal(t.reading.tilt, undefined);
  t.frame(10750, null, defaults);
  assert.equal(t.status, null);
  assert.equal(t.reading, null);
});

test("a slow frame reports current posture without scoring the processing gap", () => {
  const t = new Tracker();
  t.frame(0, { shoulder: 0 }, defaults);
  t.frame(500, { shoulder: 0 }, defaults);
  t.frame(3500, { tilt: 25 }, defaults);
  assert.equal(t.status, "bad");
  assert.match(t.tip, /tilted/);
  assert.equal(t.summary.missing, 3000);
  assert.equal(duration(t.summary), 500);
  assert.equal(t.summary.reminders, 0);
});

test("targets respect calibration, sensitivity and exact rating boundaries", () => {
  const baseline = { back: 178, tilt: 1 };
  for (const [key, value, sensitivity, threshold, status] of [
    ["back", 168, 2, 168, "good"],
    ["back", 148, 2, 168, "okay"],
    ["back", 147, 2, 168, "bad"],
    ["tilt", 8, 2, 8, "okay"],
    ["tilt", 15, 2, 8, "bad"],
    ["shoulder", 4, 3, 5, "good"],
    ["offset", 12, 1, 9, "okay"],
  ]) {
    const result = checkMetric(key, value, sensitivity, baseline);
    assert.equal(result.threshold, threshold);
    assert.equal(result.status, status);
    assert.equal(
      classify({ [key]: value }, sensitivity, baseline).status,
      status,
    );
  }
  assert.equal(checkMetric("neck", 40, 2, baseline), null);
  assert.equal(checkMetric("leftKnee", 90, 2, baseline), null);
});
test("the trend breaks after a pause, tracking loss or a stalled frame", () => {
  const t = new Tracker();
  t.frame(0, upright, defaults);
  t.frame(1000, upright, defaults);
  t.pause();
  t.frame(2000, upright, defaults);
  t.frame(2200, null, defaults);
  t.frame(3000, upright, defaults);
  t.frame(5000, upright, defaults);
  t.frame(6000, upright, defaults);
  assert.deepEqual(
    t.samples.map((s) => s.interrupted),
    [true, false, true, true, true, false],
  );
});
