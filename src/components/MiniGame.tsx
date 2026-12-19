import { useEffect, useState } from "react";
import { motion } from "motion/react";

/** Pattern-memory mini-game: a set of tiles lights up, you must click exactly those. */
export function MiniGame({ onWin }: { onWin: () => void }) {
  const [pattern, setPattern] = useState<number[]>([]);
  const [phase, setPhase] = useState<"show" | "input">("show");
  const [clicks, setClicks] = useState<number[]>([]);
  const [wrong, setWrong] = useState(false);

  const newRound = () => {
    const all = [...Array(9).keys()];
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    setPattern(all.slice(0, 4).sort((a, b) => a - b));
    setClicks([]);
    setWrong(false);
    setPhase("show");
  };

  useEffect(newRound, []);
  useEffect(() => {
    if (phase !== "show") return;
    const t = setTimeout(() => setPhase("input"), 1600);
    return () => clearTimeout(t);
  }, [phase, pattern]);

  const lit = (i: number) =>
    phase === "show" ? pattern.includes(i) : clicks.includes(i);

  const click = (i: number) => {
    if (phase !== "input" || clicks.includes(i)) return;
    const next = [...clicks, i].sort((a, b) => a - b);
    if (!pattern.includes(i)) {
      setClicks(next);
      setWrong(true);
      setTimeout(newRound, 600);
      return;
    }
    setClicks(next);
    if (next.length === pattern.length) onWin();
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <p className="text-sm text-white/55">
        {phase === "show" ? "Memorise the lit tiles…" : "Now click them all."}
      </p>
      <motion.div
        animate={wrong ? { x: [0, -8, 8, -6, 6, 0] } : {}}
        transition={{ duration: 0.4 }}
        className="grid grid-cols-3 gap-2"
      >
        {[...Array(9).keys()].map((i) => (
          <button
            key={i}
            onClick={() => click(i)}
            disabled={phase === "show"}
            className={`h-16 w-16 rounded-xl border transition-colors duration-200 ${
              lit(i)
                ? wrong && clicks.includes(i) && !pattern.includes(i)
                  ? "border-rose-400/70 bg-rose-500/40"
                  : "border-violet-300/70 bg-violet-400/70"
                : "border-white/10 bg-white/5 hover:bg-white/10"
            }`}
          />
        ))}
      </motion.div>
    </div>
  );
}
