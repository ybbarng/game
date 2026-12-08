// @vitest-environment node
// 전술 더하기: 사이에 끼우기·중간 수의 기물을 얻는 문제. 증명 방법은 tactics-suite.ts
import { applyMove, inCheck } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS } from "./puzzles";
import { puzzleState, solutionMove } from "./study";
import { tacticSuite } from "./tactics-suite";

tacticSuite(["interference", "intermezzo"]);

describe("사이에 끼우기 묶음 소개", () => {
  it("소개대로 마지막 문제만 빼고 끼워 넣는 수가 체크도 한다", () => {
    const set = CHESS_PUZZLE_SETS.find((s) => s.id === "interference");
    expect(set?.summary).toContain("마지막 문제만 빼고");
    const checks = (set?.puzzles ?? []).map((p) =>
      inCheck(applyMove(puzzleState(p).position, solutionMove(p)).board, "b"),
    );
    expect(checks).toEqual([true, true, true, true, true, true, true, false]);
  });
});
