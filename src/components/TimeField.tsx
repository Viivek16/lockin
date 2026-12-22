import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { IconClock } from "./icons";

const pad = (n: number) => String(n).padStart(2, "0");
const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINS = Array.from({ length: 12 }, (_, i) => i * 5); // 00,05,…,55

function parse(hhmm: string) {
  const [H, M] = hhmm.split(":").map(Number);
  const period = H >= 12 ? "PM" : "AM";
  let h = H % 12;
  if (h === 0) h = 12;
  return { h, m: M || 0, period };
}
const to24 = (h12: number, m: number, period: string) => {
  let H = h12 % 12;
  if (period === "PM") H += 12;
  return `${pad(H)}:${pad(m)}`;
};
export const fmt12 = (hhmm: string) => {
  const { h, m, period } = parse(hhmm);
  return `${h}:${pad(m)} ${period}`;
};

function Col({
  items,
  active,
  fmt,
  onPick,
}: {
  items: number[];
  active: number;
  fmt: (n: number) => string;
  onPick: (n: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector(`[data-on="1"]`)?.scrollIntoView({ block: "center" });
  }, []);
  return (
    <div ref={ref} className="max-h-44 w-14 overflow-y-auto py-1 [scrollbar-width:none]">
      {items.map((n) => (
        <button
          key={n}
          data-on={n === active ? "1" : "0"}
          onClick={() => onPick(n)}
          className={`block w-full rounded-md px-0 py-1.5 text-center text-sm transition ${
            n === active
              ? "bg-violet-500/30 font-semibold text-white"
              : "text-white/55 hover:bg-white/8"
          }`}
        >
          {fmt(n)}
        </button>
      ))}
    </div>
  );
}

/** Premium 12-hour time picker. Stores "HH:MM" (24h) via onChange. */
export function TimeField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const { h, m, period } = parse(value);
  const set = (nh: number, nm: number, np: string) => onChange(to24(nh, nm, np));

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-2 rounded-lg border bg-white/5 px-3 py-1.5 text-sm tabular-nums outline-none transition ${
          open ? "border-violet-400/60" : "border-white/10 hover:border-white/20"
        }`}
      >
        {fmt12(value)}
        <IconClock size={15} className="text-white/40" />
      </button>
      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: -2 }}
              transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
              style={{ transformOrigin: "top left" }}
              className="absolute left-0 z-20 mt-2 flex gap-1 rounded-xl border border-white/10 bg-[#0e0f13] p-1.5 shadow-[0_18px_50px_-16px_rgba(0,0,0,0.8)]"
            >
              <Col items={HOURS} active={h} fmt={(n) => String(n)} onPick={(n) => set(n, m, period)} />
              <Col items={MINS} active={m} fmt={pad} onPick={(n) => set(h, n, period)} />
              <div className="flex flex-col gap-1 p-0.5">
                {["AM", "PM"].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => set(h, m, p)}
                    className={`rounded-md px-2.5 py-1.5 text-sm transition ${
                      period === p
                        ? "bg-violet-500/30 font-semibold text-white"
                        : "text-white/55 hover:bg-white/8"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
