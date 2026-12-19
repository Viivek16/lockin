import { useCallback, useEffect, useState } from "react";
import { Config, getConfig } from "./lib/config";
import { Onboarding } from "./screens/Onboarding";
import { Dashboard } from "./screens/Dashboard";

const EMPTY: Config = {
  version: 1,
  onboarded: false,
  unlock: { wall: "riddle", password_hash: null, math_difficulty: null },
  apps: [],
};

function App() {
  const [config, setConfig] = useState<Config | null>(null);

  const load = useCallback(() => {
    getConfig()
      .then(setConfig)
      .catch(() => setConfig(EMPTY)); // browser preview / no backend
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!config) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <div className="animate-pulse text-white/40">Loading…</div>
      </main>
    );
  }

  if (!config.onboarded) {
    return <Onboarding onDone={load} />;
  }

  return <Dashboard config={config} onChange={load} />;
}

export default App;
