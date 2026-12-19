import { Glass } from "../components/Glass";
import { Config } from "../lib/config";

// Minimal placeholder — full view (add/edit/remove, live status) in Task 10.
export function Dashboard({ config }: { config: Config; onChange: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <Glass className="w-full max-w-lg p-8">
        <h1 className="mb-1 text-2xl font-semibold">LockIn</h1>
        <p className="mb-6 text-sm text-white/55">
          {config.apps.length} app{config.apps.length === 1 ? "" : "s"} locked · wall:{" "}
          {config.unlock.wall}
        </p>
        <ul className="flex flex-col gap-2">
          {config.apps.map((a) => (
            <li key={a.id} className="rounded-xl bg-white/5 px-4 py-3">
              <div className="font-medium">{a.name}</div>
              <div className="text-xs text-white/45">{a.reason || "—"}</div>
            </li>
          ))}
        </ul>
      </Glass>
    </main>
  );
}
