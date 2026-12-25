import { mkdirSync, copyFileSync, readdirSync } from "node:fs";
const src = "node_modules/@mediapipe/pose";
mkdirSync("public/pose", { recursive: true });
for (const file of readdirSync(src)) {
  if (
    /\.(js|data|wasm|binarypb)$/.test(file) ||
    file === "pose_landmark_full.tflite"
  )
    copyFileSync(src + "/" + file, "public/pose/" + file);
}

const face = "node_modules/@mediapipe/face_detection";
for (const file of readdirSync(face)) {
  if (/\.(js|data|wasm|binarypb|tflite)$/.test(file) && !file.includes("_full"))
    copyFileSync(face + "/" + file, "public/pose/" + file);
}
