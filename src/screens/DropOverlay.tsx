import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { listen } from "@tauri-apps/api/event";
import { MiniGame } from "../components/MiniGame";
import { IconLock, IconUnlocked, IconClock } from "../components/icons";
import {
  AppLock,
  Unlock,
  dismissOverlay,
  getConfig,
  getHistory,
  grantUnlock,
  hashPassword,
  inTauri,
  passwordMatches,
  pendingLock,
} from "../lib/config";
import { unlocksToday, lastSimilarUnlock } from "../lib/friction";
import { checkAnswer, genMath, pickRiddle, pickTrivia } from "../lib/walls";

const NUDGES = [
  "You locked this to get real work done. There's still time.",
  "The urge fades in a few minutes. The progress doesn't.",
  "Is this who you want to be right now?",
  "Future you is counting on this hour.",
  "You set this boundary for a reason. Honour it.",
];

const COOLDOWN_SECONDS = 25;

interface Puzzle {
  prompt: string | null;
  expected: string | number;
}
function makePuzzle(u: Unlock): Puzzle {
  switch (u.wall) {
    case "riddle": {
      const r = pickRiddle();
      return { prompt: r.prompt, expected: r.answer };
    }
    case "trivia": {
      const t = pickTrivia();
      return { prompt: t.prompt, expected: t.answer };
    }
    case "math": {
      const m = genMath(u.math_difficulty ?? "medium");
      return { prompt: `What is ${m.prompt}?`, expected: m.answer };
    }
    default:
      return { prompt: null, expected: "" };
  }
}

function fmtWhen(ts: number): string {
  const d = new Date(ts);
  const day = d.toLocaleDateString(undefined, { weekday: "long" });
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return `${day} at ${time}`;
}

interface Active {
  app: AppLock;
  unlock: Unlock;
}

