// PLL 평면도의 화살표(docs/57 3절, 지도 ⓪-2): 윗층 조각마다 어디로 가는지. 윗면 평면도(`AlgPicture`)의 칸 번호
// (윗면 0~8, 뒤→앞 줄·왼→오른 칸)로 낸다. 조각의 옆면 색을 옆 센터 색과 맞춰 제자리를 찾으므로 큐브를 어떻게 쥐었든
// (흰 면 아래 z2) 같다. 평면도에는 센터가 없으니 끝의 윗면 돌리기는 빼고 본다(`pllArrows`).
// 시험 `pll-arrows.test.ts`가 PLL 21 모두에서 실제로 공식을 돌려 조각을 따라간 자리와 같은지(끝의 윗면 돌리기만 다를 수
// 있다) 엔진으로 본다.
import { faceColors } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";

export interface PllArrow {
  /** 조각이 지금 있는 윗면 칸 */
  from: number;
  /** 공식이 그 조각을 옮기는 윗면 칸 */
  to: number;
}

const R = 1;
const F = 2;
const L = 4;
const B = 5;
const NN = 9;
const center = (face: number) => face * NN + 4;

/**
 * 윗면 칸마다 붙은 옆면 스티커 자리(평면도와 같은 짝: 앞 F 윗줄은 왼→오른, 오른 R은 앞→뒤, 뒤 B는 오른→왼,
 * 왼 L은 뒤→앞). 엣지 칸은 하나, 코너 칸은 둘.
 */
const SIDES: Readonly<Record<number, readonly (readonly [number, number])[]>> =
  {
    0: [
      [L, 0],
      [B, 2],
    ],
    1: [[B, 1]],
    2: [
      [B, 0],
      [R, 2],
    ],
    3: [[L, 1]],
    5: [[R, 1]],
    6: [
      [F, 0],
      [L, 2],
    ],
    7: [[F, 1]],
    8: [
      [F, 2],
      [R, 0],
    ],
  };

/** 윗면을 시계 방향(위에서 볼 때, U)으로 한 번 돌리면 칸이 가는 곳 */
const U_TURN: Readonly<Record<number, number>> = {
  0: 2,
  2: 8,
  8: 6,
  6: 0,
  1: 5,
  5: 7,
  7: 3,
  3: 1,
};

/** "", "U", "U2", "U'" → 시계 방향 횟수 */
export function uTurns(turn: string): number {
  return { "": 0, U: 1, U2: 2, "U'": 3 }[turn] ?? 0;
}

const sameSet = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((x) => b.includes(x));

const SLOTS = Object.keys(SIDES).map(Number);

/** 윗면 칸 k 자리를 옆 센터 색으로 부른 이름(큐브를 어떻게 쥐었든 같은 자리면 같다) */
export function slotCenters(state: PuzzleState, k: number): number[] {
  const colors = faceColors(3, state);
  return (SIDES[k] ?? []).map(([f]) => colors[center(f)] as number);
}

/**
 * 윗층 조각마다 가는 칸. 제자리인 조각은 빼고, 옮겨 가는 조각만 낸다. 윗면 방향이 맞지 않은(OLL이 안 끝난) 상태는 빈 목록.
 * 평면도에는 센터가 보이지 않으므로 끝의 윗면 돌리기는 빼고 본다: 다 옮긴 뒤 윗면을 몇 번 돌리면 맞는 네 가지 가운데
 * 움직이는 조각이 가장 적은 것(같으면 돌리기 없는 쪽). 공식이 끝에 윗면을 더 돌려 맞추는 경우도 같은 그림이 된다
 */
export function pllArrows(state: PuzzleState): PllArrow[] {
  const colors = faceColors(3, state);
  const top = colors[center(0)] as number;
  for (let k = 0; k < NN; k++) if (colors[k] !== top) return [];
  const sideColors = (k: number) =>
    (SIDES[k] ?? []).map(([f, i]) => colors[f * NN + i] as number);
  const homes = new Map<number, number>();
  for (const k of SLOTS) {
    const mine = sideColors(k);
    const home = SLOTS.find(
      (h) =>
        (SIDES[h]?.length ?? 0) === mine.length &&
        sameSet(slotCenters(state, h), mine),
    );
    if (home === undefined) return [];
    homes.set(k, home);
  }
  let best: PllArrow[] | null = null;
  for (let a = 0; a < 4; a++) {
    // 끝에 윗면을 a번 돌려 맞춘다면, 그 앞에 조각이 가 있을 칸은 제자리를 거꾸로 a번 돌린 칸
    const out: PllArrow[] = [];
    for (const k of SLOTS) {
      let to = homes.get(k) as number;
      for (let i = 0; i < (4 - a) % 4; i++) to = U_TURN[to] as number;
      if (to !== k) out.push({ from: k, to });
    }
    if (
      !best ||
      out.length < best.length ||
      (out.length === best.length && longestCycle(out) < longestCycle(best))
    )
      best = out;
  }
  return best ?? [];
}

/** 가장 긴 고리의 길이(움직이는 조각 수가 같으면 짧은 고리 쪽을 고른다: G퍼뮤는 코너 셋·엣지 셋) */
function longestCycle(arrows: readonly PllArrow[]): number {
  const next = new Map(arrows.map((a) => [a.from, a.to]));
  let longest = 0;
  for (const start of next.keys()) {
    let len = 1;
    let at = next.get(start) as number;
    while (at !== start && len <= 8) {
      at = next.get(at) as number;
      len++;
    }
    longest = Math.max(longest, len);
  }
  return longest;
}

