import { useCallback, useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Config, getConfig, inTauri } from "./lib/config";
import { Onboarding } from "./screens/Onboarding";
import { Dashboard } from "./screens/Dashboard";
import { DropOverlay } from "./screens/DropOverlay";
import { UpdateBanner } from "./components/UpdateBanner";

const EMPTY: Config = {
  version: 1,
  onboarded: false,
  unlock: { wall: "riddle", password_hash: null, math_difficulty: null },
  apps: [],
};

// The drop-down lock sheet runs in its own always-on-top window (label "overlay").
const isOverlayWindow = inTauri() && getCurrentWindow().label === "overlay";

function App() {
  const [config, setConfig] = useState<Config | null>(null);

  const load = useCallback(() => {
    getConfig()
      .then(setConfig)
      .catch(() => setConfig(EMPTY)); // browser preview / no backend
  }, []);

  useEffect(() => {
    if (!isOverlayWindow) load();
  }, [load]);

  if (isOverlayWindow) return <DropOverlay />;

  let body;
  if (!config) {
    body = (
      <main className="flex min-h-screen items-center justify-center">
        <div className="animate-pulse text-white/40">Loading…</div>
      </main>
    );
  } else if (!config.onboarded) {
    body = <Onboarding onDone={load} />;
  } else {
    body = <Dashboard config={config} onChange={load} />;
  }

  return (
    <>
      <UpdateBanner />
      {body}
      {!inTauri() && (
        <>
          <DropOverlay />
          <button
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent("lockin-preview-unlock", { detail: "valorant" }),
              )
            }
            className="fixed bottom-3 right-3 z-40 rounded-md bg-white/10 px-3 py-1.5 text-xs text-white/50 hover:bg-white/20"
          >
            Preview unlock
          </button>
        </>
      )}
    </>
  );
}

export default App;
