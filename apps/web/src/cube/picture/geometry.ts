import type { Normal } from "../view/types";

/**
 * 그림 큐브 무늬의 방향 계산(three.js 없이). 3D 장면·거울 판·정지 그림이 함께 쓴다.
 *
 * 스티커 자리의 기준 「위」는 엔진 `FACE_UPS`와 같다: 윗면(+y)은 뒤(-z), 아랫면(-y)은 앞(+z), 옆 네 면은 위(+y).
 * 스티커의 `twist`(엔진 상태의 값)는 그 기준에서 바깥에서 볼 때 시계 반대 방향으로 90° 돈 횟수다.
 */

export type Vec3 = readonly [number, number, number];

const NORMAL_VEC: Record<Normal, Vec3> = {
  "+x": [1, 0, 0],
  "-x": [-1, 0, 0],
  "+y": [0, 1, 0],
  "-y": [0, -1, 0],
  "+z": [0, 0, 1],
  "-z": [0, 0, -1],
};

/** 자리 기준 위(엔진 FACE_UPS와 같은 값) */
export function slotUp(normal: Normal): Vec3 {
  if (normal === "+y") return [0, 0, -1];
  if (normal === "-y") return [0, 0, 1];
  return [0, 1, 0];
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1] + 0,
    a[2] * b[0] - a[0] * b[2] + 0,
    a[0] * b[1] - a[1] * b[0] + 0,
  ];
}

/** 스티커 무늬의 위(세계 방향): 자리 기준 위를 면 둘레로 twist번 시계 반대 방향 90° 돌린 것 */
export function pictureUp(normal: Normal, twist = 0): Vec3 {
  const nv = NORMAL_VEC[normal];
  let v = slotUp(normal);
  for (let k = 0; k < ((twist % 4) + 4) % 4; k++) v = cross(nv, v);
  return v;
}

/** 무늬의 오른쪽(바깥에서 볼 때 위가 위로 오면 오른쪽) = 위 × 면 방향 */
export function pictureRight(normal: Normal, up: Vec3): Vec3 {
  return cross(up, NORMAL_VEC[normal]);
}

/** 세계 방향 `up`이 자리 기준 위에서 몇 번(시계 반대 90°) 돈 것인가. 면 위 방향이 아니면 가장 가까운 축으로 본다 */
export function twistOf(normal: Normal, up: readonly number[]): number {
  const nv = NORMAL_VEC[normal];
  let v = slotUp(normal);
  let best = 0;
  let bestDot = -2;
  for (let k = 0; k < 4; k++) {
    const d = v[0] * (up[0] ?? 0) + v[1] * (up[1] ?? 0) + v[2] * (up[2] ?? 0);
    if (d > bestDot) {
      bestDot = d;
      best = k;
    }
    v = cross(nv, v);
  }
  return best;
}
