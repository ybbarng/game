// 시험 도우미(bench와 시험에서만 불러 쓴다): 끝내기 판 하나를 표시된 곳만이 아니라 판 전체에서 끝까지 읽는다.
// 아무 판이나 되지는 않는다. 상대가 몇 번을 이어 두어도 잡히지 않는 돌(`passAliveStones`)로 둘러싸이고
// `ROOM`점 이하인 빈 땅은 상대가 두어도 얻는 것이 없다(돌을 잡지 못하고, 좁아서 살 수도 없다). 그런 땅을 뺀 모든 빈 점과
// 따낸 자리에 두 편이 어디든 둔다. 수의 상한이 없으니, 끝까지 읽히면 멀거나 긴 수·함께 노리는 수도 빠지지 않는다.
//
// 엔진의 `endgameReader`와 다른 점
// - 정한 곳 밖에도 두고, 따낸 자리에 다시 두는 수를 모두 본다
// - 패는 「바로 되따내기 금지」로 보고, 금지된 자리를 기억하는 판에 함께 적는다
// - 같은 판이 되풀이되어 건너뛴 결과는 지나온 길에 기대므로 기억하지 않는다
import {
  areaScore,
  type Board,
  groupOf,
  neighbors,
  passAliveStones,
  type Stone,
  tryPlace,
} from "@game/baduk-engine";
import { PUZZLE_SIZE } from "./study";

/**
 * 상대가 안에서 살 수 없는 땅의 크기. 가장 적게 드는 구석에서도 눈 둘과 그 눈을 두른 돌을 서로 이으려면 일곱 점이 넘게 든다
 * (눈 A1·C1이면 B1·A2·C2·D1과 이들을 잇는 B2·D2까지 여덟 점)
 */
export const ROOM = 6;
/** 한 판에서 읽는 장면의 상한. 넘으면 읽은 것으로 치지 않고 멈춘다 */
const LIMIT = 2_000_000;

const other = (stone: Stone): Stone => (stone === 1 ? 2 : 1);

/** `own`의 잡히지 않는 돌(`alive`)과, 그 돌로만 둘러싸인 `ROOM`점 이하의 빈 땅(`land`) */
export function sureLand(
  board: Board,
  own: Stone,
): { alive: ReadonlySet<number>; land: number[] } {
  const alive = passAliveStones(board, own);
  const seen = new Set<number>();
  const closed: number[] = [];
  for (let p = 0; p < board.length; p++) {
    if (board[p] !== 0 || seen.has(p)) continue;
    seen.add(p);
    const land = [p];
    let walled = true;
    for (const q of land)
      for (const n of neighbors(q, PUZZLE_SIZE)) {
        if (board[n] !== 0) walled &&= board[n] === own && alive.has(n);
        else if (!seen.has(n)) {
          seen.add(n);
          land.push(n);
        }
      }
    if (walled && land.length <= ROOM) closed.push(...land);
  }
  return { alive, land: closed };
}

/** 두 편이 둘 자리(`open`)와, 상대가 이어 두면 잡힐 수도 있는 돌(`shaky`) */
export function wholeArea(board: Board): { open: number[]; shaky: number[] } {
  const closed = new Set<number>();
  const shaky: number[] = [];
  for (const own of [1, 2] as const) {
    const { alive, land } = sureLand(board, own);
    for (const p of land) closed.add(p);
    for (let p = 0; p < board.length; p++)
      if (board[p] === own && !alive.has(p)) shaky.push(p);
  }
  return {
    open: board.flatMap((c, p) => (c === 0 && !closed.has(p) ? [p] : [])),
    shaky: shaky.sort((a, b) => a - b),
  };
}

export interface Scene {
  board: Board;
  /** 바로 되따낼 수 없는 자리(패). 없으면 -1 */
  ko: number;
  took: boolean;
}

