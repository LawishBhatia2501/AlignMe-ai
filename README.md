# AlignMe AI

[Open AlignMe](https://alignme-ai.vercel.app/) · [Monitor](https://alignme-ai.vercel.app/monitor) · [Progress](https://alignme-ai.vercel.app/dashboard) · [MPU6050 simulation](https://alignme-ai.vercel.app/hardware)

[![AlignMe overview with the posture preview](docs/overview.png)](https://alignme-ai.vercel.app/)

## About the project

AlignMe uses MediaPipe Pose and Face Detection in your browser to give feedback on the parts of your body the webcam can see. Set a comfortable baseline, choose when reminders appear and review how your sessions change over time. You can use the monitor without an account or additional hardware.

## Try a session

1. Choose **Start monitoring** and **Enable camera**. Sit naturally in good light with a level camera. The monitor adapts to close-ups, laptop views and wider shots. Your hips can stay behind the desk.
2. Select **Calibrate** and sit comfortably upright for four seconds. You can recalibrate after moving your camera. Calibration personalizes only the checks that stay visible. Other checks use standard thresholds.
3. Open **Settings** to change sensitivity, sound, the duration of a sustained deviation, the reminder interval and movement breaks. Keep the tab visible while working. Pausing or hiding the tab releases the camera.
4. After at least one tracked second, choose **End session**. Review the range and reading count for each visible area. Download **Readings CSV** to keep the details or select **Save session** to keep the summary.
5. Open **Progress** to compare today, the past seven days and the past 30 days. Expand a session for details, delete individual summaries or export the history.

**Live measurements** shows the current value, target and rating for each scored check. For example, if the webcam only sees your face, the monitor can report sideways head tilt. It leaves your back out of the score. Values marked *Reference only* never affect the rating.

Use **Measurement trend** to switch between metrics from the last 60 readings. Breaks in the line show pauses or missing observations. The chart and ranges stay in the browser until you start a new session or leave the monitor.

![Camera setup and monitoring controls](docs/monitor.png)

## How the monitor works

The [camera hook](src/hooks/useCamera.ts) runs locally and draws connections only between visible landmarks. The [measurement rules](src/utils/postureClassifier.ts) use pixel coordinates to account for different frame shapes. The label on the preview identifies the current view, and unavailable values stay blank in the readings CSV.

| Visible area | What AlignMe can measure |
| --- | --- |
| Face | Sideways head tilt from the line between the eyes or ears. If pose tracking loses the body, a local face detector can measure the eyes of a single face. |
| Shoulders | Vertical gap between shoulders as a percentage of frame height. |
| Head and shoulders | Horizontal distance from head center to shoulder center as a percentage of shoulder width. |
| Shoulders and hips | Torso lean from vertical. Visible ears add the back angle through the ear, shoulder and hip midpoints. |
| Side view | Angle through a visible ear, shoulder and hip on the same side. |
| Elbows and knees | Joint angles for reference when the three landmarks around a joint are in view. Neck and limb angles never affect the score. |

### Default scoring thresholds

| Check | Good | Okay |
| --- | --- | --- |
| Back or side alignment | At least 155° | At least 135° |
| Shoulder gap | Below 4% | Below 7% |
| Head tilt | Below 7° | Below 14° |
| Head offset | Below 12% | Below 22% |
| Torso lean | Below 8° | Below 15° |

Each available check uses the first matching threshold. The most pronounced deviation sets the label for that reading. A reminder requires the same check to stay outside both thresholds for the selected delay. These are adjustable visual cues based on a two-dimensional image. A face-only view cannot measure your back or how far forward you lean.

The score is **100 × (good time + ½ × okay time) / tracked time**. Each reading contributes elapsed time. A missing landmark removes only the checks that depend on it. Without a reliable scored check, the timer and reminders pause. Saved summaries show how long the score relied on a partial view without a full back measurement. Untracked time, calibration and pauses earn no score and stay out of the denominator. Older local summaries are marked as estimates because the previous version counted frames.

Camera placement, occlusion and individual movement affect the readings. This is a personal reminder tool with no clinical validation. The [Wokwi project](https://wokwi.com/projects/444511972417725441) demonstrates an MPU6050 separately. Its readings do not affect webcam scores.

## Storage and privacy

- **Guest mode** keeps summaries in browser storage. Clearing site data removes them.
- **Accounts** sync saved summaries through [FastAPI](api/index.py) and PostgreSQL. Each summary contains a session ID, start time, tracked, partial-view and untracked durations and a reminder count. Camera frames and detailed readings stay in the browser.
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

[GitHub Actions](.github/workflows/verify.yml) runs the checks with PostgreSQL and Chromium. The browser tests use a synthetic camera and deterministic landmarks to exercise partial views, calibration, trends, session ranges, mute, reset, CSV export, history and cross-browser account sync.
