import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { listen } from "@tauri-apps/api/event";
import { Glass } from "../components/Glass";
import { MiniGame } from "../components/MiniGame";
import {
  AppLock,
  Unlock,
  getConfig,
  grantUnlock,
  hashPassword,
  inTauri,
  passwordMatches,
} from "../lib/config";
import { checkAnswer, genMath, pickRiddle, pickTrivia } from "../lib/walls";

interface Active {
  app: AppLock;
  unlock: Unlock;
}
interface Puzzle {
  prompt: string | null; // null for password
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
    default: // password
      return { prompt: null, expected: "" };
  }
}

export function UnlockOverlay() {
  const [active, setActive] = useState<Active | null>(null);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<"idle" | "wrong" | "win">("idle");
  const [attempts, setAttempts] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const open = async (appId: string) => {
    const cfg = await getConfig().catch(() => null);
    let app = cfg?.apps.find((a) => a.id === appId);
    let unlock = cfg?.unlock;
    if (!app || !unlock) {
      // browser preview fallback
      app = {
        id: appId,
        name: "Valorant",
        exe: "",
        reason: "Finish work first. Stop throwing ranked at 2pm.",
        blocked: [],
      };
      unlock = { wall: "riddle", password_hash: null, math_difficulty: "medium" };
    }
    setActive({ app, unlock });
    setPuzzle(unlock.wall === "minigame" ? null : makePuzzle(unlock));
    setInput("");
    setStatus("idle");
    setAttempts(0);
  };

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    if (inTauri()) {
      listen<string>("locked-app-triggered", (e) => open(e.payload)).then((u) => {
        unlisten = u;
      });
    }
    const onPreview = (e: Event) => open((e as CustomEvent<string>).detail);
    window.addEventListener("lockin-preview-unlock", onPreview);
    return () => {
      unlisten?.();
      window.removeEventListener("lockin-preview-unlock", onPreview);
    };
  }, []);

  useEffect(() => {
    if (active && status === "idle") inputRef.current?.focus();
  }, [active, status, puzzle]);

  const win = async () => {
    if (!active) return;
    setStatus("win");
    await grantUnlock(active.app.id).catch(() => {});
    setTimeout(() => setActive(null), 1300);
  };

  const submit = async () => {
    if (!active || !puzzle) return;
    let ok: boolean;
    if (active.unlock.wall === "password") {
      ok = passwordMatches(await hashPassword(input), active.unlock.password_hash);
    } else {
      ok = checkAnswer(input, puzzle.expected);
    }
    if (ok) {
      win();
    } else {
      setStatus("wrong");
      setAttempts((a) => a + 1);
      setInput("");
      // fresh puzzle so it can't be brute-memorised
      if (active.unlock.wall !== "password") setPuzzle(makePuzzle(active.unlock));
      setTimeout(() => setStatus("idle"), 500);
    }
  };

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-6 backdrop-blur-md"
        >
          <Glass className="w-full max-w-md p-8 text-center">
            {status === "win" ? (
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="py-6"
              >
                <div className="mb-3 text-5xl">✨</div>
                <h2 className="text-2xl font-semibold">Unlocked</h2>
                <p className="mt-1 text-sm text-white/55">
                  {active.app.name} is open for the rest of the window.
                </p>
              </motion.div>
            ) : (
              <>
                <div className="mb-1 text-4xl">🔒</div>
                <h2 className="text-xl font-semibold">{active.app.name} is locked</h2>
                {active.app.reason && (
                  <p className="mx-auto mt-3 max-w-xs rounded-xl bg-white/5 px-4 py-3 text-sm italic text-white/70">
                    “{active.app.reason}”
                  </p>
                )}

                <div className="mt-6">
                  {active.unlock.wall === "minigame" ? (
                    <MiniGame onWin={win} />
                  ) : (
                    <>
                      {puzzle?.prompt && (
                        <p className="mb-3 text-base font-medium">{puzzle.prompt}</p>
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
                        animate={status === "wrong" ? { x: [0, -10, 10, -8, 8, 0] } : {}}
                        transition={{ duration: 0.4 }}
                        className={`w-full rounded-xl border bg-white/5 px-4 py-3 text-center outline-none ${
                          status === "wrong"
                            ? "border-rose-400/70"
                            : "border-white/10 focus:border-violet-400/60"
                        }`}
                      />
                      <button
                        onClick={submit}
                        className="mt-3 w-full rounded-xl bg-violet-500/80 py-3 font-medium transition hover:bg-violet-500"
                      >
                        Unlock
                      </button>
                    </>
                  )}
                  {attempts > 0 && (
                    <p className="mt-3 text-xs text-rose-300/80">
                      Not quite — {attempts} {attempts === 1 ? "try" : "tries"} so far.
                    </p>
                  )}
                </div>
              </>
            )}
          </Glass>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
