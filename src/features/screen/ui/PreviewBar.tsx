import type { ScreenEvaluation } from "../../../shared/screen";
import { downloadArchive } from "../lib/download";

export function PreviewBar({
  evaluation,
  top,
  setTop,
  time,
  setTime,
  playing,
  toggle,
  highlightClearance,
  setHighlightClearance,
}: {
  evaluation: ScreenEvaluation;
  top: boolean;
  setTop: (v: boolean) => void;
  time: number;
  setTime: (v: number) => void;
  playing: boolean;
  toggle: () => void;
  highlightClearance: boolean;
  setHighlightClearance: (v: boolean) => void;
}) {
  return (
    <>
      <div className="preview-toolbar">
        <div className="segmented">
          <button aria-pressed={!top} onClick={() => setTop(false)}>
            观众视角
          </button>
          <button aria-pressed={top} onClick={() => setTop(true)}>
            俯视平面
          </button>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={highlightClearance}
            onChange={(event) => setHighlightClearance(event.target.checked)}
          />
          标注真实间距
        </label>
        <button onClick={toggle}>{playing ? "暂停" : "播放"}</button>
        <button onClick={() => downloadArchive(evaluation)}>下载演出存档</button>
      </div>
      <div className="show-time">
        <span className="mono">
          {time.toFixed(2)} / {evaluation.duration.toFixed(1)} s
        </span>
        <input
          aria-label="演出时刻"
          type="range"
          min="0"
          max={evaluation.duration}
          step="0.05"
          value={time}
          onChange={(event) => setTime(+event.target.value)}
        />
      </div>
    </>
  );
}
