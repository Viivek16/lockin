# LockIn — Design Doc

*2026-12-19*

## Intent & why

The user (and people like them) lose focus during work hours to addictive apps and
games — concretely, Valorant in the afternoon. They want **self-imposed friction**, not a
hard block: when they try to open a locked app during focus hours, the app closes and they
must pass an unlock challenge first. It stays a user-owned decision. The goal is to make a
weak-moment launch cost ~30 seconds of deliberate effort, so the impulse passes.

The twist: at unlock time, the app shows the user *their own stated reason* for locking it
back at them, before the challenge. The friction is part effort, part guilt.

## Goals

- Close configured apps when they run during their configured blocked schedule, then show a
  glassmorphism unlock overlay.
- Overlay shows the user's own "why", then an unlock challenge (password / riddle / puzzle).
- First-run onboarding wizard capturing, per the user's four asks: which apps to lock, why,
  which unlock method, and the schedule.
- Beautiful, animated, web-grade UI — glassmorphism, Framer Motion transitions, popups.
  Explicitly *not* generic-store-app / bloated-installer looking.
- Autostart at login, live in the system tray, run quietly. No nagging outside blocked hours.
- Lean native app: small Tauri installer.

## Non-goals

- **Not an unbreakable vault.** The user is admin on their own PC and can kill the app via
  Task Manager, uninstall it, or reboot. Accepted by design — this is a speed bump.
- Not multi-user, parental control, or remote enforcement. Self-imposed, single user.
- No accounts, no cloud, no network. Everything local.
- **Website/YouTube blocking is out of v1** (different mechanism entirely). Apps/processes
  only. Planned for **V2**: a Chrome extension that locks websites, linked to the installed
  app. After install, the app shows a popup / hyperlink redirecting the user to the Chrome
  Web Store to add the extension. Confirmed by the user.

## Anti-goals (failure even if it technically works)

- Looks like generic bloatware.
- So janky or annoying it gets uninstalled on day one.
- So easy the friction does nothing (e.g. one-click unlock).
- Pesters the user when it's *not* blocked hours.

## Constraints

- Windows 11, single user, local only.
- Stack: **Tauri v2**; frontend **React + Tailwind + Framer Motion**; Rust core.
- Speed-bump enforcement by design.

## Approaches considered

### Build stack
- **C# / WPF** — truly native, but fights a glassmorphism/animation-heavy UI. Rejected: UI cost.
- **Python + Tkinter** — fewest lines, but dated UI. Rejected: UI cost.
- **Electron** — same web UI, easiest, but ~150MB bundle that feels like "every other
  installer" — the exact thing the user wants to avoid. Rejected: bloat / generic feel.
- **Tauri (chosen)** — web UI (full glassmorphism/animation freedom) + lean native binary
  (~5–10MB installer, genuinely native feel). Cost: a small Rust backend (~150 lines, mostly
  official plugins). Satisfies both the beauty and the native-feel asks.

### Enforcement
- **Polling process watcher (chosen)** — poll running processes every ~2s; if a locked app is
  running inside its blocked window and isn't currently unlocked, terminate it and show the
  overlay. Simplest, and it *is* the speed bump. Trade-off: the app flashes open for ~1s
  before it's closed — acceptable (even reinforces the friction).
- **IFEO "debugger" registry trick** — intercept at launch, no flash. Rejected: needs admin,
  per-exe registry hacking, and looks like the behaviour AV flags.
- **AppLocker / WDAC policy** — enterprise-grade hard block. Rejected: overkill, admin, wrong
  model for a speed bump.

## The how, as decided

