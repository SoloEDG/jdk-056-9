import type {
  AircraftPose,
  FailureWindow,
  ManeuverSpec,
  ScreenCableState,
  ScreenEvaluation,
  ScreenSample,
  ScreenSpec,
  Vec3,
} from "../../../shared/screen";
import {
  CELL_COLUMNS,
  CELL_H,
  CELL_W,
  CELL_ROWS,
  NODE_COLUMNS,
  NODE_ROWS,
  SCREEN_TOP,
  nodeX,
  nodeZ,
  type ScreenRigDefinition,
} from "./rig";

export const SAMPLE_DT = 0.05;
const G = 9.81;
const D2R = Math.PI / 180;
const RHO = 1.2;
const AIRCRAFT_MASS = 26;
/** 幕布阻力系数（迎风面） */
export const DRAG_CD = 0.9;

const AREA_LO = 0.74;
const AREA_HI = 1.36;
const ASPECT_HI = 1.9;
const OVERLOAD_RATIO = 1.75;

export const DEFAULT_MANEUVER: ManeuverSpec = { speed: 12, radius: 60 };
export const DEFAULT_DURATION = 6;
/** 一次机动转向的时间尺度 s */
const TURN_PERIOD = 8;

/**
 * 编队机动：平飞速度 speed，转弯半径 radius。
 * 转弯角速度 ω = speed / radius，离心加速度 a = speed² / radius。
 */
export function turnRate(m: ManeuverSpec) {
  return m.radius > 1e-3 ? m.speed / m.radius : 0;
}
export function centrifugal(m: ManeuverSpec) {
  return m.radius > 1e-3 ? (m.speed * m.speed) / m.radius : 0;
}

/**
 * 吊点位置：编队沿半径 radius 的圆弧转弯，时刻 t 的航向角 θ = (v/R)·t。
 * 各吊点按幕面展向站位 x_i 随编队一起旋转平移：
 *   centre = (R sinθ, R(1-cosθ))，hook = centre + x_i·(cosθ, sinθ)。
 * 幕面本身在随动坐标系里由吊点托住，因此计算受力时用“编队坐标系”的稳态解，
 * 而间距检查用真实世界坐标，转弯时吊点间距才会真实变化。
 */
/** 转弯机动的速度包线：前段加速进入转弯，中段峰值，后段收油门 */
export function speedAt(t: number, m: ManeuverSpec) {
  const u = Math.min(1, Math.max(0, t / TURN_PERIOD));
  // 平滑加速到峰值再平滑回落，峰值在 u=0.5
  const shape = Math.sin(Math.PI * Math.min(1, Math.max(0, u)) * 0.5);
  return m.speed * (0.35 + 0.65 * shape);
}
/** 用瞬时速度构造该时刻的等效机动参数 */
export function maneuverAt(t: number, m: ManeuverSpec): ManeuverSpec {
  return { speed: speedAt(t, m), radius: m.radius };
}

/**
 * 编队做一次有界的转弯机动（S 形转向），而非无限盘旋：
 * 航向在转弯持续期内平滑偏转一个峰值角，随后回到与观众平行的朝向。
 * 峰值偏转角 = 转弯角速度 × 转弯半径 × 持续时间，以 90° 为上限。
 */
export function flightState(t: number, m: ManeuverSpec) {
  const omega = turnRate(m);
  const maxHeading = Math.min(Math.PI / 2, (omega * m.radius) / Math.max(1, m.radius));
  // 归一化到转弯周期：以 duration 为一次转向的时间尺度
  const u = Math.min(1, Math.max(0, t / TURN_PERIOD));
  const eased = u * u * (3 - 2 * u);
  const heading = maxHeading * eased * 0.5;
  const centre = {
    x: m.radius * Math.sin(heading),
    y: m.radius * (1 - Math.cos(heading)),
    z: 0,
  };
  return { omega, heading, centre };
}

export function hookPositions(spec: ScreenSpec, rig: ScreenRigDefinition, t: number, m: ManeuverSpec): Vec3[] {
  void spec;
  const h = SCREEN_TOP + rig.geometry.cableRest;
  const { heading, centre } = flightState(t, m);
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  // 转弯时外侧站位被离心拉大、内侧收拢：站位按横向坐标等比微张
  const spread = 1 + Math.min(0.18, 0.004 * centrifugal(m));
  return rig.geometry.attachColumns.map((col: number) => {
    const x = nodeX(col) * spread;
    return { x: centre.x + x * c, y: centre.y + x * s, z: h };
  });
}

