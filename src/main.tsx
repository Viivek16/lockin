import React from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import App from "./App";
import { inTauri } from "./lib/config";
import "./index.css";

// The overlay window is transparent — drop the app's graphite background there.
if (inTauri() && getCurrentWindow().label === "overlay") {
  document.documentElement.classList.add("overlay-window");
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