- Speed bump, not vault.
- Tauri v2 + React + Tailwind + Framer Motion.
- Polling watcher (~2s).
- Config as JSON at `%APPDATA%\LockIn\config.json`.
- User's "why" shown at unlock before the challenge.
- Autostart at login + system tray.
- Example schedule (the user's own): Valorant blocked before 15:00, Mon–Fri.

## Architecture (for the builder)

### Rust core (Tauri backend)
- **Watcher**: a background loop (~2s). Enumerate processes via the `sysinfo` crate, match by
  executable name against the locked list. For each match: if *now* falls inside that app's
  blocked window AND the app doesn't hold a current unlock grant → terminate the process and
  emit a `locked-app-triggered` event (with app id) to the frontend.
- **Commands** exposed to the frontend: `get_config`, `save_config`,
  `list_running_processes` (names + icons where available, for the onboarding picker),
  `grant_unlock(appId)`, `lock_now(appId)`.
- **Config**: read/write JSON at `%APPDATA%\LockIn\config.json`. Create defaults on first run.
- **Autostart**: `tauri-plugin-autostart` (register at login).
- **Tray**: system-tray icon + menu (open dashboard, status, quit).

### Unlock grant model
When the user passes the lock wall, the backend records a temporary grant so the watcher
stops killing that app. **Confirmed default:** the grant lasts for the rest of *today's*
blocked window for that app — the guilt screen + wall already did their job; re-challenging
every few seconds would be hostile. Grants are persisted so a restart doesn't wipe an active
grant.

### Frontend (React)
- **Onboarding wizard** (first run), 4 steps mirroring the user's asks:
  1. Pick apps — from a live running-process list, plus manual add by exe name.
  2. Reason per app ("why are you locking this?").
  3. Pick the **lock wall** (see below).
  4. Schedule per app — blocked days + time range.
- **Dashboard** (opened from tray): locked apps, their schedules + reasons, current status,
  edit/add/remove.
- **Unlock overlay**: fullscreen glassmorphism. Shows the app + the user's reason, then the
  lock wall, then success/fail animation. This is the showpiece screen.

### Lock walls (user picks one at onboarding)
The challenge must *pick the brain* — no "type this exact sentence" (voice-to-text removes the
friction). Each wall presents something the user must actively answer or solve:

- **Password** — set at onboarding, stored hashed. Simplest; least "brain" but a valid choice.
- **Riddle** — bundled riddle bank, random one each time so it can't be memorized; answer
  matched loosely (case/whitespace-insensitive).
- **Trivia / Q&A** — a question the user must answer correctly. Bundled bank of
  general-knowledge questions, random each time.
- **Math challenge** — a generated arithmetic/logic problem (difficulty configurable). For the
  "math nerd" who wants a real problem, not a chore.
- **Mini-game / puzzle** — a small interactive puzzle (e.g. sliding tiles, a memory/pattern
  game) that must be completed to pass.

The wall type is stored in config. Banks (riddles, trivia) ship with the app. Exact bank
contents and mini-game choice are refinable during build. A "surprise me / rotate walls"
option is possible later but out of v1 scope unless cheap.

### Config schema (sketch)
```jsonc
{
  "version": 1,
  "onboarded": true,
  "unlock": { "wall": "password|riddle|trivia|math|minigame", "passwordHash": "...", "mathDifficulty": "easy|medium|hard" },
  "apps": [
    {
      "id": "valorant",
      "name": "Valorant",
      "exe": "VALORANT-Win64-Shipping.exe",
      "reason": "Finish work before I play. Stop throwing ranked at 2pm.",
      "blocked": [{ "days": ["Mon","Tue","Wed","Thu","Fri"], "start": "00:00", "end": "15:00" }]
    }
  ]
}
```
Schedule semantics: `blocked` ranges are when the app *is* locked. "Before 3pm weekdays" =
`00:00`–`15:00`, Mon–Fri.

## Deployment / user-native

- `tauri build` → small NSIS/MSI installer.
- Autostart registered so the tray watcher runs on every login.
- Runs quietly in the tray; dashboard opens on demand.

## Left to the builder

- Pin exact Tauri v2 plugin and `sysinfo` versions in the plan.
- Final lock-wall UX polish, the riddle/trivia bank contents, and which mini-game to ship.
- App icon / branding.
- Process-icon extraction for the picker is nice-to-have, not required for v1.
