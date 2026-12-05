import type { Candidate, CandidateId, CompareState } from "../model/compare";
import { candidateById } from "../model/compare";
import { stopReason, verdict } from "../lib/report";

export function ComparePanel({
  compare,
  select,
  apply,
}: {
  compare: CompareState;
  select: (id: CandidateId) => void;
  apply: (candidate: Candidate) => void;
}) {
  const selected = candidateById(compare, compare.selected);
  const base = candidateById(compare, "current");
  return (
    <section>
      <h2>
        预监对比 <span>改吊点高度 / 转弯速度</span>
      </h2>
      <ol className="candidate-list">
        {compare.candidates.map((candidate) => {
          const v = verdict(candidate.evaluation);
          return (
            <li key={candidate.id} className={compare.selected === candidate.id ? "selected" : ""}>
              <div className="candidate-row">
                <button
                  className="candidate-pick"
                  aria-pressed={compare.selected === candidate.id}
                  onClick={() => select(candidate.id)}
                >
                  {candidate.label}
                </button>
                <span className={`pill ${v.tone}`}>{v.label}</span>
              </div>
              <span className="mono candidate-note">{candidate.note}</span>
              {candidate.evaluation.windows.length > 0 && (
                <span className="candidate-window mono">
                  不可继续：{candidate.evaluation.windows[0].range}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <dl>
        <div>
          <dt>所选方案</dt>
          <dd data-testid="selected-verdict">{verdict(selected.evaluation).label}</dd>
        </div>
        <div>
          <dt>相对当前 · 最大载荷</dt>
          <dd>
            {(selected.evaluation.worstLoad - base.evaluation.worstLoad >= 0 ? "+" : "") +
              (selected.evaluation.worstLoad - base.evaluation.worstLoad).toFixed(2)}{" "}
            ×
          </dd>
        </div>
        <div>
          <dt>相对当前 · 最小间距</dt>
          <dd>
            {(selected.evaluation.minClearance - base.evaluation.minClearance >= 0 ? "+" : "") +
              (selected.evaluation.minClearance - base.evaluation.minClearance).toFixed(2)}{" "}
            m
          </dd>
        </div>
        <div>
          <dt>相对当前 · 可读灯纹</dt>
          <dd>{(selected.evaluation.minReadability * 100).toFixed(0)} %</dd>
        </div>
        <div>
          <dt>峰值推力比</dt>
          <dd>{selected.evaluation.peakThrustRatio.toFixed(2)} × 自重</dd>
        </div>
      </dl>
      {!selected.evaluation.feasible && (
        <p className="warning stop-note">
          {stopReason(selected.evaluation)}
          <br />
          需要在该时间之前停止；{selected.evaluation.windows[0].detail}
        </p>
      )}
      <button className="primary full" onClick={() => apply(selected)} disabled={!selected.evaluation.feasible}>
        {selected.evaluation.feasible ? "确认采用此方案" : "不可采用：先修正编排"}
      </button>
    </section>
  );
}
