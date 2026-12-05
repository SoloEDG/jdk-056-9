import type { ScreenEvaluation } from "../../../shared/screen";

/**
 * 演出预览与下载的存档：同一份快照同时包含
 *  - 幕形（逐帧节点坐标与灯格可读性）
 *  - 吊线张力（长度、张力、载荷倍数、松弛标记）
 *  - 与它们对应的飞行姿态（机体位置、速度、航向、俯仰、侧倾、推力比）
 */
export function buildArchive(evaluation: ScreenEvaluation) {
  return {
    version: 1,
    units: "meters-seconds-newtons",
    generatedAt: new Date().toISOString(),
    spec: evaluation.spec,
    maneuver: evaluation.maneuver,
    geometry: evaluation.geometry,
    feasible: evaluation.feasible,
    summary: {
      worstTension: evaluation.worstTension,
      worstLoad: evaluation.worstLoad,
      minClearance: evaluation.minClearance,
      minReadability: evaluation.minReadability,
      peakThrustRatio: evaluation.peakThrustRatio,
    },
    windows: evaluation.windows,
    frames: evaluation.samples.map((sample) => ({
      time: sample.time,
      screen: {
        nodes: sample.nodes,
        bottom: sample.screenBottom,
        readability: sample.readability,
        illegible: sample.illegible,
      },
      cables: sample.cables.map((cable) => ({
        drone: cable.drone + 1,
        column: cable.column,
        rest: cable.rest,
        length: cable.length,
        tension: cable.tension,
        load: cable.load,
        slack: cable.slack,
        attach: cable.attach,
      })),
      flight: sample.aircraft.map((plane) => ({
        drone: plane.index + 1,
        position: plane.position,
        velocity: plane.velocity,
        speed: plane.speed,
        headingDeg: plane.heading,
        pitchDeg: plane.pitch,
        bankDeg: plane.bank,
        thrustRatio: plane.thrustRatio,
      })),
      clearance: { min: sample.minClearance, label: sample.clearanceLabel },
    })),
  };
}

export function downloadArchive(evaluation: ScreenEvaluation) {
  const blob = new Blob([JSON.stringify(buildArchive(evaluation), null, 2)], { type: "application/json" });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = "suspended-screen-show.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
