import type { ScreenEvaluation } from "../../../shared/screen";
import { verdict } from "../lib/report";

const KIND_LABEL: Record<string, string> = {
  slack: "吊线松弛",
  overload: "吊线超载",
  contact: "间距侵入",
  readability: "灯纹不可读",
  setup: "吊装设定",
};

export function StatusPanel({
  evaluation,
  time,
  seek,
}: {
  evaluation: ScreenEvaluation;
  time: number;
  seek: (time: number) => void;
}) {
  const v = verdict(evaluation);
  const current = evaluation.samples[Math.max(0, Math.min(evaluation.samples.length - 1, Math.round(time / 0.05)))];
  return (
    <section>
      <h2>
        演出状态
        <span className={v.tone === "ok" ? "success" : v.tone === "warn" ? "warning" : "warning"}>
          {v.label}
        </span>
      </h2>
      <dl>
        <div>
          <dt>吊线长度（设计 / 需用）</dt>
          <dd>
            {evaluation.geometry.cableRest.toFixed(1)} / {evaluation.geometry.requiredLine.toFixed(1)} m
          </dd>
        </div>
        <div>
          <dt>当前最大张力</dt>
          <dd>{current ? Math.max(...current.cables.map((c) => c.tension)).toFixed(0) : 0} N</dd>
        </div>
        <div>
          <dt>最大载荷（公平份额倍数）</dt>
          <dd>{evaluation.worstLoad.toFixed(2)} ×</dd>
        </div>
        <div>
          <dt>最小真实间距 / 实测</dt>
          <dd>
            {evaluation.minClearance.toFixed(2)} m / 阈值 {evaluation.spec.clearance} m
          </dd>
        </div>
        <div>
          <dt>可读灯纹保留率</dt>
          <dd>{(evaluation.minReadability * 100).toFixed(0)} %</dd>
        </div>
      </dl>
      {evaluation.windows.length === 0 ? (
        <p className="success">整段编排未进入松线、超载或接触边界。</p>
      ) : (
        <ol className="windows">
          {evaluation.windows.map((window, index) => (
            <li key={index}>
              <button onClick={() => seek(window.start)}>
                <span className="window-head">
                  <span className={`kind ${window.kind}`}>{KIND_LABEL[window.kind]}</span>
                  <span className="mono">{window.range}</span>
                </span>
                <span className="window-body">{window.reason}</span>
                <span className="window-detail mono">{window.detail}</span>
                {window.cables.length > 0 && (
                  <span className="window-tags">
                    {window.cables.map((c) => (
                      <span key={c} className="tag">
                        线 #{c + 1}
                      </span>
                    ))}
                  </span>
                )}
                {window.cells.length > 0 && (
                  <span className="window-tags">
                    {window.cells.slice(0, 8).map((c) => (
                      <span key={c} className="tag">
                        灯格 #{c + 1}
                      </span>
                    ))}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ol>
      )}
      <p>上述为解析静力估算：按幕面受风/离心合力绕吊点的力矩分配各线载荷。实际执行前须由持证吊装工程师复核。</p>
    </section>
  );
}
