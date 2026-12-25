import {
  defaults,
  duration,
  score,
  type Settings,
  type Summary,
} from "./postureClassifier";

function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}
export function preferences(): Settings {
  return { ...defaults, ...read("alignme_settings", {}) };
}
export function guestSessions(): Summary[] {
  const saved = read<Summary[]>("alignme_history", null);
  if (Array.isArray(saved)) return saved;
  const old = read<
    {
      id: string;
      date: string;
      duration: number;
      goodPercentage: number;
      badPercentage: number;
    }[]
  >("alignme_sessions", []);
  if (!Array.isArray(old)) return [];
  return old
    .filter((x) => x.duration > 0)
    .map((x) => {
      const total = x.duration * 1000,
        good = (total * x.goodPercentage) / 100,
        bad = (total * x.badPercentage) / 100;
      return {
        id: x.id,
        date: Date.parse(x.date) || Number(x.id),
        good,
        okay: Math.max(0, total - good - bad),
        bad,
        missing: 0,
        reminders: 0,
        legacy: true,
      };
    });
}
export function writeGuest(rows: Summary[]) {
  localStorage.setItem("alignme_history", JSON.stringify(rows.slice(0, 500)));
  localStorage.removeItem("alignme_sessions");
}
export async function api(
  path: string,
  method = "GET",
  body?: unknown,
  account?: string,
) {
  const res = await fetch("/api/" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      "X-AlignMe": "1",
      ...(account ? { "X-Account": account } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(18000),
  });
  const result = await res.json().catch(() => null);
  if (!res.ok || !result)
    throw Error(
      result?.detail || "Could not reach account storage. Please retry.",
    );
  return result;
}
export function csv(filename: string, rows: (string | number)[][]) {
  const url = URL.createObjectURL(
    new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function exportSummary(rows: Summary[]) {
  csv("alignme-sessions", [
    [
      "Date (UTC)",
      "Tracked seconds",
      "Score",
      "Good seconds",
      "Okay seconds",
      "Adjust seconds",
      "Seconds without full back measurement",
      "Untracked seconds",
      "Reminders",
      "Source",
    ],
    ...rows.map((s) => [
      new Date(s.date).toISOString(),
      duration(s) / 1000,
      score(s) ?? "",
      s.good / 1000,
      s.okay / 1000,
      s.bad / 1000,
      s.partial == null ? "" : s.partial / 1000,
      s.missing / 1000,
      s.reminders,
      s.legacy ? "Legacy estimate" : "Timed",
    ]),
  ]);
}
