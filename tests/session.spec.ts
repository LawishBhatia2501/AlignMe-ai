import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

// Keep the real browser camera lifecycle with a synthetic video device.
// Supply deterministic landmarks at the MediaPipe result boundary.
async function deterministicPose(page: Page) {
  await page.addInitScript(() => {
    document.documentElement?.removeAttribute("data-alerts");
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.tagName === "AUDIO") {
        document.documentElement.dataset.alerts = "played";
        return Promise.resolve();
      }
      return play.call(this);
    };
    Object.assign(window, {
      Pose: class {
        results: (result: unknown) => void;
        onResults(callback) {
          this.results = callback;
        }
        setOptions() {}
        async close() {}
        async send() {
          const mode = document.documentElement.dataset.pose;
          const points = Array.from({ length: 33 }, () => ({
            x: 0.5,
            y: 0.5,
            visibility: mode === "missing" ? 0 : 1,
          }));
          points[11].x = 0.35;
          points[12].x = 0.65;
          points[7].y = points[8].y = 0.27;
          points[23].y = points[24].y = 0.88;
          if (mode === "low") points[11].y = 0.38;
          this.results({ poseLandmarks: points });
        }
      },
    });
  });
}
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
test("mute persists, calibration ignores missing poses and reset releases the camera", async ({
  page,
}) => {
  await deterministicPose(page);
  await page.goto("/");
  await button(page, "Settings").click();
  await page.locator("#audio-alerts").click();
  await button(page, "Done").click();
  await page.getByRole("link", { name: "Start monitoring" }).click();
  await expect(button(page, "Sound off")).toBeVisible();
  await button(page, "Enable camera").click();
  await expect(page.locator(".camState")).toHaveText("Good posture");
  await button(page, "Calibrate").click();
  await expect(page.getByText(/Baseline set at/)).toBeVisible();
  await page.evaluate(() => (document.documentElement.dataset.pose = "low"));
  await expect(page.locator(".camState")).toHaveText("Adjust posture");
  await expect(page.getByText("1 posture reminder")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.dataset.alerts),
  ).toBeUndefined();
  await page.evaluate(
    () => (document.documentElement.dataset.pose = "missing"),
  );
  await expect(page.locator(".camState")).toHaveText("Adjust framing");
  await button(page, "Pause").click();
  await expect
    .poll(() => page.locator("video").evaluate((v) => v.srcObject === null))
    .toBe(true);
  page.once("dialog", (d) => d.accept());
  await button(page, "Reset").click();
  await expect(page.locator(".timer")).toHaveText("00:00:00");
  await expect(page.locator(".scoreRing")).toHaveText("—");
  await expect(button(page, "Save session")).toHaveCount(0);
});
test("guest history stays local, exports and deletes", async ({ page }) => {
  await deterministicPose(page);
  await page.goto("/monitor");
  await button(page, "Enable camera").click();
  await button(page, "End session").click();
  await button(page, "Save session").click();
  await page.getByRole("link", { name: "View progress" }).click();
  await page.reload();
  await expect(page.locator(".session")).toHaveCount(1);
  await button(page, "30 days").click();
  await expect(page.locator(".scoreRing")).toHaveText("100");
  const download = page.waitForEvent("download");
  await button(page, "Export CSV").click();
  expect((await download).suggestedFilename()).toBe("alignme-sessions.csv");
  page.once("dialog", (d) => d.accept());
  await button(page, "Delete session").click();
  await expect(page.locator(".session")).toHaveCount(0);
});
test("a private summary follows the same account into a second browser context", async ({
  page,
  browser,
  baseURL,
}) => {
  const username = "review_" + randomUUID().replaceAll("-", "").slice(0, 16);
  const password = randomUUID();
  const credentials = async (p: Page) => {
    await p.locator("[name=username]").fill(username);
    await p.locator("[name=password]").fill(password);
  };
  const other = await browser.newPage({ baseURL });
  await deterministicPose(page);
  try {
    await page.goto("/account");
    await button(page, "Create a free account").click();
    await credentials(page);
    await button(page, "Create account").click();
    await expect(page.getByText("Synced · " + username)).toBeVisible();
    await page.getByRole("link", { name: "Start monitoring" }).click();
    await button(page, "Enable camera").click();
    await button(page, "End session").click();
    await button(page, "Save session").click();
    await expect(
      page.getByText("Session saved", { exact: true }).first(),
    ).toBeVisible();
    await other.goto("/account");
    await credentials(other);
    await button(other, "Sign in").click();
    await expect(other.locator(".session")).toHaveCount(1);
    await other.goto("/account");
    await button(other, "Sign out").click();
    await expect(other.getByRole("link", { name: "Sign in" })).toBeVisible();
  } finally {
    const response = await page.request.delete("/api/account", {
      headers: { "X-AlignMe": "1", "X-Account": username },
      data: { username, password },
    });
    await other.close();
    expect(response.ok()).toBeTruthy();
  }
});