/** 칸 k를 윗면 돌리기(「U」 등)로 옮긴 칸 */
export function turnSlot(k: number, turn: string): number {
  let to = k;
  for (let i = 0; i < uTurns(turn); i++) to = U_TURN[to] as number;
  return to;
}

/**
 * 그릴 줄 하나. `piece`는 옮기는 조각 종류(코너 칸 0·2·6·8, 엣지 칸 1·3·5·7): 그림이 종류마다 다른 꼴로 그린다.
 * `bend`는 줄을 휘는 쪽: 진행 방향 왼쪽(+1)·오른쪽(−1)·곧게(0). 셋 넘게 도는 고리에서 평면도 가운데를 지나는 줄만
 * 그 고리 가운데에서 바깥으로 휘어, G퍼뮤처럼 코너 셋·엣지 셋이 함께 돌 때 두 고리의 줄이 가운데 한 점에서 만나지 않는다
 */
export interface ArrowLine {
  a: number;
  b: number;
  both: boolean;
  piece: "corner" | "edge";
  bend: -1 | 0 | 1;
}

/** 휜 줄의 굽기: 2차 곡선 조절점을 줄 가운데에서 줄 길이의 이만큼 옆으로 */
export const ARROW_BEND = 0.22;

/** 줄의 2차 곡선 조절점(칸 단위, 왼쪽 위 칸 가운데가 (0,0)). 곧은 줄은 가운데 점 */
export function arrowControl(l: ArrowLine): { x: number; y: number } {
  const pa = gridOf(l.a);
  const pb = gridOf(l.b);
  // 진행 방향 (dx, dy)의 왼쪽은 (dy, −dx)
  return {
    x: (pa.x + pb.x) / 2 + (pb.y - pa.y) * l.bend * ARROW_BEND,
    y: (pa.y + pb.y) / 2 - (pb.x - pa.x) * l.bend * ARROW_BEND,
  };
}

const CORNER_SLOTS = new Set([0, 2, 6, 8]);
/** 윗면 칸 k의 칸 단위 자리(왼쪽 위 칸 가운데가 (0,0)) */
export const gridOf = (k: number) => ({ x: k % 3, y: Math.floor(k / 3) });

/** 칸 k가 든 고리의 칸들(from → to를 따라간 차례) */
function cycleOf(arrows: readonly PllArrow[], k: number): number[] {
  const next = new Map(arrows.map((a) => [a.from, a.to]));
  const out = [k];
  let at = next.get(k);
  while (at !== undefined && at !== k && out.length <= 8) {
    out.push(at);
    at = next.get(at);
  }
  return out;
}

/** 줄 a → b를 고리 가운데에서 바깥으로 휘는 쪽(왼쪽 +1·오른쪽 −1) */
function outwardBend(a: number, b: number, cycle: readonly number[]): -1 | 1 {
  const pa = gridOf(a);
  const pb = gridOf(b);
  const c = cycle
    .map(gridOf)
    .reduce(
      (s, p) => ({ x: s.x + p.x / cycle.length, y: s.y + p.y / cycle.length }),
      {
        x: 0,
        y: 0,
      },
    );
  // 진행 방향 (dx, dy)의 왼쪽은 (dy, −dx)(칸 그림은 y가 아래로 는다)
  const nx = pb.y - pa.y;
  const ny = -(pb.x - pa.x);
  const mx = (pa.x + pb.x) / 2 - c.x;
  const my = (pa.y + pb.y) / 2 - c.y;
  return nx * mx + ny * my < 0 ? -1 : 1;
}

/** 줄 a → b가 평면도 가운데(칸 (1,1))를 지나나 */
export function crossesMiddle(a: number, b: number): boolean {
  const pa = gridOf(a);
  const pb = gridOf(b);
  return pa.x + pb.x === 2 && pa.y + pb.y === 2;
}

/**
 * 화살표 묶음을 그리기 좋게: 맞바꾸는 두 칸은 곧은 한 줄(양쪽 머리), 셋 넘게 도는 것은 한쪽 머리 줄 여럿. 셋 넘게 도는
 * 고리의 줄 가운데 평면도 가운데를 지나는 줄만 고리 바깥으로 휜다(가장자리 줄은 곧게 두어 옆면 줄로 넘어가지 않게).
 * 줄마다 옮기는 조각 종류를 붙인다
 */
export function arrowLines(arrows: readonly PllArrow[]): ArrowLine[] {
  const lines: ArrowLine[] = [];
  for (const x of arrows) {
    const piece = CORNER_SLOTS.has(x.from) ? "corner" : "edge";
    const swap = arrows.some((y) => y.from === x.to && y.to === x.from);
    if (swap) {
      if (x.from < x.to)
        lines.push({ a: x.from, b: x.to, both: true, piece, bend: 0 });
    } else
      lines.push({
        a: x.from,
        b: x.to,
        both: false,
        piece,
        bend: crossesMiddle(x.from, x.to)
          ? outwardBend(x.from, x.to, cycleOf(arrows, x.from))
          : 0,
      });
  }
  return lines;
}
