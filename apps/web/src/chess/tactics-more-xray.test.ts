// @vitest-environment node
// 전술 더하기 둘째 묶음: 엑스레이의 기물을 얻는 문제. 증명 방법은 tactics-suite.ts

import { see } from "@game/chess-ai";
import { applyMove, legalMoves } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS } from "./puzzles";
import { puzzleState, solutionMove } from "./study";
import { tacticsOf } from "./tactics";
import { tacticSuite } from "./tactics-suite";

tacticSuite(["xray"], true, true);

describe("엑스레이 묶음 소개", () => {
  it("소개대로 모든 문제에서 흑이 정답 칸을 되잡을 수 있고, 되잡으러 올 흑 기물 뒤 같은 줄에 백 룩·비숍·퀸이 있으며, 그 백 기물이 없다고 세면 정답은 손해로 보인다", () => {
    const set = CHESS_PUZZLE_SETS.find((s) => s.id === "xray");
    expect(set?.summary).toContain("뒤 같은 줄에 내 룩·비숍·퀸이 있으면");
    const rows = (set?.puzzles ?? []).map((p) => {
      const pos = puzzleState(p).position;
      const move = solutionMove(p);
      const shape = tacticsOf(pos, move).find((s) => s.tactic === "xray");
      const after = applyMove(pos, move);
      const back = shape ? (after.board[shape.by] ?? "") : "";
      const naive = pos.board.map((c, i) => (i === shape?.by ? "" : c));
      return (
        legalMoves(after).some((r) => r.to === move.to) &&
        ["wR", "wB", "wQ"].includes(back) &&
        see(naive, move) < 0
      );
    });
    expect(rows).toEqual(rows.map(() => true));
  });
});
