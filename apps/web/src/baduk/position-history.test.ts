// @vitest-environment node
/*
 * 문제 화면의 응수·판정·정답 보기가 앞에서 지나온 판까지 보고 수를 고르는지 본다. 지금 판만 읽으면 바로 되따내는 수처럼
 * 둘 수 없는 수를 백의 응수로 골라, 화면이 더 이어지지 않는다
 */
import {
  type BadukState,
  boardHash,
  pointAt,
  raceAfter,
  step,
  tryPlace,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";

import { BADUK_PUZZLE_SETS, type BadukPuzzle, LADDER_THEMES } from "./puzzles";
import { nextMove } from "./reveal";
import {
  defenseFor,
  endgameBest,
  judgeMove,
  puzzleState,
  solutionOf,
} from "./study";

const PUZZLES = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles);
const at = (name: string) => pointAt(name, 9);

/** 흑이 F5에서 백 E5를 따내면 백이 바로 E5에 되따낼 수 없는 패. 나머지는 벽 둘로 막혔다 */
const KO: Extract<BadukPuzzle, { kind: "endgame" }> = {
  id: "ko",
  kind: "endgame",
  mode: "sente",
  target: "F5",
  black: ["D5", ...[1, 2, 3, 4, 6, 7, 8, 9].map((y) => `E${y}`)],
  white: ["E5", "G5", ...[1, 2, 3, 4, 6, 7, 8, 9].map((y) => `F${y}`)],
  spots: [["F5"], ["E5"]],
  solution: "F5",
};

const blackPlays = (state: BadukState, move: number): BadukState => {
  const placed = step(state, 0, { type: "place", at: move });
  if (!placed.ok) throw new Error(placed.error);
  return placed.state;
};
/** 정답 첫 수를 두고 백이 받은 뒤 */
const afterFirst = (p: BadukPuzzle): BadukState => {
  const mine = blackPlays(puzzleState(p), solutionOf(p));
  const theirs = step(mine, 1, defenseFor(p, mine, 0));
  if (!theirs.ok) throw new Error(`${p.id}: ${theirs.error}`);
  return theirs.state;
};
/** `move`를 둔 판을 이미 지나온 것으로 한 장면(그 수는 둘 수 없게 된다) */
const alreadySeen = (state: BadukState, move: number): BadukState => {
  const placed = tryPlace(state.board, move, 1);
  if (!placed.ok) throw new Error("둘 수 없는 자리");
  return {
    ...state,
    positions: [boardHash(placed.board), ...state.positions],
  };
};

describe("지나온 판이 다시 나오는 수", () => {
  it("끝내기에서 백은 바로 되따내는 수로 받지 않는다", () => {
    const state = blackPlays(puzzleState(KO), at("F5"));
    expect(state.board[at("E5")]).toBe(0);
    // 되따내기는 규칙으로 둘 수 없다
    expect(step(state, 1, { type: "place", at: at("E5") }).ok).toBe(false);
    const reply = defenseFor(KO, state, 0);
    expect(reply).toEqual({ type: "pass" });
    expect(step(state, 1, reply).ok).toBe(true);
  });

  it("끝내기의 다음 수 판정과 정답 보기에서 뺀다", () => {
    const p = PUZZLES.find((q) => q.id === "endgame-sente-1") as BadukPuzzle;
    if (p.kind !== "endgame") throw new Error("끝내기 문제가 아니다");
    const state = afterFirst(p);
    const move = endgameBest(p, state, 1).find((m) => m !== null) as number;
    expect(judgeMove(p, state, move, 1)).toBe("solved");
    expect(nextMove(p, state, 1)).toBe(move);
    const seen = alreadySeen(state, move);
    expect(judgeMove(p, seen, move, 1)).toBe("wrong");
    expect(nextMove(p, seen, 1)).not.toBe(move);
  });

  it("끝내기의 정답 보기는 큰 곳에 둘 수 없으면 남은 작은 곳을 보인다", () => {
    const p = PUZZLES.find((q) => q.id === "endgame-bigger-1") as BadukPuzzle;
    const state = puzzleState(p);
    const big = nextMove(p, state, 1) as number;
    expect(big).toBe(solutionOf(p));
    const small = nextMove(p, alreadySeen(state, big), 1);
    expect(small).not.toBeNull();
    expect(small).not.toBe(big);
  });

  it("잡기의 다음 수 판정에서 뺀다", () => {
    // 둘째 수로 아직 따내지 못하고 남은 수를 읽어 판정하는 문제들
    const cases = PUZZLES.filter(
      (p) =>
        p.kind === "capture" &&
        p.within > 2 &&
        !LADDER_THEMES.includes(p.theme),
    ).flatMap((p) => {
      const state = afterFirst(p);
      const move = state.board.findIndex(
        (c, q) => c === 0 && judgeMove(p, state, q, 1) === "next",
      );
      return move < 0 ? [] : [{ p, state, move }];
    });
    expect(cases.length).toBeGreaterThan(0);
    for (const { p, state, move } of cases)
      expect(judgeMove(p, alreadySeen(state, move), move, 1), p.id).toBe(
        "wrong",
      );
  });

  it("끝까지 두는 수상전의 판정에서 뺀다", () => {
    const p = PUZZLES.find(
      (q) => q.kind === "race" && q.playOut,
    ) as BadukPuzzle;
    const state = puzzleState(p);
    const move = solutionOf(p);
    expect(judgeMove(p, state, move, 0)).toBe("next");
    expect(judgeMove(p, alreadySeen(state, move), move, 0)).toBe("wrong");
  });

  it("흑이 쉰 뒤의 수상전 읽기에서도 뺀다", () => {
    // 왼쪽 위 귀의 흑 한 점이 단수다. 백이 따내는 판을 이미 지나왔으면 따낼 수 없다
    const board = [1, 2, 0, 0, 2, 0, 0, 0, 0] as const;
    const race = { black: 0, white: 1, area: [3] };
    expect(raceAfter(board, race, null, 2)).toBe(2);
    const taken = tryPlace(board, 3, 2);
    if (!taken.ok) throw new Error("따낼 수 없다");
    expect(raceAfter(board, race, null, 2, [boardHash(taken.board)])).toBe(0);
  });
});
