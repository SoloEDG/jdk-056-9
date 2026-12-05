import type { FailureWindow, ScreenEvaluation, ScreenSample } from "../../../shared/screen";

export function peakWindow(evaluation: ScreenEvaluation, kind: FailureWindow["kind"]): FailureWindow | null {
  return evaluation.windows.filter((w) => w.kind === kind).sort((a, b) => b.end - b.start - (a.end - a.start))[0] ?? null;
}

export function firstFailure(evaluation: ScreenEvaluation): FailureWindow | null {
  return evaluation.windows[0] ?? null;
}

export function stopReason(evaluation: ScreenEvaluation): string {
  const first = firstFailure(evaluation);
  if (!first) return "";
  if (first.kind === "slack")
    return `吊线 #${first.cables.map((c) => c + 1).join("、#")} 松弛，幕面失去承托；必须在这一刻之前停止或改编排。`;
  if (first.kind === "overload")
    return `吊线 #${first.cables.map((c) => c + 1).join("、#")} 已超载，继续飞会拉断吊线。`;
  if (first.kind === "contact") return `真实间距跌破允许值，触碰会让幕面翻卷或与吊线缠绕。`;
  if (first.kind === "readability") return `必须保住的可读灯格已经糊掉，观众读不出灯纹。`;
  return first.reason;
}

export function intervalLabel(window: FailureWindow): string {
  return window.range;
}

export type Verdict = {
  label: string;
  tone: "ok" | "warn" | "bad";
  detail: string;
};

export function verdict(evaluation: ScreenEvaluation): Verdict {
  if (evaluation.geometry.lineTooLong || evaluation.geometry.lineTooShort)
    return { label: "吊线超界", tone: "bad", detail: `需 ${evaluation.geometry.requiredLine.toFixed(1)} m，允许 ${evaluation.spec.lineMin}–${evaluation.spec.lineMax} m` };
  if (!evaluation.feasible) {
    const first = firstFailure(evaluation)!;
    return {
      label: first.title,
      tone: "bad",
      detail: `${first.range} · ${first.reason}`,
    };
  }
  const margin = evaluation.worstLoad;
  if (margin > 1.4) return { label: "可用，余量偏小", tone: "warn", detail: `最大吊线载荷 ${margin.toFixed(2)}× 公平份额` };
  return { label: "可行", tone: "ok", detail: `最大吊线载荷 ${margin.toFixed(2)}× 公平份额` };
}

export function sampleAt(evaluation: ScreenEvaluation, time: number): ScreenSample {
  const index = Math.max(0, Math.min(evaluation.samples.length - 1, Math.round(time / 0.05)));
  return evaluation.samples[index];
}
