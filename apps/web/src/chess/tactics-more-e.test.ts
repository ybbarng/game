// @vitest-environment node
// 전술 더하기 둘째 묶음: 끌어들이기의 기물을 얻는 문제. 증명 방법은 tactics-suite.ts
import { applyMove, inCheck, legalMoves } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS } from "./puzzles";
import { puzzleState, solutionMove } from "./study";
import { tacticSuite } from "./tactics-suite";

tacticSuite(["decoy"], true, true);

describe("끌어들이기 묶음 소개", () => {
  it("소개대로 모든 문제에서 내주는 기물이 체크하고, 흑은 그 기물을 잡아야만 체크를 풀 수 있다", () => {
    const set = CHESS_PUZZLE_SETS.find((s) => s.id === "decoy");
    expect(set?.summary).toContain("내주는 기물이 체크도 해서");
    const forced = (set?.puzzles ?? []).map((p) => {
      const move = solutionMove(p);
      const after = applyMove(puzzleState(p).position, move);
      const replies = legalMoves(after);
      return (
        inCheck(after.board, "b") &&
        replies.length > 0 &&
        replies.every((r) => r.to === move.to)
      );
    });
    expect(forced).toEqual(forced.map(() => true));
  });
});
