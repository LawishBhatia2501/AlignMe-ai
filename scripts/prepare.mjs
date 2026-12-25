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
