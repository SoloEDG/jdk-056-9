import type { ScreenCell, ScreenGeometry, ScreenSpec, Vec3 } from "../../../shared/screen";

/** 幕面网格：9×5 个节点，8×4 个可读灯格 */
export const NODE_COLUMNS = 9;
export const NODE_ROWS = 5;
export const CELL_COLUMNS = NODE_COLUMNS - 1;
export const CELL_ROWS = NODE_ROWS - 1;
export const SCREEN_WIDTH = 9;
export const SCREEN_HEIGHT = 5;
/** 幕面顶端的设计高度 */
export const SCREEN_TOP = 14;
/** 相邻灯格在幕面上的标称尺寸 */
export const CELL_W = SCREEN_WIDTH / (NODE_COLUMNS - 1);
export const CELL_H = SCREEN_HEIGHT / (NODE_ROWS - 1);

export const DEFAULT_SPEC: ScreenSpec = {
  mass: 80,
  windSpeed: 4,
  windDirection: 90,
  hangHeight: 24,
  lineMin: 6,
  lineMax: 16,
  clearance: 2.0,
  hookColumns: [1, 3, 5, 7],
  protectedCells: [],
};

export const HOOK_OPTIONS = [
  { key: "two", label: "双机吊装", columns: [2, 6] },
  { key: "three", label: "三机吊装", columns: [1, 4, 7] },
  { key: "four", label: "四机吊装", columns: [1, 3, 5, 7] },
  { key: "five", label: "五机吊装", columns: [0, 2, 4, 6, 8] },
] as const;

export type HookKey = (typeof HOOK_OPTIONS)[number]["key"];

export function hookKeyFor(columns: number[]): HookKey {
  const sorted = [...columns].sort((a, b) => a - b).join(",");
  return ((HOOK_OPTIONS.find((o) => o.columns.join(",") === sorted)?.key) ?? "four") as HookKey;
}

export function nodeX(col: number) {
  return (col / (NODE_COLUMNS - 1) - 0.5) * SCREEN_WIDTH;
}

export function nodeZ(row: number) {
  return SCREEN_TOP - (row / (NODE_ROWS - 1)) * SCREEN_HEIGHT;
}

export function cellCenter(row: number, col: number) {
  return {
    x: (nodeX(col) + nodeX(col + 1)) / 2,
    y: 0,
    z: (nodeZ(row) + nodeZ(row + 1)) / 2,
  };
}

export const cellIndex = (row: number, col: number) => row * CELL_COLUMNS + col;
export const cellFromIndex = (index: number): ScreenCell => ({
  row: Math.floor(index / CELL_COLUMNS),
  col: index % CELL_COLUMNS,
  index,
});

/** 灯纹模板：使用灯格索引 row*8+col */
export const READABLE_PATTERNS = {
  eyes: {
    key: "eyes",
    label: "中央双目",
    cells: [
      cellIndex(1, 1), cellIndex(1, 2), cellIndex(2, 1), cellIndex(2, 2),
      cellIndex(1, 5), cellIndex(1, 6), cellIndex(2, 5), cellIndex(2, 6),
    ],
  },
  cross: {
    key: "cross",
    label: "十字准星",
    cells: [
      cellIndex(0, 3), cellIndex(0, 4),
      cellIndex(1, 2), cellIndex(1, 3), cellIndex(1, 4), cellIndex(1, 5),
      cellIndex(2, 3), cellIndex(2, 4),
      cellIndex(3, 3), cellIndex(3, 4),
    ],
  },
  wave: {
    key: "wave",
    label: "横向光潮",
    cells: [
      cellIndex(1, 0), cellIndex(1, 1), cellIndex(2, 2), cellIndex(2, 3),
      cellIndex(1, 4), cellIndex(1, 5), cellIndex(2, 6), cellIndex(2, 7),
    ],
  },
} as const;

export type PatternKey = keyof typeof READABLE_PATTERNS;

export function patternCells(key: PatternKey): number[] {
  return [...new Set(READABLE_PATTERNS[key].cells as readonly number[])];
}

export function defaultSpecForHooks(columns: number[]): ScreenSpec {
  return { ...DEFAULT_SPEC, hookColumns: columns };
}

/** 只含几何、与仿真无关的幕面定义 */
export function buildGeometry(spec: ScreenSpec): ScreenGeometry {
  const attachColumns = [...spec.hookColumns].sort((a, b) => a - b);
  const required = spec.hangHeight - SCREEN_TOP;
  const rest = Math.min(spec.lineMax, Math.max(spec.lineMin, required));
  return {
    columns: NODE_COLUMNS,
    rows: NODE_ROWS,
    cellColumns: CELL_COLUMNS,
    cellRows: CELL_ROWS,
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
    attachColumns,
    cableRest: rest,
    requiredLine: required,
    topZ: SCREEN_TOP,
    bottomZ: SCREEN_TOP - SCREEN_HEIGHT,
    lineClamped: Math.abs(rest - required) > 0.001,
    lineTooLong: required > spec.lineMax + 0.001,
    lineTooShort: required < spec.lineMin - 0.001,
  };
}

export type ScreenRigDefinition = {
  geometry: ScreenGeometry;
  nominal: { x: number; y: number; z: number }[];
  hookColumns: number[];
};

export function buildRig(spec: ScreenSpec): ScreenRigDefinition {
  const geometry = buildGeometry(spec);
  const nominal: { x: number; y: number; z: number }[] = [];
  for (let row = 0; row < NODE_ROWS; row++)
    for (let col = 0; col < NODE_COLUMNS; col++)
      nominal.push({ x: nodeX(col), y: 0, z: nodeZ(row) });
  return { geometry, nominal: nominal as Vec3[], hookColumns: geometry.attachColumns };
}