export function DropOverlay() {
  const [active, setActive] = useState<Active | null>(null);
  const [level, setLevel] = useState(0);
  const [lastSim, setLastSim] = useState<number | null>(null);
  const [nudge, setNudge] = useState(NUDGES[0]);
  const [step, setStep] = useState<"reflect" | "challenge" | "win">("reflect");
  const [reflection, setReflection] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [input, setInput] = useState("");
  const [wrong, setWrong] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const open = async (appId: string) => {
    const cfg = await getConfig().catch(() => null);
    let app = cfg?.apps.find((a) => a.id === appId);
    let unlock = cfg?.unlock;
    if (!app || !unlock) {
      app = {
        id: appId || "valorant",
        name: "Valorant",
        exe: "",
        reason: "Finish work first. Stop throwing ranked at 2pm.",
        blocked: [],
      };
      unlock = { wall: "riddle", password_hash: null, math_difficulty: "medium" };
    }
    const history = await getHistory().catch(() => []);
    setActive({ app, unlock });
    setLevel(unlocksToday(history, app.id));
    setLastSim(lastSimilarUnlock(history, app.id)?.ts ?? null);
    setNudge(NUDGES[Math.floor(Math.random() * NUDGES.length)]);
    setStep("reflect");
    setReflection("");
    setCooldown(0);
    setPuzzle(null);
    setInput("");
    setWrong(false);
    setAttempts(0);
  };

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    if (inTauri()) {
      pendingLock().then((id) => {
        if (id) open(id);
      });
      listen<string>("lock-triggered", (e) => open(e.payload)).then((u) => (unlisten = u));
    }
    const onPreview = (e: Event) => open((e as CustomEvent<string>).detail);
    window.addEventListener("lockin-preview-unlock", onPreview);
    return () => {
      unlisten?.();
      window.removeEventListener("lockin-preview-unlock", onPreview);
    };
  }, []);

  // cooldown countdown during the challenge
  useEffect(() => {
    if (step !== "challenge" || cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [step, cooldown]);

  useEffect(() => {
    if (step === "challenge") inputRef.current?.focus();
  }, [step, puzzle]);

  const proceed = () => {
    if (!active) return;
    setPuzzle(active.unlock.wall === "minigame" ? null : makePuzzle(active.unlock));
    if (level >= 2) setCooldown(COOLDOWN_SECONDS);
    setStep("challenge");
  };

  const close = () => {
    setActive(null);
    dismissOverlay();
  };

  const win = async () => {
    if (!active) return;
    setStep("win");
    await grantUnlock(active.app.id).catch(() => {});
    setTimeout(close, 1500);
  };

  const submit = async () => {
    if (!active || !puzzle || cooldown > 0) return;
    const ok =
      active.unlock.wall === "password"
        ? passwordMatches(await hashPassword(input), active.unlock.password_hash)
        : checkAnswer(input, puzzle.expected);
    if (ok) {
      win();
    } else {
      setWrong(true);
      setAttempts((a) => a + 1);
      setInput("");
      if (active.unlock.wall !== "password") setPuzzle(makePuzzle(active.unlock));
      setTimeout(() => setWrong(false), 500);
    }
  };

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          className="fixed inset-0 z-[100] flex items-start justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <div className="absolute inset-0 bg-black/60" />
          <motion.div
            initial={{ y: "-100%" }}
            animate={{ y: 0 }}
            exit={{ y: "-104%" }}
            transition={{ type: "spring", stiffness: 360, damping: 34 }}
            className="relative w-[520px] max-w-[92vw] overflow-hidden rounded-b-[22px] border border-white/10 border-t-0 bg-[#0d0e13] px-7 pb-5 pt-7 shadow-[0_32px_90px_-24px_rgba(0,0,0,0.9)]"
          >
            {step === "win" ? (
              <motion.div
                initial={{ scale: 0.92, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="py-4 text-center"
              >
                <IconUnlocked className="mx-auto mb-2 text-emerald-300" size={40} />
                <h2 className="text-xl font-semibold tracking-tight">Unlocked</h2>
                <p className="mt-1 text-sm text-white/55">
                  {active.app.name} is open for the rest of the window.
                </p>
              </motion.div>
            ) : (
              <>
                <div className="flex items-center gap-2.5">
                  <IconLock className="text-emerald-300/90" size={22} />
                  <h2 className="text-lg font-semibold tracking-tight">
                    {active.app.name} is locked
                  </h2>
                </div>

                {active.app.reason && (
                  <p className="mt-3 rounded-lg border border-white/5 bg-white/[0.03] px-3.5 py-2.5 text-sm italic text-white/70">
                    “{active.app.reason}”
                  </p>
                )}
                <p className="mt-2.5 text-sm text-emerald-200/70">{nudge}</p>

                {step === "reflect" ? (
                  <div className="mt-4">
                    {level >= 1 && lastSim && (
                      <p className="mb-2 text-xs text-white/45">
                        You also opened {active.app.name} around {fmtWhen(lastSim)}.
                      </p>
                    )}
                    <label className="mb-1.5 block text-sm font-medium">
                      {level === 0
                        ? "Why are you unlocking this right now?"
                        : "Is this an urge, or something you really need?"}
                    </label>
                    {level >= 1 && (
                      <div className="mb-2 flex gap-2">
                        {["Just an urge", "I really need it"].map((c) => (
                          <button
                            key={c}
                            onClick={() => setReflection(c)}
                            className={`rounded-md border px-3 py-1 text-xs transition ${
                              reflection === c
                                ? "border-emerald-400/60 bg-emerald-500/15 text-white"
                                : "border-white/10 bg-white/5 text-white/55 hover:bg-white/10"
                            }`}
                          >
                            {c}
                          </button>
                        ))}
                      </div>
                    )}
                    <input
                      value={reflection}
                      onChange={(e) => setReflection(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && reflection.trim() && proceed()}
                      placeholder="A sentence of honesty…"
                      className="w-full rounded-md border border-white/10 bg-white/5 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-400/50"
                    />
                    <button
                      onClick={proceed}
                      disabled={!reflection.trim()}
                      className="mt-3 w-full rounded-md bg-emerald-600/90 py-2.5 text-sm font-medium transition enabled:hover:bg-emerald-600 disabled:opacity-40"
                    >
                      Continue
                    </button>
                  </div>
                ) : (
                  <div className="mt-4">
                    {active.unlock.wall === "minigame" ? (
                      <MiniGame onWin={win} />
                    ) : (
                      <>
                        {puzzle?.prompt && (
                          <p className="mb-2.5 text-sm font-medium">{puzzle.prompt}</p>
                        )}
                        <motion.input
                          ref={inputRef}
                          type={active.unlock.wall === "password" ? "password" : "text"}
                          value={input}
                          onChange={(e) => setInput(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && submit()}
                          placeholder={
                            active.unlock.wall === "password" ? "Your password" : "Your answer"
                          }
                          animate={wrong ? { x: [0, -9, 9, -7, 7, 0] } : {}}
                          transition={{ duration: 0.4 }}
                          className={`w-full rounded-md border bg-white/5 px-3.5 py-2.5 text-sm outline-none ${
                            wrong ? "border-rose-400/70" : "border-white/10 focus:border-emerald-400/50"
                          }`}
                        />
                        <button
                          onClick={submit}
                          disabled={cooldown > 0}
                          className="mt-3 flex w-full items-center justify-center gap-2 rounded-md bg-emerald-600/90 py-2.5 text-sm font-medium transition enabled:hover:bg-emerald-600 disabled:opacity-50"
                        >
                          {cooldown > 0 ? (
                            <>
                              <IconClock size={16} /> Take a breath — {cooldown}s
                            </>
                          ) : (
                            "Unlock"
                          )}
                        </button>
                      </>
                    )}
                    {attempts > 0 && (
                      <p className="mt-2.5 text-xs text-rose-300/80">
                        Not quite — {attempts} {attempts === 1 ? "try" : "tries"} so far.
                      </p>
                    )}
                  </div>
                )}

                <div className="mx-auto mt-5 h-1 w-10 rounded-full bg-white/15" />
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