/** `at`에 둔 뒤의 장면. 둘 수 없거나 바로 되따내는 자리(`ko`)면 null */
export function playScene(
  board: Board,
  at: number,
  mover: Stone,
  ko: number,
): Scene | null {
  if (at === ko || board[at] !== 0) return null;
  const placed = tryPlace(board, at, mover);
  if (!placed.ok) return null;
  const mine = groupOf(placed.board, at);
  const single =
    placed.captured.length === 1 &&
    mine.stones.length === 1 &&
    mine.liberties.length === 1;
  return {
    board: placed.board,
    ko: single ? (placed.captured[0] as number) : -1,
    took: placed.captured.length > 0,
  };
}

/** 지금 판을 끝난 판으로 셀 때의 점수 차(흑 − 백) */
export const scoreOf = (board: Board) => {
  const { black, white } = areaScore(board);
  return black - white;
};

/** 첫 수마다, 두 편이 판 전체에서 끝까지 가장 좋게 두었을 때의 점수 차(흑 − 백). 큰 것부터, null은 쉬기 */
export function readWhole(
  start: Board,
): { at: number | null; score: number }[] {
  const playable = new Set(wholeArea(start).open);
  const memo = new Map<string, boolean>();
  /** 지금 읽는 길 위의 장면과 그 깊이 */
  const path = new Map<string, number>();
  let read = 0;
  const put = (board: Board, at: number, mover: Stone, ko: number) =>
    playable.has(at) || start[at] !== 0
      ? playScene(board, at, mover, ko)
      : null;
  const idOf = (board: Board, turn: Stone, passed: boolean, ko: number) =>
    `${board.join("")}${turn}${passed ? 1 : 0}${ko}`;
  /**
   * 흑이 점수 차를 `goal` 이상으로 만드나. `leans`는 이 답이 기댄, 길 위에서 가장 얕은 장면의 깊이다
   * (되풀이를 건너뛴 적이 없으면 Infinity). 답을 정한 수 하나를 찾으면 그 수의 답에만 기댄다
   */
  const reaches = (
    { board, ko }: { board: Board; ko: number },
    turn: Stone,
    passed: boolean,
    goal: number,
  ): { yes: boolean; leans: number } => {
    const id = idOf(board, turn, passed, ko);
    const known = memo.get(`${id}/${goal}`);
    if (known !== undefined)
      return { yes: known, leans: Number.POSITIVE_INFINITY };
    if (++read > LIMIT) throw new Error("판 전체를 끝까지 읽지 못했다");
    const depth = path.size;
    path.set(id, depth);
    const want = turn === 1;
    const foe = other(turn);
    let leans = Number.POSITIVE_INFINITY;
    let found = false;
    const look = (answer: { yes: boolean; leans: number }) => {
      if (answer.yes === want) {
        found = true;
        leans = answer.leans;
      } else leans = Math.min(leans, answer.leans);
    };
    if (passed)
      look({ yes: scoreOf(board) >= goal, leans: Number.POSITIVE_INFINITY });
    if (!found) {
      const scenes = board
        .flatMap((_, at) => put(board, at, turn, ko) ?? [])
        .sort((a, b) => Number(b.took) - Number(a.took));
      for (const next of scenes) {
        const back = path.get(idOf(next.board, foe, false, next.ko));
        if (back !== undefined) leans = Math.min(leans, back);
        else look(reaches(next, foe, false, goal));
        if (found) break;
      }
    }
    if (!found && !passed) look(reaches({ board, ko: -1 }, foe, true, goal));
    path.delete(id);
    const yes = found === want;
    if (leans >= depth) {
      memo.set(`${id}/${goal}`, yes);
      leans = Number.POSITIVE_INFINITY;
    }
    return { yes, leans };
  };
  const bestScore = (scene: { board: Board; ko: number }, passed: boolean) => {
    let score = scoreOf(scene.board);
    const ok = (goal: number) => reaches(scene, 2, passed, goal).yes;
    if (ok(score)) while (ok(score + 1)) score++;
    else
      do score--;
      while (!ok(score));
    return score;
  };
  const moves = start.flatMap((_, at) => {
    const scene = put(start, at, 1, -1);
    return scene ? [{ at, score: bestScore(scene, false) }] : [];
  });
  return [
    ...moves,
    { at: null, score: bestScore({ board: start, ko: -1 }, true) },
  ].sort((a, b) => b.score - a.score);
}
