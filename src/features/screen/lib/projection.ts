import type { Vec3 } from "../../../shared/screen";

/** 观众视角斜投影：+x 向右、+z 向上、+y 向观众（略放大） */
export function project(point: Vec3, top: boolean) {
  return top
    ? { x: 450 + point.x * 18, y: 300 + point.y * 18 }
    : { x: 450 + point.x * 22 + point.y * 4, y: 520 - point.z * 16 + point.y * 2 };
}

export function depthScale(point: Vec3, top: boolean) {
  return top ? 1 : 1 + point.y / 240;
}
