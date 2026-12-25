# AlignMe AI

[Open AlignMe](https://alignme-ai.vercel.app/) · [Monitor](https://alignme-ai.vercel.app/monitor) · [Progress](https://alignme-ai.vercel.app/dashboard) · [MPU6050 simulation](https://alignme-ai.vercel.app/hardware)

[![AlignMe overview with the posture preview](docs/overview.png)](https://alignme-ai.vercel.app/)

## About the project

AlignMe uses MediaPipe Pose in the browser to estimate sitting posture from a webcam. Set a comfortable baseline, choose when reminders appear and review how your sessions change over time. You can use the monitor without an account or additional hardware.

## Try a session

1. Choose **Start monitoring** and **Enable camera**. Face the camera with both ears, shoulders and hips visible. Use good lighting and a level camera.
2. Select **Calibrate** and sit comfortably upright for four seconds. You can recalibrate after moving your camera. Until calibration finishes, standard thresholds apply.
3. Open **Settings** to change sensitivity, sound, the duration of a sustained deviation, the reminder interval and movement breaks. Keep the tab visible while working. Pausing or hiding the tab releases the camera.
4. After at least one tracked second, choose **End session**. Download readings or a summary as CSV before leaving. Select **Save session** to keep the summary.
5. Open **Progress** to compare today, the past seven days and the past 30 days. Expand a session for details, delete individual summaries or export the history.

![Camera setup and monitoring controls](docs/monitor.png)

## How the monitor works

The [camera hook](src/hooks/useCamera.ts) processes video locally. [Measurement and classification](src/utils/postureClassifier.ts) use pixel coordinates to correct for the frame aspect ratio. The back angle connects the midpoints of the ears, shoulders and hips. The shoulder gap is the vertical difference between shoulders as a percentage of frame height. The neck angle is displayed for reference.

| Default setting | Back angle | Shoulder gap |
| --- | --- | --- |
| Good | At least 155° | Below 4% |
| Okay | At least 135° | Below 7% |
| Adjust | Remaining valid readings | |

The first matching rule wins. Calibration uses a stable four-second window and adjusts the good-angle threshold to ten degrees below the baseline, with a 155° floor. It allows up to 1.5 additional percentage points of shoulder gap. Strict and relaxed modes shift the angle thresholds by five degrees and the gap thresholds by one percentage point.

The score is **100 × (good time + ½ × okay time) / tracked time**. Each reading contributes elapsed time. Missing landmarks, low visibility and long frame gaps interrupt alert streaks. Untracked time, calibration and pauses earn no score and stay out of the denominator. Older local summaries are marked as estimates because the previous version counted frames.

Camera placement, occlusion and individual movement affect the readings. This is a personal reminder tool with no clinical validation. The [Wokwi project](https://wokwi.com/projects/444511972417725441) demonstrates an MPU6050 separately. Its readings do not affect webcam scores.

## Storage and privacy

- **Guest mode** keeps summaries in browser storage. Clearing site data removes them.
- **Accounts** sync saved summaries through [FastAPI](api/index.py) and PostgreSQL. Each summary contains a session ID, start time, tracked and untracked durations and reminder count. Camera frames and detailed readings stay in the browser.
- Each history retains up to 500 summaries. Settings stay on the device. Signing in keeps guest history separate. Sign out to return to it.
- Passwords use Argon2id. The API stores hashes of opaque session tokens and sets an HTTP-only cookie for up to 30 days. There is no email recovery. Keep your credentials in a password manager. You can delete the account and its summaries from the account page.

## Development

Use Node.js 24, Python 3.12 and PostgreSQL. Create a local database for AlignMe. Set `DATABASE_URL` in the API environment and run the following from the repository root.

```sh
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt uvicorn httpx==0.28.1
uvicorn api.index:app --port 5112
```

In a second terminal, start the React, TypeScript and Vite frontend. Vite proxies API calls to port 5112. The build and dev scripts copy the pinned MediaPipe assets from npm into the local public directory.

```sh
npm ci
npm run dev
```

Open http://localhost:5173. Browsers require localhost or HTTPS for webcam access. On Vercel, set the server-side `DATABASE_URL` using a PostgreSQL integration. The API initializes its tables on first use.

## Tests

Use a disposable local database for the API checks and start both servers for the browser tests.

```sh
npm run lint
npm run typecheck
npm test
python -m unittest discover -s tests
npx playwright install chromium
npm run e2e
npm run build
```

[GitHub Actions](.github/workflows/verify.yml) runs the checks with PostgreSQL and Chromium. The browser tests use a synthetic camera and deterministic landmarks to exercise calibration, mute, reset, CSV export, history and cross-browser account sync.
