// 시험 도우미(시험·bench에서만 불러 쓴다): 흑 돌 하나를 두었을 때 그 자리를 지나는 네 줄을 엔진 금지 판정과 따로
// 판에서 직접 센다. 해설이 말하는 사실(어느 줄이 사·열린 셋인지, 몇 개가 이어지는지)을 다시 세는 데 쓴다.
// 금지 수 단원(tutorial-forbidden.test.ts)과 금지로 이기기·빠져나오기 문제(study-forbidden-play.test.ts)가 함께 쓴다.
import {
  type Board,
  type Cell,
  forbiddenReason,
  indexOf,
  pointAt,
  pointName,
  SIZE,
  xyOf,
} from "@game/omok-engine";

export const BLACK = 1;
export const DIRS = {
  가로: [1, 0],
  세로: [0, 1],
  "대각선 ↗": [1, -1],
  "대각선 ↘": [1, 1],
} as const;
export type Dir = keyof typeof DIRS;

export const withStone = (board: Board, name: string, cell: Cell): Cell[] => {
  const next = [...board];
  next[pointAt(name)] = cell;
  return next;
};
export const reasonAt = (board: Board, name: string) =>
  forbiddenReason(board, pointAt(name), BLACK, "renju");

/** `at`에서 `dir`로 k칸 간 자리(판 밖이면 null) */
export function step(at: number, dir: Dir, k: number): number | null {
  const [x, y] = xyOf(at);
  const [dx, dy] = DIRS[dir];
  const nx = x + dx * k;
  const ny = y + dy * k;
  return nx >= 0 && nx < SIZE && ny >= 0 && ny < SIZE ? indexOf(nx, ny) : null;
}

/** `at`을 지나는 흑 연속 줄의 양 끝(k) */
export function runAround(
  board: Board,
  at: number,
  dir: Dir,
): [number, number] {
  const black = (k: number) => {
    const p = step(at, dir, k);
    return p !== null && board[p] === BLACK;
  };
  let from = 0;
  while (black(from - 1)) from--;
  let to = 0;
  while (black(to + 1)) to++;
  return [from, to];
}

/** 흑이 놓인 `at`에서, 한 수 더 두면 `at`과 `must`를 품은 정확히 다섯이 되는 자리(k) */
function fiveSpots(board: Board, at: number, dir: Dir, must = 0): number[] {
  const spots: number[] = [];
  for (let k = -4; k <= 4; k++) {
    const q = step(at, dir, k);
    if (k === 0 || q === null || board[q] !== 0) continue;
    const next = [...board];
    next[q] = BLACK;
    const [from, to] = runAround(next, at, dir);
    if (to - from === 4 && k >= from && k <= to && must >= from && must <= to)
      spots.push(k);
  }
  return spots;
}

/** 다섯 자리 둘이 다섯 칸 떨어진 넷(양 끝이 빈 열린 넷) */
const isOpenFour = (spots: number[]) =>
  spots.length === 2 && Math.abs((spots[0] ?? 0) - (spots[1] ?? 0)) === 5;

/** 흑이 놓인 `at`의 한 줄에서, 한 수 더 두면 `at`을 품은 열린 넷이 되는 자리 */
export function openFourSpots(board: Board, at: number, dir: Dir): string[] {
  const found: string[] = [];
  for (let k = -4; k <= 4; k++) {
    const e = step(at, dir, k);
    if (k === 0 || e === null || board[e] !== 0) continue;
    const next = [...board];
    next[e] = BLACK;
    if (isOpenFour(fiveSpots(next, at, dir, k))) found.push(pointName(e));
  }
  return found;
}

export interface Shape {
  /** 가장 긴 흑 줄 길이 */
  longest: number;
  /** 정확히 다섯이 된 줄 */
  five: Dir[];
  /** 사가 생긴 줄과 그 다섯 자리 */
  fours: Partial<Record<Dir, string[]>>;
  /** 열린 넷이 될 자리가 있는 셋(그 자리가 금지인지는 묻지 않음) */
  looksThree: Dir[];
  /** 열린 넷이 될 자리 가운데 흑이 둘 수 있는 자리가 있는 셋 */
  openThrees: Dir[];
}

/** 빈칸 `name`에 흑을 둔 뒤 그 자리를 지나는 네 줄을 판에서 직접 센다 */
export function shapeAt(board: Board, name: string): Shape {
  const placed = withStone(board, name, BLACK);
  const at = pointAt(name);
  const shape: Shape = {
    longest: 0,
    five: [],
    fours: {},
    looksThree: [],
    openThrees: [],
  };
  for (const dir of Object.keys(DIRS) as Dir[]) {
    const [from, to] = runAround(placed, at, dir);
    shape.longest = Math.max(shape.longest, to - from + 1);
    if (to - from === 4) shape.five.push(dir);
    const spots = fiveSpots(placed, at, dir);
    if (spots.length > 0)
      shape.fours[dir] = spots.map((k) => pointName(step(at, dir, k) ?? -1));
    const ends = openFourSpots(placed, at, dir);
    if (ends.length > 0) shape.looksThree.push(dir);
    if (ends.some((e) => reasonAt(placed, e) === null))
      shape.openThrees.push(dir);
  }
  return shape;
}

/**
 * 사의 개수: 줄마다 다섯 자리 수. 단, 양 끝이 빈 열린 넷(다섯 자리 둘이 다섯 칸 떨어짐)은 사 하나로 센다
 * (엔진의 4·4 정의와 같다. 한 줄 안의 ●●●□●□●●●는 다섯 자리 둘이라 사 둘)
 */
export function fourCount(shape: Shape): number {
  return Object.values(shape.fours).reduce((sum, spots) => {
    const ks = (spots ?? []).map(pointAt).map((at) => xyOf(at));
    const open =
      ks.length === 2 &&
      Math.max(
        Math.abs((ks[0]?.[0] ?? 0) - (ks[1]?.[0] ?? 0)),
        Math.abs((ks[0]?.[1] ?? 0) - (ks[1]?.[1] ?? 0)),
      ) === 5;
    return sum + (open ? 1 : ks.length);
  }, 0);
}
