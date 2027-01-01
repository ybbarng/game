// 시험 도우미(시험에서만 불러 쓴다): 수상전·따내기 문제를 문제 읽기가 보지 않는 자리까지 넣어 본다.
// 수상전 판정은 정한 자리 안의 수만, 잡기 읽기는 엔진이 고른 후보만 읽는다. 둘러싼 벽의 활로가 적으면
// 밖에서 벽을 단수로 몰아 한 수를 버는 수가 있어 답이 여럿이 된다(docs/25 7절 「정한 자리 밖의 단수」). 사활은 life-outside-suite.ts
import {
  type Board,
  boardHash,
  groupOf,
  neighbors,
  type Stone,
  tryPlace,
} from "@game/baduk-engine";

import type { BadukPuzzle } from "./puzzles";
import { PUZZLE_SIZE, puzzleState, raceProblem, targetsOf } from "./study";

export type Race = Extract<BadukPuzzle, { kind: "race" }>;
export type Capture = Extract<BadukPuzzle, { kind: "capture" }>;

const around = (stones: readonly number[]) =>
  stones.flatMap((s) => neighbors(s, PUZZLE_SIZE));

/** `from`에 닿은 돌 가운데 활로가 `few`개 이하인 무리의 활로와, 그 무리를 에운 돌 가운데 단수에 가까운 무리의 활로 */
function weakLiberties(
  b: Board,
  from: readonly number[],
  few: number,
  out: Set<number>,
): void {
  const seen = new Set<number>();
  for (const at of from) {
    const stone = b[at];
    if (!stone || seen.has(at)) continue;
    const g = groupOf(b, at);
    for (const s of g.stones) seen.add(s);
    if (g.liberties.length > few) continue;
    for (const l of g.liberties) out.add(l);
    for (const n of around(g.stones)) {
      if (!b[n] || b[n] === stone) continue;
      const enemy = groupOf(b, n);
      if (enemy.liberties.length <= 2)
        for (const l of enemy.liberties) out.add(l);
    }
  }
}

/** 한 판에서 `side`가 이기는 가장 작은 깊이와 못 이긴 가장 큰 깊이 */
type Known = { won: number; lost: number };

/** 수상전 문제마다 읽은 판. 첫 수가 달라도 같은 판에 닿으면 다시 쓴다(열쇠에 판·차례·패가 모두 든다) */
const raceMemos = new WeakMap<Race, Map<string, Known>>();

/**
 * 흑이 `first`에 둔 뒤 누가 먼저 상대 무리를 따내나. `depth`수(두 편 합) 안에 가려지지 않으면 `null`이다.
 * 두 편 모두 정한 자리와 그때그때 두 무리·둘레 약한 돌의 활로에 둔다. 바로 되따내는 패는 두 편 모두 막는다
 */
export function raceOutside(
  p: Race,
  first: number,
  depth: number,
): Stone | null {
  const { board } = puzzleState(p);
  const { black, white, area } = raceProblem(p);
  const spots = (b: Board): number[] => {
    const out = new Set<number>(area.filter((at) => b[at] === 0));
    const near = [...area];
    for (const t of [black, white]) {
      const g = groupOf(b, t);
      for (const l of g.liberties) out.add(l);
      near.push(...g.stones);
    }
    weakLiberties(b, around(near), 3, out);
    return [...out];
  };
  const memo = raceMemos.get(p) ?? new Map<string, Known>();
  raceMemos.set(p, memo);
  const wins = (
    side: Stone,
    b: Board,
    toPlay: Stone,
    left: number,
    ko: string,
  ): boolean => {
    const [mine, theirs] = side === 1 ? [black, white] : [white, black];
    if (b[theirs] !== 3 - side) return true;
    if (b[mine] !== side || left <= 0) return false;
    const hash = boardHash(b);
    const key = `${side}:${hash}:${toPlay}:${ko}`;
    const known = memo.get(key) ?? { won: Number.POSITIVE_INFINITY, lost: 0 };
    if (left >= known.won) return true;
    if (left <= known.lost) return false;
    const other = (3 - toPlay) as Stone;
    const after = (at: number): boolean | null => {
      const r = tryPlace(b, at, toPlay);
      if (!r.ok || boardHash(r.board) === ko) return null;
      return wins(side, r.board, other, left - 1, hash);
    };
    const pass = () => wins(side, b, other, left - 1, "");
    const result =
      toPlay === side
        ? spots(b).some((at) => after(at) === true) || (ko !== "" && pass())
        : pass() && spots(b).every((at) => after(at) !== false);
    if (result) known.won = left;
    else known.lost = left;
    memo.set(key, known);
    return result;
  };
  const start = tryPlace(board, first, 1);
  if (!start.ok) throw new Error(`${p.id}: 둘 수 없는 첫 수 ${first}`);
  const ko = boardHash(board);
  for (let d = 1; d <= depth; d++)
    for (const side of [1, 2] as const)
      if (wins(side, start.board, 2, d, ko)) return side;
  return null;
}

/**
 * 흑이 `first`부터 `moves`번 두는 동안, 백이 어떻게 받아도 노리는 돌 가운데 하나를 따내나.
 * 두 편 모두 돌에 닿은 모든 빈자리에 두고, 흑은 노리는 돌의 활로 옆에도 둔다. 백은 쉴 수도 있다.
 * 백은 어느 돌에도 닿지 않은 자리에는 두지 않는다
 */
