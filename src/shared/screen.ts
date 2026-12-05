import type { Vec3 } from "./document";
export type { Vec3 };

/** 悬挂幕面吊装输入 */
export type ScreenSpec = {
  /** 幕面质量 kg */
  mass: number;
  /** 环境风速 m/s */
  windSpeed: number;
  /** 风向，度（0 = +x，90 = +y） */
  windDirection: number;
  /** 吊点（飞机机腹）高度 m */
  hangHeight: number;
  /** 单根吊线最短长度 m */
  lineMin: number;
  /** 单根吊线最长长度 m */
  lineMax: number;
  /** 允许的最小真实间距 m */
  clearance: number;
  /** 吊点所在的幕面列（0..8） */
  hookColumns: number[];
  /** 必须保住的可读灯格（0..31） */
  protectedCells: number[];
};

export type ScreenCell = { row: number; col: number; index: number };

export type ScreenCableState = {
  drone: number;
  column: number;
  rest: number;
  length: number;
  /** N */
  tension: number;
  slack: boolean;
  /** 相对公平份额的载荷倍数 */
  load: number;
  attach: Vec3;
  dronePos: Vec3;
};

export type AircraftPose = {
  index: number;
  position: Vec3;
  velocity: Vec3;
  speed: number;
  heading: number;
  pitch: number;
  bank: number;
  thrustRatio: number;
};

export type ScreenSample = {
  time: number;
  nodes: Vec3[];
  cables: ScreenCableState[];
  aircraft: AircraftPose[];
  minClearance: number;
  clearanceLabel: string;
  readability: number;
  illegible: number[];
  screenBottom: number;
  cells: { col: number; row: number; area: number; aspect: number; legible: boolean }[];
};

export type FailureKind = "slack" | "overload" | "contact" | "readability" | "setup";

export type FailureWindow = {
  kind: FailureKind;
  start: number;
  end: number;
  title: string;
  reason: string;
  detail: string;
  cables: number[];
  cells: number[];
  range: string;
};

export type ScreenEvaluation = {
  spec: ScreenSpec;
  maneuver: ManeuverSpec;
  duration: number;
  geometry: ScreenGeometry;
  samples: ScreenSample[];
  windows: FailureWindow[];
  feasible: boolean;
  worstTension: number;
  worstLoad: number;
  minClearance: number;
  minReadability: number;
  peakThrustRatio: number;
  slackCount: number;
  overloadCount: number;
  contactCount: number;
  readabilityCount: number;
};

export type ManeuverSpec = {
  /** 编队平飞速度 m/s */
  speed: number;
  /** 转弯半径 m */
  radius: number;
};

export type ScreenGeometry = {
  columns: number;
  rows: number;
  cellColumns: number;
  cellRows: number;
  width: number;
  height: number;
  attachColumns: number[];
  cableRest: number;
  requiredLine: number;
  topZ: number;
  bottomZ: number;
  lineClamped: boolean;
  lineTooLong: boolean;
  lineTooShort: boolean;
};
