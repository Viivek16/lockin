import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Glass } from "../components/Glass";
import { IconFlame, IconGift } from "../components/icons";
import { fadeUp } from "../lib/motion";
import { focusStreak, streakReward } from "../lib/friction";
import {
  AppLock,
  Config,
  DAYS,
  ProcessInfo,
  Unlock,
  WallType,
  claimReward,
  getHistory,
  hashPassword,
  isBlockedNow,
  listRunningProcesses,
  lockNow,
  saveConfig,
  slug,
} from "../lib/config";

const WALLS: WallType[] = ["password", "riddle", "trivia", "math", "minigame"];

export function Dashboard({ config, onChange }: { config: Config; onChange: () => void }) {
  const [apps, setApps] = useState<AppLock[]>(config.apps);
  const [unlock, setUnlock] = useState<Unlock>(config.unlock);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [pwPrompt, setPwPrompt] = useState(false);
  const [pwInput, setPwInput] = useState("");
  const [, tick] = useState(0);

  // refresh status badges each minute
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  const persist = async (nextApps: AppLock[], nextUnlock: Unlock) => {
    setApps(nextApps);
    setUnlock(nextUnlock);
    await saveConfig({ ...config, apps: nextApps, unlock: nextUnlock }).catch(() => {});
    onChange();
  };

  const pickWall = async (w: WallType) => {
    // Switching to the password wall must capture a password, or the user
    // could lock themselves out (overlay has no hash to match).
    if (w === "password" && !unlock.password_hash) {
      setPwPrompt(true);
      return;
    }
    persist(apps, { ...unlock, wall: w });
  };
  const savePassword = async () => {
    if (!pwInput) return;
    await persist(apps, { ...unlock, wall: "password", password_hash: await hashPassword(pwInput) });
    setPwInput("");
    setPwPrompt(false);
  };

  const updateApp = (id: string, patch: Partial<AppLock>) =>
    persist(apps.map((a) => (a.id === id ? { ...a, ...patch } : a)), unlock);
  const removeApp = (id: string) => persist(apps.filter((a) => a.id !== id), unlock);

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-4 p-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">LockIn</h1>
          <p className="text-sm text-white/50">
            {apps.length} app{apps.length === 1 ? "" : "s"} guarded
          </p>
        </div>
        <button
          onClick={() => setAdding(true)}
          className="rounded-xl bg-violet-500/80 px-4 py-2 text-sm font-medium transition hover:bg-violet-500"
        >
          + Add app
        </button>
      </div>

      <StreakCard apps={apps} started={config.started ?? 0} />

      {/* wall selector */}
      <Glass className="flex flex-col gap-3 p-4" static>
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-sm text-white/55">Lock wall:</span>
          {WALLS.map((w) => (
            <button
              key={w}
              onClick={() => pickWall(w)}
              className={`rounded-md px-3 py-1 text-xs capitalize transition ${
                unlock.wall === w ? "bg-violet-500/30 text-white" : "bg-white/5 text-white/50 hover:bg-white/10"
              }`}
            >
              {w}
            </button>
          ))}
        </div>
        {pwPrompt && (
          <div className="flex items-center gap-2">
            <input
              type="password"
              autoFocus
              value={pwInput}
              onChange={(e) => setPwInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && savePassword()}
              placeholder="Set an unlock password"
              className="flex-1 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm outline-none focus:border-violet-400/60"
            />
            <button
              onClick={savePassword}
              disabled={!pwInput}
              className="rounded-xl bg-violet-500/80 px-4 py-2 text-sm disabled:opacity-40"
            >
              Save
            </button>
            <button onClick={() => { setPwPrompt(false); setPwInput(""); }} className="text-xs text-white/50 hover:text-white">
              Cancel
            </button>
          </div>
        )}
      </Glass>

      <AnimatePresence>
        {adding && (
          <AddApp
            existing={apps}
            onCancel={() => setAdding(false)}
            onAdd={(a) => {
              setAdding(false);
              persist([...apps, a], unlock);
            }}
          />
        )}
      </AnimatePresence>

      <div className="flex flex-col gap-3">
        {apps.map((app) => {
          const blocked = isBlockedNow(app);
          const open = editing === app.id;
          return (
            <Glass key={app.id} className="p-5" static>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{app.name}</span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] ${
                        blocked ? "bg-rose-500/25 text-rose-200" : "bg-emerald-500/20 text-emerald-200"
                      }`}
                    >
                      {blocked ? "Locked now" : "Open"}
                    </span>
                  </div>
                  {app.reason && <p className="mt-1 truncate text-xs italic text-white/50">“{app.reason}”</p>}
                  <p className="mt-1 text-xs text-white/40">
                    {app.blocked[0]
                      ? `${app.blocked[0].days.join(", ")} · ${app.blocked[0].start}–${app.blocked[0].end}`
                      : "no schedule"}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    onClick={() => lockNow(app.id).catch(() => {})}
                    title="Re-lock now (drop any active unlock)"
                    className="rounded-lg px-2 py-1 text-xs text-white/60 hover:bg-white/10 hover:text-white"
                  >
                    Re-lock
                  </button>
                  <button
                    onClick={() => setEditing(open ? null : app.id)}
                    className="rounded-lg px-2 py-1 text-xs text-white/60 hover:bg-white/10 hover:text-white"
                  >
                    {open ? "Done" : "Edit"}
                  </button>
                  <button
                    onClick={() => removeApp(app.id)}
                    className="rounded-lg px-2 py-1 text-xs text-rose-300/70 hover:bg-rose-500/15 hover:text-rose-200"
                  >
                    Remove
                  </button>
                </div>
              </div>

              <AnimatePresence>
                {open && (
                  <motion.div
                    variants={fadeUp}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    className="mt-4 border-t border-white/10 pt-4"
                  >
                    <ScheduleEditor app={app} onChange={(patch) => updateApp(app.id, patch)} />
                  </motion.div>
                )}
              </AnimatePresence>
            </Glass>
          );
        })}
        {apps.length === 0 && (
          <Glass className="p-8 text-center text-sm text-white/50" static>
            No apps guarded yet. Add one to start focusing.
          </Glass>
        )}
      </div>
    </main>
  );
}

/** Focus streak + earned early-release reward. */
function StreakCard({ apps, started }: { apps: AppLock[]; started: number }) {
  const [streak, setStreak] = useState(0);
  const [reward, setReward] = useState<{ minutes: number } | null>(null);
  const [claimed, setClaimed] = useState(false);

  useEffect(() => {
    getHistory()
      .then((h) => {
        const anchor = started || (h.length ? Math.min(...h.map((e) => e.ts)) : Date.now());
        const s = focusStreak(h, apps, new Date(), anchor);
        setStreak(s);
        setReward(streakReward(s));
      })
      .catch(() => {});
  }, [apps, started]);

  const today = new Date().toDateString();
  // ponytail: localStorage guards one claim/day; no backend field, resets if data cleared
  const alreadyClaimed = claimed || localStorage.getItem("lockin-reward-day") === today;

  const claim = async () => {
    if (!reward) return;
    await claimReward(reward.minutes).catch(() => {});
    localStorage.setItem("lockin-reward-day", today);
    setClaimed(true);
  };

  if (streak < 1) return null;
  return (
    <Glass static className="flex items-center justify-between gap-3 p-4">
      <div className="flex items-center gap-3">
        <IconFlame className="text-amber-300" size={22} />
        <div>
          <p className="text-sm font-medium">{streak}-day focus streak</p>
          <p className="text-xs text-white/50">
            You're going {streak} day{streak === 1 ? "" : "s"} strong without breaking it.
          </p>
        </div>
      </div>
      {reward && !alreadyClaimed && (
        <button
          onClick={claim}
          className="flex shrink-0 items-center gap-1.5 rounded-md bg-amber-500/20 px-3 py-1.5 text-xs text-amber-100 transition hover:bg-amber-500/30"
        >
          <IconGift size={15} /> Claim {reward.minutes}-min treat
        </button>
      )}
      {reward && alreadyClaimed && (
        <span className="shrink-0 text-xs text-white/40">Treat claimed today</span>
      )}
    </Glass>
  );
}

function ScheduleEditor({
  app,
  onChange,
}: {
  app: AppLock;
  onChange: (patch: Partial<AppLock>) => void;
}) {
  const range = app.blocked[0] ?? { days: [], start: "00:00", end: "15:00" };
  const setRange = (patch: Partial<typeof range>) =>
    onChange({ blocked: [{ ...range, ...patch }] });

  return (
    <div className="flex flex-col gap-3">
      <div>
        <label className="mb-1 block text-xs text-white/50">Reason</label>
        <textarea
          value={app.reason}
          onChange={(e) => onChange({ reason: e.target.value })}
          rows={2}
          className="w-full resize-none rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm outline-none focus:border-violet-400/60"
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {DAYS.map((d) => (
          <button
            key={d}
            onClick={() =>
              setRange({
                days: range.days.includes(d)
                  ? range.days.filter((x) => x !== d)
                  : [...range.days, d],
              })
            }
            className={`rounded-md px-2.5 py-1 text-xs transition ${
              range.days.includes(d) ? "bg-violet-500/30" : "bg-white/5 text-white/45 hover:bg-white/10"
            }`}
          >
            {d}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2 text-sm">
        <span className="text-white/55">from</span>
        <input
          type="time"
          value={range.start}
          onChange={(e) => setRange({ start: e.target.value })}
          className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 outline-none focus:border-violet-400/60"
        />
        <span className="text-white/55">to</span>
        <input
          type="time"
          value={range.end}
          onChange={(e) => setRange({ end: e.target.value })}
          className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 outline-none focus:border-violet-400/60"
        />
      </div>
    </div>
  );
}

function AddApp({
  existing,
  onAdd,
  onCancel,
}: {
  existing: AppLock[];
  onAdd: (a: AppLock) => void;
  onCancel: () => void;
}) {
  const [procs, setProcs] = useState<ProcessInfo[]>([]);
  const [query, setQuery] = useState("");
  useEffect(() => {
    listRunningProcesses().then(setProcs).catch(() => setProcs([]));
  }, []);

  const have = new Set(existing.map((a) => a.id));
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return procs
      .filter((p) => !have.has(slug(p.exe)))
      .filter((p) => (q ? p.name.toLowerCase().includes(q) : true))
      .slice(0, 25);
  }, [procs, query, existing]);

  const add = (exe: string, name?: string) => {
    const nm = (name ?? exe).replace(/\.exe$/i, "");
    onAdd({
      id: slug(exe),
      name: nm,
      exe,
      reason: "",
      blocked: [{ days: ["Mon", "Tue", "Wed", "Thu", "Fri"], start: "00:00", end: "15:00" }],
    });
  };

  return (
    <motion.div variants={fadeUp} initial="initial" animate="animate" exit="exit">
      <Glass className="p-5" static>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-medium">Add an app to guard</span>
          <button onClick={onCancel} className="text-xs text-white/50 hover:text-white">
            Cancel
          </button>
        </div>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search your running apps…"
          className="mb-2 w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm outline-none focus:border-violet-400/60"
        />
        <ul className="max-h-40 overflow-y-auto pr-1">
          {filtered.map((p) => (
            <li key={p.exe}>
              <button
                onClick={() => add(p.exe, p.name)}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-white/10"
              >
                <span className="truncate">{p.name}</span>
                <span className="text-white/40">+</span>
              </button>
            </li>
          ))}
          {filtered.length === 0 && (
            <li className="px-3 py-2 text-sm text-white/40">
              {query
                ? `No running app matches “${query}”. Open the app, then it'll show up here.`
                : "No running apps found."}
            </li>
          )}
        </ul>
      </Glass>
    </motion.div>
  );
}