export function capturesWithin(
  p: Capture,
  first: number,
  moves: number,
): boolean {
  return captureReader(p)(puzzleState(p).board, first, moves);
}

/** `capturesWithin`을 도중의 판에서도 쓰게 한 것. 한 문제의 판들을 읽은 기억을 함께 쓴다 */
export function captureReader(
  p: Capture,
): (board: Board, first: number, moves: number) => boolean {
  const targets = targetsOf(p);
  const spots = (b: Board, toPlay: Stone): number[] => {
    const out = new Set<number>();
    for (const t of targets)
      for (const l of groupOf(b, t).liberties) {
        out.add(l);
        if (toPlay === 1)
          for (const n of neighbors(l, PUZZLE_SIZE)) if (!b[n]) out.add(n);
      }
    for (let i = 0; i < b.length; i++)
      if (b[i])
        for (const n of neighbors(i, PUZZLE_SIZE)) if (!b[n]) out.add(n);
    return [...out];
  };
  const memo = new Map<string, Known>();
  const wins = (b: Board, toPlay: Stone, left: number, ko: string): boolean => {
    if (targets.some((t) => b[t] !== 2)) return true;
    // 남은 흑 수로 메울 수 없을 만큼 활로가 많으면 못 따낸다
    const mine = toPlay === 1 ? Math.ceil(left / 2) : Math.floor(left / 2);
    if (targets.every((t) => groupOf(b, t).liberties.length > mine))
      return false;
    const hash = boardHash(b);
    const key = `${hash}:${toPlay}:${ko}`;
    const known = memo.get(key) ?? { won: Number.POSITIVE_INFINITY, lost: 0 };
    if (left >= known.won) return true;
    if (left <= known.lost) return false;
    const after = (at: number): boolean | null => {
      const r = tryPlace(b, at, toPlay);
      if (!r.ok || boardHash(r.board) === ko) return null;
      return wins(r.board, (3 - toPlay) as Stone, left - 1, hash);
    };
    const result =
      toPlay === 1
        ? spots(b, 1).some((at) => after(at) === true)
        : wins(b, 1, left - 1, "") &&
          spots(b, 2).every((at) => after(at) !== false);
    if (result) known.won = left;
    else known.lost = left;
    memo.set(key, known);
    return result;
  };
  return (board, first, moves) => {
    const start = tryPlace(board, first, 1);
    if (!start.ok) throw new Error(`${p.id}: 둘 수 없는 첫 수 ${first}`);
    return wins(start.board, 2, 2 * (moves - 1), boardHash(board));
  };
}

/**
 * 흑이 `first`에 둔 뒤 단수만 이어 노리는 돌을 따내나(축). 단수에 몰린 백이 벗어나는 길은 활로에 늘어나기와
 * 단수인 둘레 흑 돌을 따내기뿐이라, 둘 다 보면 빠지는 수가 없다. 첫 수가 단수가 아니면 백은 쉴 수도 있다
 */
export function laddersFrom(p: Capture, first: number): boolean {
  const { board } = puzzleState(p);
  const target = targetsOf(p)[0] as number;
  const memo = new Map<string, boolean>();
  /** 백 차례. 노리는 돌이 단수가 아니면 축이 끊긴 것이다 */
  const caught = (b: Board, ko: string): boolean => {
    if (b[target] !== 2) return true;
    const g = groupOf(b, target);
    if (g.liberties.length > 1) return false;
    const hash = boardHash(b);
    const key = `${hash}:${ko}`;
    const known = memo.get(key);
    if (known !== undefined) return known;
    const escapes = new Set(g.liberties);
    for (const n of around(g.stones)) {
      if (b[n] !== 1) continue;
      const wall = groupOf(b, n);
      if (wall.liberties.length === 1)
        for (const l of wall.liberties) escapes.add(l);
    }
    const result = [...escapes].every((at) => {
      const r = tryPlace(b, at, 2);
      if (!r.ok || boardHash(r.board) === ko) return true;
      return chases(r.board, hash);
    });
    memo.set(key, result);
    return result;
  };
  /** 흑 차례: 노리는 돌의 활로에 두어 따내거나 단수로 몬다 */
  const chases = (b: Board, ko: string): boolean => {
    const { liberties } = groupOf(b, target);
    if (liberties.length > 2) return false;
    return liberties.some((at) => {
      const r = tryPlace(b, at, 1);
      if (!r.ok || boardHash(r.board) === ko) return false;
      return caught(r.board, boardHash(b));
    });
  };
  const start = tryPlace(board, first, 1);
  if (!start.ok) throw new Error(`${p.id}: 둘 수 없는 첫 수 ${first}`);
  if (start.board[target] !== 2) return true;
  if (groupOf(start.board, target).liberties.length === 1)
    return caught(start.board, boardHash(board));
  // 단수가 아닌 첫 수: 백이 늘어나도, 쉬어도 축으로 잡혀야 한다
  return (
    chases(start.board, "") &&
    groupOf(start.board, target).liberties.every((at) => {
      const r = tryPlace(start.board, at, 2);
      return !r.ok || chases(r.board, boardHash(start.board));
    })
  );
}
