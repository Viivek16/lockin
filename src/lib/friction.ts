import type { AppLock, UnlockEvent } from "./config";

export type { UnlockEvent };

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const weekdayName = (d: Date) => DAYS[(d.getDay() + 6) % 7];
const dayKey = (t: number | Date) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};
const clockMin = (t: number) => {
  const d = new Date(t);
  return d.getHours() * 60 + d.getMinutes();
};

/** How many times this app has been unlocked already today (= escalation level). */
export function unlocksToday(events: UnlockEvent[], appId: string, now = new Date()): number {
  const key = dayKey(now);
  return events.filter((e) => e.app_id === appId && dayKey(e.ts) === key).length;
}

/** Most recent unlock of this app on an earlier day near the same clock time — for reflection. */
export function lastSimilarUnlock(
  events: UnlockEvent[],
  appId: string,
  now = new Date(),
  windowMin = 90,
): UnlockEvent | null {
  const today = dayKey(now);
  const mins = now.getHours() * 60 + now.getMinutes();
  const hits = events
    .filter(
      (e) =>
        e.app_id === appId &&
        dayKey(e.ts) !== today &&
        Math.abs(clockMin(e.ts) - mins) <= windowMin,
    )
    .sort((a, b) => b.ts - a.ts);
  return hits[0] ?? null;
}

const isActiveDay = (apps: AppLock[], d: Date) =>
  apps.some((a) => a.blocked.some((r) => r.days.includes(weekdayName(d))));

/**
 * Consecutive active (scheduled) days, ending today, with no unlocks — the focus streak.
 * Unscheduled days are skipped (they neither count nor break). Capped at tracking start.
 */
export function focusStreak(
  events: UnlockEvent[],
  apps: AppLock[],
  now = new Date(),
  startTs: number,
): number {
  const broken = new Set(events.map((e) => dayKey(e.ts)));
  const start = new Date(startTs);
  start.setHours(0, 0, 0, 0);
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  let streak = 0;
  while (d.getTime() >= start.getTime()) {
    if (isActiveDay(apps, d)) {
      if (broken.has(dayKey(d))) break;
      streak++;
    }
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

/** Streak reward: a well-earned early release. */
export function streakReward(streak: number): { minutes: number } | null {
  if (streak >= 14) return { minutes: 60 };
  if (streak >= 7) return { minutes: 30 };
  return null;
}
