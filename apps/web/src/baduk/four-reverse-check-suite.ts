// 시험 도우미(시험·bench에서만 불러 쓴다): 「네 곳의 역끝내기」 판을 엔진으로 끝까지 읽어 곳마다 거기부터 둘 때의 점수 차를 적는다.
// 한 판에 길면 수십 초라 bench four-reverse.strength.ts가 돌려 기록(four-reverse-checked.json)으로 남기고,
// 단위 시험 four-reverse.test.ts는 그 기록이 지금 판·지금 소스의 것인지와 셈·해설이 기록과 같은지 본다.
import {
  areaScore,
  type Board,
  canKill,
  canLive,
  endgameReader,
  groupOf,
  neighbors,
  passAliveStones,
  pointName,
  tryPlace,
} from "@game/baduk-engine";

import { sourceHash } from "../lib/source-hash-suite";
import { koFree } from "./ko-free";
import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import { endgameArea, PUZZLE_SIZE, puzzleState, spotsOf } from "./study";

export type Endgame = Extract<BadukPuzzle, { kind: "endgame" }>;

export const FOUR_REVERSE = (BADUK_PUZZLE_SETS.find(
  (s) => s.id === "endgame-four-reverse",
)?.puzzles ?? []) as Endgame[];

export interface FourReverseCheck {
  /** 판(흑·백 돌과 네 곳) */
  key: string;
  /** 흑의 가장 좋은 첫 수 모두 */
  best: string[];
  /** 곳 차례(A~D)로, 그 곳에서 가장 좋은 자리부터 두고 두 편이 끝까지 가장 좋게 두었을 때의 점수 차(흑 − 백) */
  scores: number[];
  /** 네 곳을 합친 자리에서 어떤 차례로 두어도 같은 판이 다시 나오지 않나(ko-free.ts) */
  koFree: boolean;
  /**
   * 곳마다 거기부터 끝까지 가장 좋게 둔 판 모두에서, 상대가 이어 두어도 산다는 것을 보이지 못한 무리(「B부터: 백 D8 잡힘」).
   * 비면 모든 무리가 산다. 끝내기 읽기는 정한 곳 안에서만 두니 따로 본다
   */
  doubtful: string[];
}

export const fourReverseKey = (p: Endgame) =>
  [p.black, p.white, ...p.spots].map((xs) => xs.join(" ")).join("|");

const name = (at: number) => pointName(at, PUZZLE_SIZE);

/**
 * 상대가 먼저 두어도 산다는 것을 보이지 못한 무리들. 무리가 쓰는 빈 자리(상대 돌에 막힌 덩이) 안에서 읽는다.
 * 「잡힘」은 아홉 수 안에 따낼 수 있는 무리, 「모름」은 여덟 수까지 읽어 산 모양도 따내는 수도 나오지 않은 무리다
 */
function doubtfulGroups(board: Board): string[] {
  const out: string[] = [];
  for (const color of [1, 2] as const) {
    const seen = new Set(passAliveStones(board, color));
    for (let p = 0; p < board.length; p++) {
      if (board[p] !== color || seen.has(p)) continue;
      const { stones } = groupOf(board, p);
      for (const s of stones) seen.add(s);
      const region = new Set(stones);
      for (const q of region)
        for (const n of neighbors(q, PUZZLE_SIZE))
          if (board[n] !== 3 - color) region.add(n);
      const area = [...region].filter((q) => board[q] === 0);
      const problem = { target: p, area };
      const enemy = color === 1 ? 2 : 1;
      // 얕은 읽기부터: 거의 모두 몇 수 안에 산 모양이 나온다
      if ([2, 4, 6, 8].some((d) => canLive(board, problem, enemy, d))) continue;
      const killed = canKill(board, problem, enemy, 9);
      out.push(
        `${color === 1 ? "흑" : "백"} ${name(p)} ${killed ? "잡힘" : "모름"}`,
      );
    }
  }
  return out;
}