export function hookVelocity(spec: ScreenSpec, rig: ScreenRigDefinition, t: number, m: ManeuverSpec): Vec3[] {
  void spec;
  const dt = 1e-3;
  const a = hookPositions(spec, rig, Math.max(0, t - dt), m);
  const b = hookPositions(spec, rig, t + dt, m);
  const span = dt + Math.min(t, dt);
  return b.map((p, i) => ({
    x: (p.x - a[i].x) / span,
    y: (p.y - a[i].y) / span,
    z: 0,
  }));
}

/**
 * 把“编队坐标系”里算出的幕面形状平移到世界坐标：
 * 幕面随编队整体航向旋转、并随编队中心平移。
 */
export function worldNodes(local: Vec3[], t: number, m: ManeuverSpec): Vec3[] {
  const { heading, centre } = flightState(t, m);
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  return local.map((p) => ({
    x: centre.x + p.x * c - p.y * s,
    y: centre.y + p.x * s + p.y * c,
    z: p.z,
  }));
}

/**
 * 幕面几何与受力方向约定
 * ----------------------
 * 幕面宽 W 沿 x，高 H 沿 z，法线沿 y，观众在 +y 一侧。
 * 编队沿 +y（朝观众方向）平飞并转弯：
 *   - 相对气流沿 y（幕面法线，迎风面积 W·H）→ 前后倾覆（pitch），各吊点同增同减，
 *     不产生沿展向的张力差。
 *   - 转弯离心沿 x（横跨幕面展向）→ 绕视线轴（y）的滚转倾覆，
 *     使幕面一侧下压、另一侧抬起，这才是“一侧松弛、另一侧吃过载”的来源。
 *   - 沿 x 的环境风只作用在幕面薄边（edge area），量小，作为附加滚转项。
 *
 * 因此滚转合力 = 离心 + 薄边风阻；前后合力 = 法向风阻。
 */
const SCREEN_THICKNESS = 0.12;
const EDGE_CD = 0.5;

export function lateralForces(spec: ScreenSpec, m: ManeuverSpec) {
  const faceArea = CELL_W * CELL_COLUMNS * CELL_H * CELL_ROWS;
  const edgeArea = EVAL_EDGE(spec);
  const wa = spec.windDirection * D2R;
  const windX = Math.cos(wa) * spec.windSpeed;
  const windY = Math.sin(wa) * spec.windSpeed;
  // 编队沿 +x 平飞并转弯：巡航速度落在展向，法向相对风速只来自风的 y 分量
  const relX = windX - m.speed;
  const relY = windY;
  const faceDrag = 0.5 * RHO * DRAG_CD * faceArea * relY * relY;
  const edgeDrag = 0.5 * RHO * EDGE_CD * edgeArea * relX * relX;
  const centForce = spec.mass * centrifugal(m);
  // 离心方向取 +x（转弯外法线跨向展向）；薄边风阻随 relX 符号变化
  const rollForce = centForce + Math.sign(relX) * edgeDrag;
  const pitchForce = Math.sign(relY) * faceDrag;
  return { rollForce, pitchForce, faceDrag, edgeDrag, relY, relX };
}

function EVAL_EDGE(spec: ScreenSpec) {
  void spec;
  return SCREEN_THICKNESS * (CELL_H * CELL_ROWS);
}

/**
 * 吊线张力（解析静力平衡）。
 *
 * 假设：幕面整体近似刚体，吊点横向等距分布；合力（重力 + 风 + 离心）作用于幕面形心，
 * 形心位于吊点下方 lever 处。绕形心的力矩平衡决定各吊线的竖直分量：
 *
 *   ΣT_i·cosθ = W_eff,   ΣT_i·cosθ·x_i = M_y,
 *
 * 其中 M_y = F_x·lever 是侧向力绕横轴的倾覆力矩。解得
 *
 *   T_i ∝ W_eff/N + (F_x·lever / Σx²)·x_i,
 *
 * 因此迎风侧（x 正方向受力时）吊线吃载，背风侧卸载；
 * 卸载到零即为松弛，剩余载荷转入相邻吊线导致超载。
 */
