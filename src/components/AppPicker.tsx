import { useEffect, useMemo, useRef, useState } from "react";
import { ProcessInfo, listApps } from "../lib/config";

function Highlight({ text, q }: { text: string; q: string }) {
  const query = q.trim();
  if (!query) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <span className="font-semibold text-violet-200">{text.slice(idx, idx + query.length)}</span>
      {text.slice(idx + query.length)}
    </>
  );
}

/** Search installed + running apps: prefix matches first, ↑/↓ to move, Enter to pick. */
export function AppPicker({
  exclude,
  onPick,
  onEnterEmpty,
  autoFocus,
}: {
  exclude: (exe: string) => boolean;
  onPick: (p: ProcessInfo) => void;
  onEnterEmpty?: () => void;
  autoFocus?: boolean;
}) {
  const [apps, setApps] = useState<ProcessInfo[]>([]);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    listApps().then(setApps).catch(() => setApps([]));
  }, []);

  const filtered = useMemo(() => {
    const avail = apps.filter((p) => !exclude(p.exe));
    const q = query.trim().toLowerCase();
    if (!q) return avail.slice(0, 60);
    const starts: ProcessInfo[] = [];
    const rest: ProcessInfo[] = [];
    for (const p of avail) {
      const n = p.name.toLowerCase();
      if (n.startsWith(q)) starts.push(p);
      else if (n.includes(q) || p.exe.toLowerCase().includes(q)) rest.push(p);
    }
    return [...starts, ...rest].slice(0, 60);
  }, [apps, query, exclude]);

  useEffect(() => setActive(0), [query]);
  const act = Math.min(active, Math.max(0, filtered.length - 1));

  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-i="${act}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [act]);

  const pick = (p?: ProcessInfo) => {
    if (!p) return;
    onPick(p);
    setQuery("");
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filtered.length) pick(filtered[act]);
      else if (!query.trim()) onEnterEmpty?.();
    }
  };

  return (
    <div>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={onKey}
        autoFocus={autoFocus}
        placeholder="Search installed & running apps…"
        className="mb-2 w-full rounded-lg border border-white/10 bg-white/5 px-3.5 py-2.5 text-sm outline-none focus:border-violet-400/60"
      />
      <ul ref={listRef} className="max-h-48 overflow-y-auto pr-1">
        {filtered.map((p, i) => (
          <li key={p.exe} data-i={i}>
            <button
              onMouseMove={() => setActive(i)}
              onClick={() => pick(p)}
              className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm transition ${
                i === act ? "bg-violet-500/20" : "hover:bg-white/5"
              }`}
            >
              <span className="truncate">
                <Highlight text={p.name} q={query} />
              </span>
              <span className="shrink-0 truncate text-xs text-white/30">{p.exe}</span>
            </button>
          </li>
        ))}
        {filtered.length === 0 && (
          <li className="px-3 py-2 text-sm text-white/40">
            {query
              ? `No app matches “${query}”. If it's installed, it should still appear here.`
              : "No apps found."}
          </li>
        )}
      </ul>
    </div>
  );
}
