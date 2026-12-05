import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { Workspace } from "./app/Workspace";
import { ScreenWorkspace } from "./features/screen";
import "./styles.css";

function App() {
  const [mode, setMode] = useState<"drone" | "screen">("screen");
  return (
    <div>
      <div className="mode-switch">
        <button aria-pressed={mode === "screen"} onClick={() => setMode("screen")}>
          悬幕吊装
        </button>
        <button aria-pressed={mode === "drone"} onClick={() => setMode("drone")}>
          无人机编队
        </button>
      </div>
      {mode === "screen" ? <ScreenWorkspace /> : <Workspace />}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