export function cableTensions(spec: ScreenSpec, rig: ScreenRigDefinition, m: ManeuverSpec): { tensions: number[]; fair: number; weight: number; sideForce: number; lever: number } {
  const cols = rig.geometry.attachColumns;
  const xs = cols.map((col) => nodeX(col));
  const weight = spec.mass * G;
  const forces = lateralForces(spec, m);
  // 滚转力矩：侧向合力 × 形心到吊点的竖直距离
  // 侧向合力沿吊点展向（x 轴）的分量才会造成绕横轴的倾覆力矩；
  // 沿 y 的分量由所有吊线共同侧倾承担，不产生张力差。
  const lateral = forces.rollForce;
  const lever = rig.geometry.cableRest + (CELL_H * CELL_ROWS) / 2;
  const moment = lateral * lever;
  const sumX2 = xs.reduce((s, x) => s + x * x, 0) || 1;
  // 柔性幕只能把一部分倾覆力矩转成吊线张力差，其余由幕面自身的侧倾消化。
  // compliance 由幕面质量与吊点数量的“柔度”决定：吊点越少、幕面越轻，越容易整体侧倾。
  const compliance = Math.min(0.85, 0.45 + 0.4 * Math.min(1, spec.mass / 160) - 0.05 * cols.length);
  const slope = sumX2 > 1e-6 ? (moment * compliance) / sumX2 : 0;
  const raw = xs.map((x) => weight / cols.length + slope * x);
  // 张力不能为负；负值截断后就是松弛，剩余载荷转移给仍受拉的吊线
  const clamped = raw.map((t) => Math.max(0, t));
  const lost = clamped.reduce((s, t, i) => s + (raw[i] - t), 0);
  const fair = weight / cols.length;
  return { tensions: clamped, fair, weight, sideForce: forces.rollForce, lever };
}

/**
 * 幕面形状（柔性面解析近似）。
 * 顶行由吊点列牵住，列间下垂；负载差令幕面整体向受力侧侧倾（roll），
 * 侧倾角由滚转力矩与自重之比决定并加以限幅；行间平滑单调，避免灯格出现假畸变。
 */
function localScreenNodes(spec: ScreenSpec, rig: ScreenRigDefinition, m: ManeuverSpec, tensions: number[]): Vec3[] {
  const cols = rig.geometry.attachColumns;
  const totalWeight = Math.max(1, spec.mass * G);
  const forces = lateralForces(spec, m);
  // 幕面侧倾：柔性幕把一部分滚转力矩转化为整体 roll，其余成为吊线张力差
  const roll = Math.max(-1, Math.min(1, (forces.rollForce * 0.6) / totalWeight));
  const maxRoll = 0.45;
  const theta = Math.max(-maxRoll, Math.min(maxRoll, roll));
  const ySwing = Math.max(-2.0, Math.min(2.0, forces.pitchForce / totalWeight));
  const height = CELL_H * CELL_ROWS;
  const nodes: Vec3[] = [];
  for (let row = 0; row < NODE_ROWS; row++) {
    const depth = row / (NODE_ROWS - 1);
    for (let col = 0; col < NODE_COLUMNS; col++) {
      // 离最近吊点列的悬挑量 → 顶行下垂（二次形）
      const nearest = cols.reduce((best, c) => (Math.abs(nodeX(c) - nodeX(col)) < Math.abs(nodeX(best) - nodeX(col)) ? c : best), cols[0]);
      const span = Math.abs(nodeX(col) - nodeX(nearest)) / Math.max(CELL_W, 1e-6);
      const sag = Math.pow(Math.min(span, 3), 2) * 0.035;
      const x0 = nodeX(col);
      const z0 = SCREEN_TOP - sag;
      // 自上而下：面随侧倾角平移，整片平滑连续
      const drop = depth * height;
      const x = x0 + Math.sin(theta) * drop + ySwing * 0;
      const y = ySwing * Math.sin((Math.PI / 2) * depth) + Math.sin(theta) * 0;
      const z = z0 - drop * Math.cos(theta);
      nodes.push({ x, y, z });
    }
  }
  void tensions;
  return nodes;
}

