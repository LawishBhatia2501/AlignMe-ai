import { useEffect, useRef, useState } from "react";
import type { FaceDetection } from "@mediapipe/face_detection";
import type { Pose, NormalizedLandmark } from "@mediapipe/pose";
import { measure, visible, type Reading } from "../utils/postureClassifier";

declare global {
  interface Window {
    Pose?: typeof Pose;
    FaceDetection?: typeof FaceDetection;
  }
}
const scripts = new Map<string, Promise<void>>();
function load(name: "Pose" | "FaceDetection") {
  if (window[name]) return Promise.resolve();
  if (!scripts.has(name)) {
    const promise = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src =
        name === "Pose" ? "/pose/pose.js" : "/pose/face_detection.js";
      script.onload = () =>
        window[name] ? resolve() : reject(Error("Model unavailable"));
      script.onerror = () => reject(Error("Model unavailable"));
      document.head.appendChild(script);
    }).catch((e) => {
      scripts.delete(name);
      throw e;
    });
    scripts.set(name, promise);
  }
  return scripts.get(name);
}
const connections = [
  [2, 5],
  [7, 11],
  [8, 12],
  [11, 12],
  [11, 23],
  [12, 24],
  [23, 24],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
];
const locateFile = (file: string) => "/pose/" + file;
export function useCamera(
  active: boolean,
  frame: (reading: Reading | null) => void,
  fail: (reason: string) => void,
) {
  const video = useRef<HTMLVideoElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const callbacks = useRef({ frame, fail });
  callbacks.current = { frame, fail };
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!active) {
      setReady(false);
      return;
    }
    const el = video.current;
    let stopped = false,
      stream: MediaStream,
      model: Pose,
      raf: number,
      timeout: number;
    let face: FaceDetection | undefined;
    let points: NormalizedLandmark[] | undefined;
    let eyes: NormalizedLandmark[] | undefined;
    let fallbackStarted = false;
    function stop() {
      stopped = true;
      cancelAnimationFrame(raf);
      clearTimeout(timeout);
      stream?.getTracks().forEach((t) => t.stop());
      if (el) el.srcObject = null;
      model?.close().catch(() => {});
      model = undefined;
      face?.close().catch(() => {});
      face = undefined;
    }
    function error(message: string) {
      if (stopped) return;
      stop();
      callbacks.current.fail(message);
    }
    function watchdog() {
      clearTimeout(timeout);
      timeout = window.setTimeout(
        () => error("Tracking timed out. Check your connection and retry."),
        30000,
      );
    }
    function draw(p: NormalizedLandmark[], reading: Reading | null) {
      const c = canvas.current,
        ctx = c?.getContext("2d");
      if (!ctx) return;
      if (c.width !== el.videoWidth || c.height !== el.videoHeight) {
        c.width = el.videoWidth;
        c.height = el.videoHeight;
      }
      ctx.clearRect(0, 0, c.width, c.height);
      if (!reading) return;
      ctx.strokeStyle = "#54f6c6";
      ctx.lineWidth = c.width / 320;
      const joints = new Set<number>();
      ctx.beginPath();
      for (const [a, b] of connections) {
        if (!visible(p[a]) || !visible(p[b])) continue;
        joints.add(a);
        joints.add(b);
        ctx.moveTo(p[a].x * c.width, p[a].y * c.height);
        ctx.lineTo(p[b].x * c.width, p[b].y * c.height);
      }
      ctx.stroke();
      for (const i of joints) {
        ctx.beginPath();
        ctx.arc(
          p[i].x * c.width,
          p[i].y * c.height,
          c.width / 130,
          0,
          Math.PI * 2,
        );
        ctx.fillStyle = "#fff";
        ctx.fill();
        ctx.stroke();
      }
    }
    async function startFace() {
      fallbackStarted = true;
      await load("FaceDetection");
      if (stopped) return;
      face = new window.FaceDetection({ locateFile });
      face.setOptions({ model: "short", minDetectionConfidence: 0.75 });
      face.onResults(({ detections }) => {
        if (detections?.length !== 1) return;
        const pair = detections[0].landmarks;
        if (!pair?.[0] || !pair[1]) return;
        // The face model reports the two eyes first. Only these points are
        // used, never joined to an unrelated pose.
        eyes = [];
        eyes[2] = { ...pair[0], visibility: 1 };
        eyes[5] = { ...pair[1], visibility: 1 };
      });
    }
    async function step() {
      if (stopped) return;
      try {
        if (el.readyState >= 2) {
          points = undefined;
          await model.send({ image: el });
          if (stopped) return;
          let r = measure(points, el.videoWidth, el.videoHeight);
          if (!r && !fallbackStarted)
            void startFace().catch(() => {
              face = undefined;
            });
          if (!r && face) {
            eyes = undefined;
            try {
              await face.send({ image: el });
              if (stopped) return;
              points = eyes;
              r = measure(points, el.videoWidth, el.videoHeight);
            } catch {
              face?.close().catch(() => {});
              face = undefined;
            }
          }
          if (stopped) return;
          draw(points, r);
          setReady(true);
          watchdog();
          callbacks.current.frame(r);
        }
        if (!stopped) raf = requestAnimationFrame(step);
      } catch {
        error("Tracking stopped. Check camera access and retry.");
      }
    }
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            facingMode: "user",
          },
          audio: false,
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.getVideoTracks()[0].onended = () =>
          error("Camera disconnected. Reconnect and retry.");
        el.srcObject = stream;
        watchdog();
        await Promise.all([el.play(), load("Pose")]);
        if (stopped) return;
        model = new window.Pose({ locateFile });
        model.setOptions({
          modelComplexity: 1,
          smoothLandmarks: true,
          enableSegmentation: false,
          minTrackingConfidence: 0.6,
          minDetectionConfidence: 0.6,
        });
        model.onResults((result) => {
          points = result.poseLandmarks;
        });
        step();
      } catch (e) {
        error(
          e instanceof Error && e.name === "NotAllowedError"
            ? "Camera access is blocked. Allow access in your browser and retry."
            : stream
              ? "Could not load the pose model. Retry with a stable connection."
              : "Camera unavailable. Connect a camera and close other apps using it.",
        );
      }
    }
    start();
    return stop;
  }, [active]);
  return { video, canvas, ready };
}
