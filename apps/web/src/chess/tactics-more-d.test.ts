// @vitest-environment node
// 전술 더하기 둘째 묶음: 길 비우기의 기물을 얻는 문제. 증명 방법은 tactics-suite.ts
import { applyMove, inCheck } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS } from "./puzzles";
import { puzzleState, solutionMove } from "./study";
import { tacticSuite } from "./tactics-suite";

tacticSuite(["clearance"], true, true);

describe("길 비우기 묶음 소개", () => {
  it("소개대로 모든 문제에서 비키는 기물이 체크한다", () => {
    const set = CHESS_PUZZLE_SETS.find((s) => s.id === "clearance");
    expect(set?.summary).toContain("옮기는 기물이 체크도 해서");
    const checks = (set?.puzzles ?? []).map((p) =>
      inCheck(applyMove(puzzleState(p).position, solutionMove(p)).board, "b"),
    );
    expect(checks).toEqual(checks.map(() => true));
  });
});
