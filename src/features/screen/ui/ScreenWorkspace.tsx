import { useEffect, useMemo, useState } from "react";
import type { ManeuverSpec, ScreenEvaluation, ScreenSpec } from "../../../shared/screen";
import { DEFAULT_MANEUVER, simulate, DEFAULT_DURATION } from "../model/solver";
import { buildRig, DEFAULT_SPEC, patternCells, type PatternKey } from "../model/rig";
import { buildCandidates, candidateById, type CandidateId } from "../model/compare";
import { sampleAt } from "../lib/report";
import { RigPanel } from "./RigPanel";
import { ComparePanel } from "./ComparePanel";
import { StatusPanel } from "./StatusPanel";
import { ScreenCanvas } from "./ScreenCanvas";
import { PreviewBar } from "./PreviewBar";

export function ScreenWorkspace() {
  const [spec, setSpec] = useState<ScreenSpec>({ ...DEFAULT_SPEC, protectedCells: patternCells("eyes") });
  const [maneuver, setManeuver] = useState<ManeuverSpec>(DEFAULT_MANEUVER);
  const [pattern, setPattern] = useState<PatternKey>("eyes");
  const [selected, setSelected] = useState<CandidateId>("current");
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [top, setTop] = useState(false);
  const [showClearance, setShowClearance] = useState(true);

  const duration = DEFAULT_DURATION;
  const compare = useMemo(() => buildCandidates(spec, maneuver, duration), [spec, maneuver, duration]);
  const current = useMemo(() => {
    const rig = buildRig(spec);
    return simulate(spec, rig, maneuver, duration);
  }, [spec, maneuver, duration]);
  const preview: ScreenEvaluation = selected === "current" ? current : candidateById(compare, selected).evaluation;
  const sample = sampleAt(preview, time);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setTime((v) => (v >= duration ? 0 : Math.min(duration, v + 0.05))), 60);
    return () => clearInterval(timer);
  }, [playing, duration]);

  function updateSpec(patch: Partial<ScreenSpec>) {
    setPlaying(false);
    setSpec((prev) => ({ ...prev, ...patch }));
  }
  function updatePattern(key: PatternKey) {
    setPattern(key);
    updateSpec({ protectedCells: patternCells(key) });
  }
  function applyCandidate(candidateId: CandidateId) {
    const candidate = candidateById(compare, candidateId);
    setSpec(candidate.spec);
    setManeuver(candidate.maneuver);
    setSelected("current");
  }

  return (
    <div className="screen-app">
      <header>
        <div>
          <span className="eyebrow">SUSPENDED SCREEN · MULTI-AIRCRAFT LIFT</span>
          <h1>
            悬幕 <span>多机吊装演出预监</span>
          </h1>
        </div>
        <span className="mono">{preview.spec.hookColumns.length} AIRCRAFT · {spec.mass} kg SCREEN</span>
      </header>
      <main className="screen-layout">
        <aside>
          <RigPanel spec={spec} pattern={pattern} updateSpec={updateSpec} updatePattern={updatePattern} />
          <section>
            <h2>转弯编排</h2>
            <label>
              平飞速度 <output>{maneuver.speed} m/s</output>
              <input
                aria-label="平飞速度"
                type="range"
                min="0"
                max="36"
                step="1"
                value={maneuver.speed}
                onChange={(event) => {
                  setPlaying(false);
                  setManeuver({ ...maneuver, speed: +event.target.value });
                }}
              />
            </label>
            <label>
              转弯半径 <output>{maneuver.radius} m</output>
              <input
                aria-label="转弯半径"
                type="range"
                min="20"
                max="120"
                step="5"
                value={maneuver.radius}
                onChange={(event) => {
                  setPlaying(false);
                  setManeuver({ ...maneuver, radius: +event.target.value });
                }}
              />
            </label>
            <p>转弯时离心载荷把幕面压向外侧：内侧吊线先松，外侧吊线瞬间吃载。</p>
          </section>
        </aside>
        <div className="screen-center">
          <PreviewBar
            evaluation={preview}
            top={top}
            setTop={setTop}
            time={time}
            setTime={setTime}
            playing={playing}
            toggle={() => setPlaying((v) => !v)}
            highlightClearance={showClearance}
            setHighlightClearance={setShowClearance}
          />
          <ScreenCanvas
            evaluation={preview}
            sample={sample}
            top={top}
            highlightClearance={showClearance}
            highlightCells={preview.spec.protectedCells}
          />
          <div className="hud">
            <span className="mono">幕形 {sample.cells.filter((c) => c.legible).length}/{sample.cells.length} 灯格可读</span>
            <span className="mono">{sample.clearanceLabel} {sample.minClearance.toFixed(2)} m</span>
            <span className={`mono ${sample.cables.some((c) => c.slack) ? "warning" : "success"}`}>
              最弱吊线 {sample.cables.reduce((m, c) => Math.min(m, c.load), Infinity).toFixed(2)} ×
            </span>
          </div>
        </div>
        <aside>
          <ComparePanel compare={{ ...compare, selected }} select={setSelected} apply={(candidate) => applyCandidate(candidate.id)} />
          <StatusPanel evaluation={preview} time={time} seek={(t) => { setPlaying(false); setTime(t); }} />
        </aside>
      </main>
    </div>
  );
}