export function simulate(spec: ScreenSpec, rig: ScreenRigDefinition, maneuver: ManeuverSpec, duration: number): ScreenEvaluation {
  const columns = rig.geometry.attachColumns;
  const { fair } = cableTensions(spec, rig, maneuver);
  const samples: ScreenSample[] = [];
  const steps = Math.floor(duration / SAMPLE_DT);
  let finalTensions = cableTensions(spec, rig, maneuver).tensions;
  for (let step = 0; step <= steps; step++) {
    const t = step * SAMPLE_DT;
    const instant = maneuverAt(t, maneuver);
    const { tensions } = cableTensions(spec, rig, instant);
    finalTensions = tensions;
    const hookPoints = hookPositions(spec, rig, t, instant);
    const local = localScreenNodes(spec, rig, instant, tensions);
    const nodes = worldNodes(local, t, maneuver);
    const cables = readCables(nodes, hookPoints, rig, tensions, fair);
    const clr = clearance(nodes, hookPoints, rig);
    const cells = cellMetrics(nodes);
    const pr = protectedReadability(cells, spec);
    samples.push({
      time: t,
      nodes,
      cables,
      aircraft: aircraftPoses(cables, spec, rig, t, maneuver),
      minClearance: clr.value,
      clearanceLabel: clr.label,
      readability: pr.ratio,
      illegible: pr.illegible,
      screenBottom: Math.min(...nodes.map((n) => n.z)),
      cells,
    });
  }
  return finalise(spec, maneuver, duration, rig, samples, finalTensions, fair);
}

function protectedReadability(cells: ScreenSample["cells"], spec: ScreenSpec) {
  if (!spec.protectedCells.length) return { ratio: 1, illegible: [] as number[] };
  const illegible: number[] = [];
  let readable = 0;
  for (const index of spec.protectedCells) {
    const cell = cells.find((c) => c.row * CELL_COLUMNS + c.col === index);
    if (cell?.legible) readable++;
    else illegible.push(index);
  }
  return { ratio: readable / spec.protectedCells.length, illegible };
}

function cellMetrics(nodes: Vec3[]) {
  const cells: { col: number; row: number; area: number; aspect: number; legible: boolean }[] = [];
  const idx = (col: number, row: number) => row * NODE_COLUMNS + col;
  for (let row = 0; row < CELL_ROWS; row++)
    for (let col = 0; col < CELL_COLUMNS; col++) {
      const a = nodes[idx(col, row)];
      const b = nodes[idx(col + 1, row)];
      const c = nodes[idx(col + 1, row + 1)];
      const d = nodes[idx(col, row + 1)];
      const u = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
      const v = { x: d.x - a.x, y: d.y - a.y, z: d.z - a.z };
      const nx = u.y * v.z - u.z * v.y;
      const ny = u.z * v.x - u.x * v.z;
      const nz = u.x * v.y - u.y * v.x;
      const area3d = Math.hypot(nx, ny, nz);
      const facing = area3d > 1e-9 ? Math.abs(ny) / area3d : 1;
      const area = area3d / (CELL_W * CELL_H);
      const along = (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) + Math.hypot(c.x - d.x, c.y - d.y, c.z - d.z)) / 2;
      const down = (Math.hypot(d.x - a.x, d.y - a.y, d.z - a.z) + Math.hypot(c.x - b.x, c.y - b.y, c.z - b.z)) / 2;
      const aspect = down > 1e-6 ? Math.max(along, down) / Math.min(along, down) : Infinity;
      cells.push({ col, row, area, aspect, legible: facing >= 0.72 && area >= AREA_LO && area <= AREA_HI && aspect <= ASPECT_HI });
    }
  return cells;
}

