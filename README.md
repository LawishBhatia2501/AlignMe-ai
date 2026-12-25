# AlignMe AI

[Open AlignMe](https://alignme-ai.vercel.app/) · [How it works](#how-it-works) · [Run locally](#run-locally)

## About the project

AlignMe uses your webcam to estimate sitting posture in the browser. Watch how your readings change as you move, get an audio reminder when the app flags your posture, and export recent measurements as a CSV.

[![AlignMe home page with the Start Monitoring button](docs/overview.png)](https://alignme-ai.vercel.app/)

## Try a session

1. Open the [homepage](https://alignme-ai.vercel.app/), select **Start Monitoring** and allow camera access. Use a well-lit space with your ears, shoulders and hips in view.
2. Watch the live overlay and angle chart. The percentages show the share of analyzed frames in each category.
3. Select **Save Session** to keep a summary in this browser or **Export Data** to download the latest 100 readings. Select **Home** to leave the monitor.

The browser keeps up to ten summaries in local storage. Clearing site data removes them. The app currently has no history screen, so use the CSV option for a copy you can inspect.

## How it works

[MediaPipe Pose](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) estimates body landmarks. The [monitor](src/components/PostureDetector.tsx) uses the midpoints of the ears, shoulders and hips to estimate a back angle. It also measures the vertical gap between the shoulders as a percentage of frame height.

The [TypeScript classifier](src/utils/postureClassifier.ts) checks these rules in order.

| Result | Back angle | Shoulder height difference |
| --- | --- | --- |
| Good | At least 155° | Under 4% |
| Okay | At least 135° | Under 7% |
| Bad | Any remaining combination | |

The neck angle is displayed for reference. Camera position, framing and obscured landmarks can change the result. Treat the labels as posture reminders. They have no clinical validation.

**Stack** · TypeScript, React, Vite, Tailwind CSS, MediaPipe Pose and Recharts.

Camera frames are processed in the browser. The app loads MediaPipe assets from jsDelivr and requires an internet connection. It runs without an account, API server or database. The **Hardware** page describes an MPU6050 setup for future work.

## Run locally

With Node.js and npm installed, run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Vite. Camera access requires localhost or HTTPS. Use `npm run build` to create the production bundle in `dist/` and `npm run preview` to serve it locally.

## Next steps

- Configure the host to serve the app when someone opens or refreshes `/monitor` or `/hardware` directly.
- Apply the user's alert settings during monitoring and enforce a cooldown between reminders.
- Pause scoring when landmarks are unreliable and calibrate the thresholds for each user.
- Show saved sessions and reset the timer and frame counts together.

Built by [Lawish Bhatia](https://github.com/LawishBhatia2501).
