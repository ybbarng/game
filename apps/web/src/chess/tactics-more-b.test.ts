// @vitest-environment node
// 전술 더하기: 사이에 끼우기·중간 수의 기물을 얻는 문제. 증명 방법은 tactics-suite.ts
import { squareName } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS } from "./puzzles";
import { puzzleState, solutionMove } from "./study";
import { checkersAfter } from "./tactics";
import { tacticSuite } from "./tactics-suite";

tacticSuite(["interference", "intermezzo"], true, true);

describe("사이에 끼우기 묶음 소개", () => {
  it("소개대로 모든 문제에서 끼워 넣은 기물 자신이 체크한다(열린 길로 다른 기물이 체크하지 않는다)", () => {
    const set = CHESS_PUZZLE_SETS.find((s) => s.id === "interference");
    expect(set?.summary).toContain("끼워 넣는 기물이 체크도 해서");
    const checkers = (set?.puzzles ?? []).map((p) =>
      checkersAfter(puzzleState(p).position, solutionMove(p)).map(squareName),
    );
    const landed = (set?.puzzles ?? []).map((p) => [
      squareName(solutionMove(p).to),
    ]);
    expect(checkers).toEqual(landed);
  });
});