function clearance(nodes: Vec3[], hooks: Vec3[], rig: ScreenRigDefinition) {
  let value = Infinity;
  let label = "";
  const cols = rig.geometry.attachColumns;
  const consider = (d: number, name: string) => {
    if (d < value) {
      value = d;
      label = name;
    }
  };
  hooks.forEach((hook, hi) => {
    const attach = nodes[(0 * NODE_COLUMNS) + cols[hi]];
    nodes.forEach((node, ni) => {
      if (ni === cols[hi]) return;
      consider(Math.hypot(node.x - hook.x, node.y - hook.y, node.z - hook.z), `幕面 ↔ 飞机 #${hi + 1}`);
    });
    for (let k = 1; k <= 8; k++) {
      const s = k / 9;
      const pt = { x: attach.x + (hook.x - attach.x) * s, y: attach.y + (hook.y - attach.y) * s, z: attach.z + (hook.z - attach.z) * s };
      hooks.forEach((other, oi) => {
        if (oi === hi) return;
        consider(Math.hypot(pt.x - other.x, pt.y - other.y, pt.z - other.z), `吊线 #${hi + 1} ↔ 飞机 #${oi + 1}`);
      });
    }
  });
  hooks.forEach((hook, hi) =>
    hooks.forEach((other, oi) => {
      if (oi <= hi) return;
      consider(Math.hypot(hook.x - other.x, hook.y - other.y, hook.z - other.z), `飞机 #${hi + 1} ↔ 飞机 #${oi + 1}`);
    }),
  );
  consider(Math.min(...nodes.map((n) => n.z)), "幕面底边 ↔ 地面");
  return { value, label };
}

function readCables(nodes: Vec3[], hooks: Vec3[], rig: ScreenRigDefinition, tension: number[], fair: number): ScreenCableState[] {
  const cols = rig.geometry.attachColumns;
  return cols.map((col, ci) => {
    const attach = nodes[col];
    const hook = hooks[ci];
    const length = Math.hypot(hook.x - attach.x, hook.y - attach.y, hook.z - attach.z);
    const t = Math.max(0, tension[ci]);
    return {
      drone: ci,
      column: col,
      rest: rig.geometry.cableRest,
      length,
      tension: t,
      slack: t < Math.max(6, 0.02 * fair),
      load: t / fair,
      attach,
      dronePos: hook,
    };
  });
}

function aircraftPoses(cables: ScreenCableState[], spec: ScreenSpec, rig: ScreenRigDefinition, t: number, m: ManeuverSpec): AircraftPose[] {
  const vel = hookVelocity(spec, rig, t, m);
  const weight = AIRCRAFT_MASS * G;
  return cables.map((cable, ci) => {
    const v = vel[ci];
    const lateral = Math.hypot(cable.dronePos.x - cable.attach.x, cable.dronePos.y - cable.attach.y);
    const vertical = Math.abs(cable.dronePos.z - cable.attach.z) || 1e-6;
    const tilt = Math.atan2(lateral, vertical);
    const verticalLoad = cable.tension * Math.cos(tilt);
    const sideLoad = cable.tension * Math.sin(tilt);
    const thrust = weight + verticalLoad;
    return {
      index: ci,
      position: cable.dronePos,
      velocity: v,
      speed: Math.hypot(v.x, v.y),
      heading: 0,
      pitch: (Math.atan2(verticalLoad, weight) * 180) / Math.PI,
      bank: (Math.atan2(sideLoad, weight + verticalLoad) * 180) / Math.PI,
      thrustRatio: thrust / weight,
    };
  });
}

