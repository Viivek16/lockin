import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Glass } from "../components/Glass";
import { fadeUp, stagger } from "../lib/motion";
import { WALL_ICON } from "../components/icons";
import {
  AppLock,
  Config,
  DAYS,
  ProcessInfo,
  WallType,
  hashPassword,
  listRunningProcesses,
  saveConfig,
  slug,
} from "../lib/config";

interface Draft {
  id: string;
  name: string;
  exe: string;
  reasons: string[];
}

const WALLS: { id: WallType; label: string; blurb: string }[] = [
  { id: "password", label: "Password", blurb: "A secret only you set." },
  { id: "riddle", label: "Riddle", blurb: "Solve a random riddle." },
  { id: "trivia", label: "Trivia", blurb: "Answer a question right." },
  { id: "math", label: "Math", blurb: "For the number nerds." },
  { id: "minigame", label: "Mini-game", blurb: "Beat a tiny puzzle." },
];

export function Onboarding({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [procs, setProcs] = useState<ProcessInfo[]>([]);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Draft[]>([]);
  const [wall, setWall] = useState<WallType>("riddle");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [mathDifficulty, setMathDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [days, setDays] = useState<string[]>(["Mon", "Tue", "Wed", "Thu", "Fri"]);
  const [start, setStart] = useState("00:00");
  const [end, setEnd] = useState("15:00");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    listRunningProcesses().then(setProcs).catch(() => setProcs([]));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const seen = new Set(picked.map((p) => p.exe.toLowerCase()));
    return procs
      .filter((p) => !seen.has(p.exe.toLowerCase()))
      .filter((p) => (q ? p.name.toLowerCase().includes(q) : true))
      .slice(0, 40);
  }, [procs, query, picked]);

  const addApp = (exe: string, name?: string) => {
    const nm = (name ?? exe).replace(/\.exe$/i, "");
    const id = slug(exe) || slug(nm);
    if (!exe || picked.some((p) => p.id === id)) return;
    setPicked((prev) => [...prev, { id, name: nm, exe, reasons: [] }]);
  };
  const addReason = (id: string, r: string) =>
    setPicked((prev) => prev.map((x) => (x.id === id ? { ...x, reasons: [...x.reasons, r] } : x)));
  const removeReason = (id: string, i: number) =>
    setPicked((prev) =>
      prev.map((x) => (x.id === id ? { ...x, reasons: x.reasons.filter((_, j) => j !== i) } : x)),
    );
  const removeApp = (id: string) => setPicked((p) => p.filter((x) => x.id !== id));
  const toggleDay = (d: string) =>
    setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));

  const canNext = () => {
    if (step === 0) return picked.length > 0;
    if (step === 2) {
      if (wall === "password") return password.length >= 1 && password === password2;
      return true;
    }
    if (step === 3) return days.length > 0 && start < end;
    return true;
  };

  const goBack = () => setStep((s) => Math.max(0, s - 1));
  const goNext = () => {
    if (!canNext()) return;
    if (step < 3) setStep((s) => s + 1);
    else finish();
  };

  // Enter advances (when required fields pass); ←/→ step while not typing in a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement;
      const typing = el?.tagName === "INPUT" || el?.tagName === "TEXTAREA";
      if (e.key === "Enter" && !typing) goNext();
      else if (e.key === "ArrowRight" && !typing) goNext();
      else if (e.key === "ArrowLeft" && !typing) goBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const enterNext = (e: { key: string }) => e.key === "Enter" && goNext();

  const finish = async () => {
    setSaving(true);
    const blocked = [{ days, start, end }];
    const apps: AppLock[] = picked.map((p) => ({
      id: p.id,
      name: p.name,
      exe: p.exe,
      reason: p.reasons.join(" · "),
      blocked,
    }));
    const cfg: Config = {
      version: 1,
      onboarded: true,
      started: Date.now(),
      unlock: {
        wall,
        password_hash: wall === "password" ? await hashPassword(password) : null,
        math_difficulty: wall === "math" ? mathDifficulty : null,
      },
      apps,
    };
    try {
      await saveConfig(cfg);
    } catch {
      /* browser preview: no backend — still advance so the flow is testable */
    }
    onDone();
  };

  const steps = ["Pick apps", "Why?", "Lock wall", "Schedule"];

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <Glass className="flex w-full max-w-xl flex-col p-8" static>
        {/* progress */}
        <div className="mb-6 flex items-center gap-2">
          {steps.map((s, i) => (
            <div key={s} className="flex flex-1 flex-col gap-1">
              <div
                className={`h-1 rounded-full transition-colors ${
                  i <= step ? "bg-violet-400" : "bg-white/15"
                }`}
              />
              <span className={`text-[11px] ${i === step ? "text-white/80" : "text-white/35"}`}>
                {s}
              </span>
            </div>
          ))}
        </div>

        <div className="min-h-[22rem]">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              variants={fadeUp}
              initial="initial"
              animate="animate"
              exit="exit"
            >
              {step === 0 && (
                <div>
                  <h2 className="mb-1 text-2xl font-semibold">What's stealing your focus?</h2>
                  <p className="mb-4 text-sm text-white/55">Pick the apps and games to lock.</p>
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      if (query.trim() && filtered[0]) addApp(filtered[0].exe, filtered[0].name);
                      else goNext();
                    }}
                    placeholder="Search your running apps…"
                    className="mb-3 w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm outline-none focus:border-violet-400/60"
                  />
                  {picked.length > 0 && (
                    <div className="mb-3 flex flex-wrap gap-2">
                      {picked.map((p) => (
                        <button
                          key={p.id}
                          onClick={() => removeApp(p.id)}
                          className="group flex items-center gap-1 rounded-full bg-violet-500/25 px-3 py-1 text-xs"
                        >
                          {p.name}
                          <span className="text-white/50 group-hover:text-white">✕</span>
                        </button>
                      ))}
                    </div>
                  )}
                  <motion.ul variants={stagger} animate="animate" className="max-h-44 overflow-y-auto pr-1">
                    {filtered.map((p) => (
                      <li key={p.exe}>
                        <button
                          onClick={() => addApp(p.exe, p.name)}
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
                  </motion.ul>
                </div>
              )}

              {step === 1 && (
                <div>
                  <h2 className="mb-1 text-2xl font-semibold">Why are you locking these?</h2>
                  <p className="mb-4 text-sm text-white/55">
                    Add a reason, comma or Enter to pin it. You'll see these every time you break in.
                  </p>
                  <div className="flex max-h-72 flex-col gap-4 overflow-y-auto pr-1">
                    {picked.map((p) => (
                      <div key={p.id}>
                        <label className="mb-1.5 block text-sm font-medium">{p.name}</label>
                        <ReasonField
                          reasons={p.reasons}
                          onAdd={(r) => addReason(p.id, r)}
                          onRemove={(i) => removeReason(p.id, i)}
                          onEnter={goNext}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {step === 2 && (
                <div>
                  <h2 className="mb-1 text-2xl font-semibold">Pick your lock wall</h2>
                  <p className="mb-4 text-sm text-white/55">What stands between you and the app.</p>
                  <div className="grid grid-cols-2 gap-2">
                    {WALLS.map((w) => {
                      const Icon = WALL_ICON[w.id];
                      return (
                        <button
                          key={w.id}
                          onClick={() => setWall(w.id)}
                          className={`rounded-lg border p-3 text-left transition ${
                            wall === w.id
                              ? "border-violet-400/70 bg-violet-500/20"
                              : "border-white/10 bg-white/5 hover:bg-white/10"
                          }`}
                        >
                          <Icon className="mb-1.5 text-violet-300" size={22} />
                          <div className="text-sm font-medium">{w.label}</div>
                          <div className="text-[11px] text-white/45">{w.blurb}</div>
                        </button>
                      );
                    })}
                  </div>
                  {wall === "password" && (
                    <div className="mt-4 grid gap-2">
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Set a password"
                        className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm outline-none focus:border-violet-400/60"
                      />
                      <input
                        type="password"
                        value={password2}
                        onChange={(e) => setPassword2(e.target.value)}
                        onKeyDown={enterNext}
                        placeholder="Confirm password"
                        className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm outline-none focus:border-violet-400/60"
                      />
                      {password2 && password !== password2 && (
                        <span className="text-xs text-rose-300">Passwords don't match.</span>
                      )}
                    </div>
                  )}
                  {wall === "math" && (
                    <div className="mt-4 flex gap-2">
                      {(["easy", "medium", "hard"] as const).map((d) => (
                        <button
                          key={d}
                          onClick={() => setMathDifficulty(d)}
                          className={`flex-1 rounded-xl border py-2 text-sm capitalize transition ${
                            mathDifficulty === d
                              ? "border-violet-400/70 bg-violet-500/20"
                              : "border-white/10 bg-white/5 hover:bg-white/10"
                          }`}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {step === 3 && (
                <div>
                  <h2 className="mb-1 text-2xl font-semibold">When should they be locked?</h2>
                  <p className="mb-4 text-sm text-white/55">
                    Applies to all picked apps — fine-tune each later.
                  </p>
                  <div className="mb-4 flex flex-wrap gap-2">
                    {DAYS.map((d) => (
                      <button
                        key={d}
                        onClick={() => toggleDay(d)}
                        className={`rounded-md px-3 py-1.5 text-xs transition ${
                          days.includes(d)
                            ? "bg-violet-500/30 text-white"
                            : "bg-white/5 text-white/45 hover:bg-white/10"
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="text-sm text-white/60">Locked from</label>
                    <input
                      type="time"
                      value={start}
                      onChange={(e) => setStart(e.target.value)}
                      className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm outline-none focus:border-violet-400/60"
                    />
                    <label className="text-sm text-white/60">to</label>
                    <input
                      type="time"
                      value={end}
                      onChange={(e) => setEnd(e.target.value)}
                      onKeyDown={enterNext}
                      className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm outline-none focus:border-violet-400/60"
                    />
                  </div>
                  {start >= end && (
                    <span className="mt-2 block text-xs text-rose-300">
                      Start must be before end.
                    </span>
                  )}
                  <p className="mt-4 text-sm text-white/50">
                    {picked.length} app{picked.length === 1 ? "" : "s"} · locked {days.join(", ") || "—"} · {start}–{end}
                  </p>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* nav */}
        <div className="mt-6 flex items-center justify-between">
          <button
            onClick={goBack}
            className={`rounded-xl px-4 py-2 text-sm text-white/60 hover:text-white ${
              step === 0 ? "invisible" : ""
            }`}
          >
            ← Back
          </button>
          {step < 3 ? (
            <button
              disabled={!canNext()}
              onClick={goNext}
              className="rounded-xl bg-violet-500/80 px-6 py-2 text-sm font-medium transition enabled:hover:bg-violet-500 disabled:opacity-40"
            >
              Next →
            </button>
          ) : (
            <button
              disabled={!canNext() || saving}
              onClick={finish}
              className="rounded-xl bg-violet-500/80 px-6 py-2 text-sm font-medium transition enabled:hover:bg-violet-500 disabled:opacity-40"
            >
              {saving ? "Saving…" : "Lock in"}
            </button>
          )}
        </div>
      </Glass>
    </main>
  );
}

/** One-line reason entry: comma or Enter pins the text as a bullet. */
function ReasonField({
  reasons,
  onAdd,
  onRemove,
  onEnter,
}: {
  reasons: string[];
  onAdd: (r: string) => void;
  onRemove: (i: number) => void;
  onEnter: () => void;
}) {
  const [text, setText] = useState("");
  return (
    <div>
      {reasons.length > 0 && (
        <ul className="mb-2 flex flex-col gap-1">
          {reasons.map((r, i) => (
            <li
              key={i}
              className="flex items-center gap-2 rounded-md bg-white/5 px-2.5 py-1.5 text-sm"
            >
              <span className="text-violet-300">•</span>
              <span className="flex-1 break-words">{r}</span>
              <button
                type="button"
                onClick={() => onRemove(i)}
                className="shrink-0 text-white/35 hover:text-white"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        value={text}
        onChange={(e) => {
          const v = e.target.value;
          if (v.endsWith(",")) {
            const t = v.slice(0, -1).trim();
            if (t) onAdd(t);
            setText("");
          } else setText(v);
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          const t = text.trim();
          if (t) onAdd(t);
          setText("");
          onEnter();
        }}
        placeholder="e.g. Finish work first"
        className="w-full rounded-md border border-white/10 bg-white/5 px-3 py-2 text-sm outline-none focus:border-violet-400/60"
      />
    </div>
  );
}
