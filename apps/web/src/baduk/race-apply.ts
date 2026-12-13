import { type Board, groupOf, tryPlace } from "@game/baduk-engine";

import type { BadukPuzzle, RaceLead } from "./puzzles";
import { puzzleState, raceProblem, solutionOf } from "./study";

/*
 * 수상전 응용(끝까지 두어 따내기, docs/25 7-1): 처음 판에서 센 공배와 첫 수 갈래의 사실.
 * 해설(study-explain.ts)이 이 값으로 글을 쓰고, race-apply.test.ts가 같은 사실을 판에서 수순으로 다시 확인한다.
 */

export type RaceApply = Extract<BadukPuzzle, { kind: "race" }> & {
  playOut: RaceLead;
};

export const isRaceApply = (p: BadukPuzzle): p is RaceApply =>
  p.kind === "race" && p.playOut !== undefined;

const sorted = (ps: readonly number[]) => [...ps].sort((a, b) => a - b);

export interface RaceApplyFacts {
  /** 처음 판의 흑 무리 공배 */
  black: number[];
  /** 처음 판의 백 무리 공배 */
  white: number[];
  /** 두 무리가 함께 쓰는 공동 공배 */
  shared: number[];
  /** 첫 수(정답) */
  first: number;
  /** 첫 수 뒤 흑이 메울 백의 바깥 공배(첫 수가 백의 바깥 공배면 그것을 뺀다) */
  outside: number[];
  /** cut: 백이 첫 수 자리에 이으면 붙는 약한 백 돌, extend: 흑이 첫 수로 잇는 약한 흑 돌 */
  weak: number[];
  /** cut: 백이 이은 뒤 백 무리 공배 수, extend: 흑이 이은 뒤 흑 무리 공배 수, block: 0 */
  libsAfter: number;
  /** 백 무리 돌 수(따내는 돌) */
  stones: number;
  /**
   * 첫 수 뒤 먼저 두면 메운 흑 돌이 스스로 단수가 되는 백의 바깥 공배와, 그 돌의 하나뿐인 활로(먼저 메울 바깥 공배).
   * `outside`는 이 차례(활로 쪽이 먼저)로 늘어놓는다
   */
  selfAtari: { late: number; early: number }[];
}

/** 처음 판에 없던 같은 색 돌(이어진 약한 돌) */
function joined(start: Board, after: Board, target: number): number[] {
  const before = new Set(groupOf(start, target).stones);
  const color = start[target];
  return sorted(
    groupOf(after, target).stones.filter(
      (s) => start[s] === color && !before.has(s),
    ),
  );
}

export function raceApplyFacts(p: RaceApply): RaceApplyFacts {
  const { board } = puzzleState(p);
  const prob = raceProblem(p);
  const black = sorted(groupOf(board, prob.black).liberties);
  const white = sorted(groupOf(board, prob.white).liberties);
  const shared = black.filter((l) => white.includes(l));
  const first = solutionOf(p);
  let outside = white.filter((l) => !shared.includes(l) && l !== first);
  const afterFirst = tryPlace(board, first, 1);
  if (!afterFirst.ok) throw new Error(`${p.id}: 첫 수 자리에 둘 수 없다`);
  const selfAtari: { late: number; early: number }[] = [];
  for (const late of outside) {
    const placed = tryPlace(afterFirst.board, late, 1);
    if (!placed.ok || placed.board[prob.white] !== 2) continue;
    const libs = groupOf(placed.board, late).liberties;
    const early = libs[0];
    if (libs.length === 1 && early !== undefined && outside.includes(early))
      selfAtari.push({ late, early });
  }
  // 스스로 단수가 되는 자리는 그 활로 뒤로 옮긴다
  for (const { late, early } of selfAtari) {
    const rest = outside.filter((l) => l !== late);
    rest.splice(rest.indexOf(early) + 1, 0, late);
    outside = rest;
  }
  let weak: number[] = [];
  let libsAfter = 0;
  if (p.playOut !== "block") {
    const stone = p.playOut === "cut" ? 2 : 1;
    const target = p.playOut === "cut" ? prob.white : prob.black;
    const placed = tryPlace(board, first, stone);
    if (!placed.ok) throw new Error(`${p.id}: 첫 수 자리에 둘 수 없다`);
    weak = joined(board, placed.board, target);
    libsAfter = groupOf(placed.board, target).liberties.length;
  }
  return {
    black,
    white,
    shared,
    first,
    outside,
    weak,
    libsAfter,
    stones: groupOf(board, prob.white).stones.length,
    selfAtari,
  };
}