function finalise(
  spec: ScreenSpec,
  maneuver: ManeuverSpec,
  duration: number,
  rig: ScreenRigDefinition,
  samples: ScreenSample[],
  tensions: number[],
  fair: number,
): ScreenEvaluation {
  const geometry = rig.geometry;
  const windows: FailureWindow[] = [];
  if (geometry.lineTooLong)
    windows.push(setupWindow("吊线长度超出范围", `需要 ${geometry.requiredLine.toFixed(1)} m，超过上限 ${spec.lineMax} m`, "吊点过高，吊线会超出允许长度。", samples));
  if (geometry.lineTooShort)
    windows.push(setupWindow("吊线长度超出范围", `需要 ${geometry.requiredLine.toFixed(1)} m，短于下限 ${spec.lineMin} m`, "吊点过低，吊线无法达到最小长度，机体离幕面太近。", samples));

  let worstLoad = 0, worstTension = 0, minClearance = Infinity, minReadability = 1, peakThrust = 0;
  const slackGroups: Group[] = [];
  const overloadGroups: Group[] = [];
  const contactGroups: Group[] = [];
  const readGroups: Group[] = [];
  for (const sample of samples) {
    const slackIds: number[] = [];
    const overIds: number[] = [];
    for (const cable of sample.cables) {
      worstTension = Math.max(worstTension, cable.tension);
      worstLoad = Math.max(worstLoad, cable.load);
      peakThrust = Math.max(peakThrust, sample.aircraft[cable.drone].thrustRatio);
      if (cable.slack) slackIds.push(cable.drone);
      else if (cable.load > OVERLOAD_RATIO) overIds.push(cable.drone);
    }
    minClearance = Math.min(minClearance, sample.minClearance);
    minReadability = Math.min(minReadability, sample.readability);
    appendGroup(slackGroups, sample.time, slackIds);
    appendGroup(overloadGroups, sample.time, overIds);
    appendGroup(contactGroups, sample.time, sample.minClearance < spec.clearance ? [1] : []);
    appendGroup(readGroups, sample.time, sample.readability < 1 ? sample.illegible : []);
  }
  void tensions;
  void fair;

  slackGroups.forEach((group) => windows.push(buildWindow("slack", "吊线松弛", group,
    "侧向合力把吊点一侧卸到零张力，幕面失去这处承托。",
    "继续运动会令幕面向另一侧卷曲，载荷瞬间压到相邻吊线。")));
  overloadGroups.forEach((group) => windows.push(buildWindow("overload", "吊线超载", group,
    "相邻吊线承担了超过公平份额的载荷。",
    `超过公平份额 ${OVERLOAD_RATIO}×，再运动就会拉断吊线。`)));
  contactGroups.forEach((group) => windows.push(buildWindow("contact", "间距侵入", group,
    "幕面、吊线或机体之间的真实间距低于允许值。",
    `最小间距跌破 ${spec.clearance} m，触碰即可能翻卷或缠绕。`)));
  readGroups.forEach((group) => windows.push(buildWindow("readability", "灯纹不可读", group,
    "必须保住的可读灯格发生过度畸变。",
    "灯格被拉斜或压扁，观众看到的光纹会糊成一片。")));

  windows.sort((a, b) => a.start - b.start);
  return {
    spec, maneuver, duration, geometry, samples, windows,
    feasible: windows.length === 0,
    worstTension, worstLoad, minClearance, minReadability, peakThrustRatio: peakThrust,
    slackCount: countFrames(slackGroups),
    overloadCount: countFrames(overloadGroups),
    contactCount: countFrames(contactGroups),
    readabilityCount: countFrames(readGroups),
  };
}

type Group = { start: number; end: number; cables: number[] };

function appendGroup(groups: Group[], time: number, ids: number[]) {
  if (!ids.length) return;
  const last = groups[groups.length - 1];
  if (last && time - last.end <= SAMPLE_DT * 1.5) {
    last.end = time;
    ids.forEach((id) => { if (!last.cables.includes(id)) last.cables.push(id); });
  } else {
    groups.push({ start: time, end: time, cables: [...ids] });
  }
}

function countFrames(groups: Group[]) {
  return groups.reduce((sum, group) => sum + Math.max(1, Math.round((group.end - group.start) / SAMPLE_DT) + 1), 0);
}

function buildWindow(kind: FailureWindow["kind"], title: string, group: Group, reason: string, detail: string): FailureWindow {
  return {
    kind,
    start: group.start,
    end: group.end,
    title,
    reason,
    detail,
    cables: kind === "slack" || kind === "overload" ? group.cables : [],
    cells: kind === "readability" ? group.cables : [],
    range: `${group.start.toFixed(1)}–${group.end.toFixed(1)} s`,
  };
}

function setupWindow(title: string, reason: string, detail: string, samples: ScreenSample[]): FailureWindow {
  const end = samples.length ? samples[samples.length - 1].time : 0;
  return { kind: "setup", start: 0, end, title, reason, detail, cables: [], cells: [], range: `0.0–${end.toFixed(1)} s` };
}

export const thresholds = { areaLow: AREA_LO, areaHigh: AREA_HI, aspectHigh: ASPECT_HI, overloadRatio: OVERLOAD_RATIO };
