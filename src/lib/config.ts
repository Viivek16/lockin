import { invoke } from "@tauri-apps/api/core";

// Mirrors the Rust Config (serde field names are snake/lower-case).
export type WallType = "password" | "riddle" | "trivia" | "math" | "minigame";

export interface BlockedRange {
  days: string[]; // "Mon".."Sun"
  start: string; // "HH:MM"
  end: string; // "HH:MM"
}
export interface AppLock {
  id: string;
  name: string;
  exe: string;
  reason: string;
  blocked: BlockedRange[];
}
export interface Unlock {
  wall: WallType;
  password_hash: string | null;
  math_difficulty: "easy" | "medium" | "hard" | null;
}
export interface Config {
  version: number;
  onboarded: boolean;
  unlock: Unlock;
  apps: AppLock[];
  started?: number | null; // epoch ms tracking began — anchors the streak
}
export interface ProcessInfo {
  name: string;
  exe: string;
}
export interface UnlockEvent {
  app_id: string;
  ts: number; // epoch ms
}

export const inTauri = (): boolean =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export async function getConfig(): Promise<Config> {
  return invoke<Config>("get_config");
}
export async function saveConfig(cfg: Config): Promise<void> {
  await invoke("save_config", { cfg });
}
export async function grantUnlock(appId: string): Promise<void> {
  await invoke("grant_unlock", { appId });
}
export async function lockNow(appId: string): Promise<void> {
  await invoke("lock_now", { appId });
}
export async function getHistory(): Promise<UnlockEvent[]> {
  if (!inTauri()) return [];
  return invoke<UnlockEvent[]>("get_history");
}
export async function claimReward(minutes: number): Promise<void> {
  await invoke("claim_reward", { minutes });
}
export async function pendingLock(): Promise<string | null> {
  if (!inTauri()) return null;
  return invoke<string | null>("pending_lock");
}
export async function dismissOverlay(): Promise<void> {
  if (!inTauri()) return;
  await invoke("dismiss_overlay");
}

/** Installed + running apps for the picker; a mock when not inside Tauri (browser preview). */
export async function listApps(): Promise<ProcessInfo[]> {
  if (!inTauri()) {
    return [
      ["Valorant", "VALORANT-Win64-Shipping.exe"],
      ["Google Chrome", "chrome.exe"],
      ["Discord", "Discord.exe"],
      ["Steam", "steam.exe"],
      ["Telegram", "Telegram.exe"],
      ["League of Legends", "LeagueClient.exe"],
      ["Spotify", "Spotify.exe"],
      ["Teams", "Teams.exe"],
    ].map(([name, exe]) => ({ name, exe }));
  }
  return invoke<ProcessInfo[]>("list_apps");
}

/**
 * Whether an entered password (already hashed) unlocks. Fails OPEN when no
 * password is set, so switching to the password wall without one can never
 * trap the user — LockIn is a speed bump, not a vault.
 */
export function passwordMatches(inputHash: string, storedHash: string | null): boolean {
  if (!storedHash) return true;
  return inputHash === storedHash;
}

/** SHA-256 hex of a password, for storage + unlock comparison (both client-side). */
export async function hashPassword(pw: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pw));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export function slug(name: string): string {
  return name.toLowerCase().replace(/\.exe$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** Client-side mirror of the Rust is_blocked, for dashboard status. */
export function isBlockedNow(app: AppLock, now = new Date()): boolean {
  const day = DAYS[(now.getDay() + 6) % 7]; // getDay: 0=Sun
  const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  return app.blocked.some(
    (r) => r.days.includes(day) && r.start <= hhmm && hhmm < r.end,
  );
}
