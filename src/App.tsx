import { Glass } from "./components/Glass";

// NOTE: temporary Task 7 showcase; replaced by routing (onboarding / dashboard
// / unlock overlay) in Task 8.
function App() {
  return (
    <main className="flex min-h-screen items-center justify-center p-8">
      <Glass className="w-full max-w-md p-10 text-center">
        <div className="mb-6 text-5xl">🔒</div>
        <h1 className="mb-2 text-3xl font-semibold tracking-tight">LockIn</h1>
        <p className="mb-8 text-sm text-white/60">
          Focus now. Your reason is waiting on the other side.
        </p>
        <button className="w-full rounded-xl bg-white/15 py-3 font-medium transition hover:bg-white/25 active:scale-[0.98]">
          Get started
        </button>
      </Glass>
    </main>
  );
}

export default App;