/** 정한 자리 가운데 비어 있는 점을 맞닿은 덩이로 나눈다 */
function emptyParts(board: Board, area: readonly number[]): number[][] {
  const left = new Set(area.filter((q) => board[q] === 0));
  const parts: number[][] = [];
  for (const q of left) {
    left.delete(q);
    const part = [q];
    for (const at of part)
      for (const n of neighbors(at, PUZZLE_SIZE))
        if (left.delete(n)) part.push(n);
    parts.push(part);
  }
  return parts;
}

export function checkFourReverse(p: Endgame): FourReverseCheck {
  const { board } = puzzleState(p);
  const reader = endgameReader(board, endgameArea(p));
  const read = reader.choose(board, 1, false);
  // 두 편이 쉰 판이 정말 끝난 판인가. 크기가 같은 자리 둘이 맞보기로 남으면(흑이 따낼 두 점과 백이 따낼 두 점 등) 둘 다 쉬어도
  // 값이 같아 읽기가 거기서도 멈춘다. 남은 빈 덩이 하나라도 더 두면 점수가 달라지면 아직 끝나지 않은 판이고,
  // 거기서 이어 둔 판이 값이 같은 다른 갈래로 나온다
  const settled = (now: Board) => {
    const { black, white } = areaScore(now);
    return emptyParts(now, endgameArea(p)).every((part) => {
      const alone = endgameReader(now, part);
      return ([1, 2] as const).every(
        (turn) => alone.choose(now, turn).score === black - white,
      );
    });
  };
  // 그 곳에서 가장 좋은 자리부터 두고 두 편이 끝까지 가장 좋게 둔 판 모두. 값이 같은 수가 여럿이면 모두 따라간다
  // (하나만 따라가면 판을 돌리기만 해도 다른 끝 모습을 보게 된다)
  const ends = (spot: number[]) => {
    const mine = read.choices.filter(
      (c) => c.at !== null && spot.includes(c.at),
    );
    const top = Math.max(...mine.map((c) => c.score));
    const done = new Map<string, Board>();
    const seen = new Set<string>();
    const go = (now: Board, turn: 1 | 2, passes: number) => {
      const at = `${turn}${passes}${now.join("")}`;
      if (seen.has(at)) return;
      seen.add(at);
      if (passes === 2) {
        if (settled(now)) done.set(now.join(""), now);
      } else
        for (const m of reader.choose(now, turn, passes > 0).best)
          put(now, m, turn, passes);
    };
    const put = (
      now: Board,
      at: number | null,
      turn: 1 | 2,
      passes: number,
    ) => {
      const next = turn === 1 ? 2 : 1;
      if (at === null) return go(now, next, passes + 1);
      const placed = tryPlace(now, at, turn);
      if (!placed.ok) throw new Error(`${p.id}: ${name(at)}에 둘 수 없다`);
      go(placed.board, next, 0);
    };
    for (const c of mine) if (c.score === top) put(board, c.at, 1, 0);
    if (done.size === 0) throw new Error(`${p.id}: 끝난 판이 없다`);
    return [...done.values()];
  };
  return {
    koFree: koFree(board, endgameArea(p)),
    doubtful: spotsOf(p).flatMap((spot, i) => [
      ...new Set(
        ends(spot)
          .flatMap(doubtfulGroups)
          .map((g) => `${"ABCD"[i]}부터: ${g}`),
      ),
    ]),
    key: fourReverseKey(p),
    best: read.best.map((m) =>
      m === null ? "쉬기" : pointName(m, PUZZLE_SIZE),
    ),
    scores: spotsOf(p).map((spot) =>
      Math.max(
        ...read.choices
          .filter((c) => c.at !== null && spot.includes(c.at))
          .map((c) => c.score),
      ),
    ),
  };
}

/** 결과를 정하는 소스: 엔진 판·끝내기 읽기·수 두기·처음 판 만들기, 문제의 곳 읽기 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../packages/baduk-engine/src/board.ts",
    "../../../../packages/baduk-engine/src/puzzle.ts",
    "../../../../packages/baduk-engine/src/match.ts",
    "../../../../packages/baduk-engine/src/scenario.ts",
    "./ko-free.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

export const fourReverseSourceHash = () => sourceHash(SOURCES);
export const fourReverseSourceCount = () => Object.keys(SOURCES).length;
