import { useEffect, useRef, useState } from "react";
import type { Pose, Results } from "@mediapipe/pose";
import { measure, type Reading } from "../utils/postureClassifier";

declare global {
  interface Window {
    Pose?: typeof Pose;
  }
}
let pending: Promise<void> | undefined;
function load() {
  if (window.Pose) return Promise.resolve();
  if (!pending)
    pending = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "/pose/pose.js";
      script.onload = () =>
        window.Pose ? resolve() : reject(Error("Pose library unavailable"));
      script.onerror = () => reject(Error("Pose library unavailable"));
      document.head.appendChild(script);
    }).catch((error) => {
      pending = undefined;
      throw error;
    });
  return pending;
}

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
    function stop() {
      stopped = true;
      cancelAnimationFrame(raf);
      clearTimeout(timeout);
      stream?.getTracks().forEach((t) => t.stop());
      if (el) el.srcObject = null;
      model?.close().catch(() => {});
      model = undefined;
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
    function results(result: Results) {
      if (stopped) return;
      const c = canvas.current,
        ctx = c?.getContext("2d");
      if (!ctx) return;
      if (c.width !== el.videoWidth || c.height !== el.videoHeight) {
        c.width = el.videoWidth;
        c.height = el.videoHeight;
      }
      ctx.clearRect(0, 0, c.width, c.height);
      const p = result.poseLandmarks;
      const r = measure(p, c.width, c.height);
      if (r) {
        ctx.strokeStyle = "#54f6c6";
        ctx.lineWidth = c.width / 320;
        ctx.lineJoin = "round";
        for (const indices of [
          [7, 11, 23, 24, 12, 8],
          [11, 12],
        ]) {
          ctx.beginPath();
          for (const i of indices)
            ctx.lineTo(p[i].x * c.width, p[i].y * c.height);
          ctx.stroke();
        }
        for (const i of [7, 8, 11, 12, 23, 24]) {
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
      setReady(true);
      watchdog();
      callbacks.current.frame(r);
    }
    async function step() {
      if (stopped) return;
      try {
        if (el.readyState >= 2) await model.send({ image: el });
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
        await Promise.all([el.play(), load()]);
        if (stopped) return;
        model = new window.Pose({ locateFile: (file) => "/pose/" + file });
        model.setOptions({
          modelComplexity: 1,
          smoothLandmarks: true,
          enableSegmentation: false,
          minTrackingConfidence: 0.6,
          minDetectionConfidence: 0.6,
        });
        model.onResults(results);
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
