import type { ManeuverSpec, ScreenEvaluation, ScreenSpec } from "../../../shared/screen";
import { buildRig } from "./rig";
import { simulate } from "./solver";

export type CandidateId = "current" | "higher" | "lower" | "faster" | "slower";

export type Candidate = {
  id: CandidateId;
  label: string;
  note: string;
  spec: ScreenSpec;
  maneuver: ManeuverSpec;
  evaluation: ScreenEvaluation;
};

export type CompareState = {
  baseSpec: ScreenSpec;
  baseManeuver: ManeuverSpec;
  duration: number;
  candidates: Candidate[];
  selected: CandidateId;
};

/** 预监对比：吊点高度 ±4 m、转弯速度 ±4 m/s 的四个候选 + 当前方案 */
export function buildCandidates(baseSpec: ScreenSpec, baseManeuver: ManeuverSpec, duration: number): CompareState {
  const make = (id: CandidateId, label: string, note: string, spec: ScreenSpec, maneuver: ManeuverSpec): Candidate => {
    const rig = buildRig(spec);
    return { id, label, note, spec, maneuver, evaluation: simulate(spec, rig, maneuver, duration) };
  };
  const higherSpec = { ...baseSpec, hangHeight: baseSpec.hangHeight + 4 };
  const lowerSpec = { ...baseSpec, hangHeight: baseSpec.hangHeight - 4 };
  const candidates: Candidate[] = [
    make("current", "当前吊点与速度", `${baseSpec.hangHeight} m / ${baseManeuver.speed} m/s`, baseSpec, baseManeuver),
    make("higher", "抬高吊点 +4 m", `${higherSpec.hangHeight} m / ${baseManeuver.speed} m/s`, higherSpec, baseManeuver),
    make("lower", "降低吊点 −4 m", `${lowerSpec.hangHeight} m / ${baseManeuver.speed} m/s`, lowerSpec, baseManeuver),
    make("faster", "加快转弯 +4 m/s", `${baseSpec.hangHeight} m / ${baseManeuver.speed + 4} m/s`, baseSpec, { ...baseManeuver, speed: baseManeuver.speed + 4 }),
    make("slower", "放慢转弯 −4 m/s", `${baseSpec.hangHeight} m / ${Math.max(0, baseManeuver.speed - 4)} m/s`, baseSpec, { ...baseManeuver, speed: Math.max(0, baseManeuver.speed - 4) }),
  ];
  return { baseSpec, baseManeuver, duration, candidates, selected: "current" };
}

export function candidateById(state: CompareState, id: CandidateId): Candidate {
  return state.candidates.find((c) => c.id === id) ?? state.candidates[0];
}

/** 比较两个候选在“可行状态”上的差异，用于预监标注 */
export function diffCandidates(base: Candidate, other: Candidate) {
  const tensionDelta = other.evaluation.worstTension - base.evaluation.worstTension;
  const clarityDelta = other.evaluation.minReadability - base.evaluation.minReadability;
  return {
    feasibility: base.evaluation.feasible === other.evaluation.feasible ? "same" : other.evaluation.feasible ? "better" : "worse",
    tensionDelta,
    clarityDelta,
    clearanceDelta: other.evaluation.minClearance - base.evaluation.minClearance,
    firstFailure: other.evaluation.windows[0] ?? null,
  };
}
