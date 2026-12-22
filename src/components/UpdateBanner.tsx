import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { inTauri } from "../lib/config";
import { IconFlame } from "./icons";

/** Checks for an update on launch; offers a one-click download + relaunch. */
export function UpdateBanner() {
  const [upd, setUpd] = useState<Update | null>(null);
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);

  useEffect(() => {
    if (!inTauri()) return;
    check()
      .then((u) => u && setUpd(u))
      .catch(() => {}); // offline / no release yet — stay quiet
  }, []);

  const install = async () => {
    if (!upd) return;
    setBusy(true);
    let total = 0;
    let got = 0;
    try {
      await upd.downloadAndInstall((e) => {
        if (e.event === "Started") total = e.data.contentLength ?? 0;
        else if (e.event === "Progress") {
          got += e.data.chunkLength;
          if (total) setPct(Math.round((got / total) * 100));
        }
      });
      await relaunch();
    } catch {
      setBusy(false); // let them retry
    }
  };

  return (
    <AnimatePresence>
      {upd && (
        <motion.div
          initial={{ y: -16, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -16, opacity: 0 }}
          transition={{ type: "spring", stiffness: 380, damping: 32 }}
          className="fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-3 border-b border-emerald-400/20 bg-[#0c1512]/95 px-4 py-2 text-sm backdrop-blur"
        >
          <IconFlame className="text-emerald-300" size={16} />
          <span className="text-white/80">
            LockIn {upd.version} is ready.
          </span>
          <button
            onClick={install}
            disabled={busy}
            className="rounded-md bg-emerald-600/90 px-3 py-1 text-xs font-medium transition enabled:hover:bg-emerald-600 disabled:opacity-60"
          >
            {busy ? (pct ? `Updating ${pct}%` : "Updating…") : "Update & restart"}
          </button>
          {!busy && (
            <button
              onClick={() => setUpd(null)}
              className="text-xs text-white/40 hover:text-white"
            >
              Later
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
