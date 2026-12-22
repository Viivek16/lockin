import { describe, it, expect } from "vitest";
import { unlocksToday, lastSimilarUnlock, focusStreak, streakReward } from "./friction";
import type { AppLock } from "./config";

const DAY = 86_400_000;
// 2026-12-22 is a Tuesday; 12-21 Mon, 12-20 Sun, 12-19 Sat.
const now = new Date(2026, 11, 22, 14, 0); // Tue 14:00 local
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();

const allDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const app = (id: string, days: string[]): AppLock => ({
  id,
  name: id,
  exe: `${id}.exe`,
  reason: "",
  blocked: [{ days, start: "00:00", end: "15:00" }],
});

describe("unlocksToday", () => {
  it("counts only same-day events for that app", () => {
    const events = [
      { app_id: "tg", ts: at(22, 10) },
      { app_id: "tg", ts: at(22, 13) },
      { app_id: "tg", ts: at(21, 14) }, // yesterday
      { app_id: "val", ts: at(22, 11) }, // other app
    ];
    expect(unlocksToday(events, "tg", now)).toBe(2);
  });
});

describe("lastSimilarUnlock", () => {
  it("returns a prior-day unlock near the same clock time", () => {
    const events = [
      { app_id: "tg", ts: at(21, 14, 5) }, // yesterday 14:05 — within 90m
      { app_id: "tg", ts: at(19, 20, 0) }, // 3 days ago 20:00 — too far
      { app_id: "tg", ts: at(22, 14, 0) }, // today — excluded
    ];
    expect(lastSimilarUnlock(events, "tg", now)?.ts).toBe(at(21, 14, 5));
  });
  it("returns null when nothing lines up", () => {
    const events = [{ app_id: "tg", ts: at(20, 9, 0) }];
    expect(lastSimilarUnlock(events, "tg", now)).toBeNull();
  });
});

describe("focusStreak", () => {
  it("counts consecutive clean active days back to tracking start", () => {
    const apps = [app("tg", allDays)];
    const start = now.getTime() - 5 * DAY;
    expect(focusStreak([], apps, now, start)).toBe(6); // day0..day-5 inclusive
  });
  it("is zero when the app was opened today", () => {
    const apps = [app("tg", allDays)];
    expect(focusStreak([{ app_id: "tg", ts: at(22, 13) }], apps, now, now.getTime() - 5 * DAY)).toBe(0);
  });
  it("stops at the most recent broken day", () => {
    const apps = [app("tg", allDays)];
    const events = [{ app_id: "tg", ts: at(20, 13) }]; // broke 2 days ago
    expect(focusStreak(events, apps, now, now.getTime() - 5 * DAY)).toBe(2); // today + yesterday
  });
  it("skips inactive (unscheduled) weekdays without breaking the streak", () => {
    // weekday-only app, 'now' Tuesday, start the prior Thursday — weekend is skipped
    const apps = [app("tg", weekdays)];
    const start = new Date(2026, 11, 17, 9, 0).getTime(); // Thu 12-17
    // clean: Tue22, Mon21, (Sun20/Sat19 skipped), Fri18, Thu17 => 4
    expect(focusStreak([], apps, now, start)).toBe(4);
  });
});

describe("streakReward", () => {
  it("none below 7, 30min at 7, 60min at 14", () => {
    expect(streakReward(6)).toBeNull();
    expect(streakReward(7)).toEqual({ minutes: 30 });
    expect(streakReward(14)).toEqual({ minutes: 60 });
  });
});
