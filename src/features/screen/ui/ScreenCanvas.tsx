import { useEffect, useRef } from "react";
import type { ScreenEvaluation, ScreenSample } from "../../../shared/screen";
import { CELL_COLUMNS } from "../model/rig";
import { project } from "../lib/projection";

/** 读取当前样本并绘制幕面网格、吊线、飞机与间距标注 */
export function ScreenCanvas({
  evaluation,
  sample,
  top,
  highlightClearance,
  highlightCells,
}: {
  evaluation: ScreenEvaluation;
  sample: ScreenSample;
  top: boolean;
  highlightClearance: boolean;
  highlightCells: number[];
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    canvas.width = 900;
    canvas.height = 600;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#0a1122";
    context.fillRect(0, 0, 900, 600);
    // 星点
    for (let star = 0; star < 110; star++) {
      context.fillStyle = "rgba(190,208,255,.25)";
      context.fillRect((star * 131.7) % 900, (star * 71.3) % 420, 1, 1);
    }
    // 地面
    context.strokeStyle = "rgba(80,110,160,.5)";
    context.beginPath();
    const g1 = project({ x: -30, y: 0, z: 0 }, top);
    const g2 = project({ x: 30, y: 0, z: 0 }, top);
    context.moveTo(g1.x, g1.y);
    context.lineTo(g2.x, g2.y);
    context.stroke();

    const nodes = sample.nodes;
    const idx = (col: number, row: number) => row * 9 + col;
    const protectedSet = new Set(evaluation.spec.protectedCells);

    // 灯格
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < 8; col++) {
        const cell = sample.cells.find((c) => c.row === row && c.col === col)!;
        const index = row * CELL_COLUMNS + col;
        const a = nodes[idx(col, row)];
        const b = nodes[idx(col + 1, row)];
        const c = nodes[idx(col + 1, row + 1)];
        const d = nodes[idx(col, row + 1)];
        const pa = project(a, top);
        const pb = project(b, top);
        const pc = project(c, top);
        const pd = project(d, top);
        if (!cell.legible) {
          context.fillStyle = "rgba(255,120,120,.16)";
          context.beginPath();
          context.moveTo(pa.x, pa.y);
          context.lineTo(pb.x, pb.y);
          context.lineTo(pc.x, pc.y);
          context.lineTo(pd.x, pd.y);
          context.closePath();
          context.fill();
        }
        const isProtected = protectedSet.has(index);
        if (isProtected && cell.legible) {
          context.strokeStyle = "rgba(150,255,220,.75)";
          context.lineWidth = 1.4;
          context.beginPath();
          context.moveTo(pa.x, pa.y);
          context.lineTo(pb.x, pb.y);
          context.lineTo(pc.x, pc.y);
          context.lineTo(pd.x, pd.y);
          context.closePath();
          context.stroke();
        }
      }
    // 网格线
    context.strokeStyle = "rgba(130,160,230,.35)";
    context.lineWidth = 1;
    for (let row = 0; row < 5; row++) {
      context.beginPath();
      for (let col = 0; col < 9; col++) {
        const p = project(nodes[idx(col, row)], top);
        if (col === 0) context.moveTo(p.x, p.y);
        else context.lineTo(p.x, p.y);
      }
      context.stroke();
    }
    for (let col = 0; col < 9; col++) {
      context.beginPath();
      for (let row = 0; row < 5; row++) {
        const p = project(nodes[idx(col, row)], top);
        if (row === 0) context.moveTo(p.x, p.y);
        else context.lineTo(p.x, p.y);
      }
      context.stroke();
    }
    // 吊线与飞机
    sample.cables.forEach((cable, ci) => {
      const pa = project(cable.attach, top);
      const ph = project(cable.dronePos, top);
      const slack = cable.slack;
      context.strokeStyle = slack ? "rgba(255,180,120,.55)" : "rgba(210,225,255,.7)";
      context.lineWidth = slack ? 1 : 1.6;
      context.setLineDash(slack ? [4, 4] : []);
      context.beginPath();
      context.moveTo(ph.x, ph.y);
      context.lineTo(pa.x, pa.y);
      context.stroke();
      context.setLineDash([]);
      // 飞机
      context.fillStyle = slack ? "#ffb078" : "#bfe3ff";
      context.beginPath();
      context.arc(ph.x, ph.y, 4, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = "rgba(255,255,255,.15)";
      context.beginPath();
      context.arc(ph.x, ph.y, 9, 0, Math.PI * 2);
      context.stroke();
      // 张力标签
      context.fillStyle = slack ? "rgba(255,180,120,.9)" : "rgba(190,215,255,.85)";
      context.font = "10px ui-monospace, monospace";
      context.fillText(`#${ci + 1} ${slack ? "松弛" : (cable.load * 100).toFixed(0) + "%"}`, ph.x + 8, ph.y - 8);
    });
    // 间距标注
    if (highlightClearance) {
      context.strokeStyle = "rgba(255,140,140,.9)";
      context.setLineDash([3, 3]);
      context.beginPath();
      const p = project({ x: 0, y: 0, z: 0 }, top);
      void p;
      context.stroke();
      context.setLineDash([]);
      const label = sample.clearanceLabel;
      if (label) {
        const anchor = project({ x: 0, y: 0, z: 0 }, top);
        context.fillStyle = "rgba(255,160,150,.95)";
        context.font = "12px ui-monospace, monospace";
        context.fillText(`${label} · ${sample.minClearance.toFixed(1)} m`, 24, 30);
        void anchor;
      }
    }
    // 高亮灯纹
    if (highlightCells.length) {
      context.fillStyle = "rgba(255,240,160,.95)";
      context.font = "11px ui-monospace, monospace";
      context.fillText(`保住灯格：${highlightCells.map((v) => `#${v + 1}`).join(" ")}`, 24, 550);
    }
    // 幕面底高
    context.fillStyle = "rgba(170,190,230,.8)";
    context.font = "11px ui-monospace, monospace";
    context.fillText(`底边 ${sample.screenBottom.toFixed(1)} m`, 800, 576);
  }, [evaluation, sample, top, highlightClearance, highlightCells]);
  return <canvas ref={ref} aria-label="悬挂幕面演出预览" />;
}
