import { applyMove, legalMoves, type Move } from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import { place } from "./endgame-place";
import {
  endgameDistance,
  fastestMoves,
  longestDefense,
  winningMoves,
} from "./endgame-table";

describe("장기 끝내기 승패표: 이기는 수와 버티는 받기", () => {
  it("이기는 수는 남은 수를 늘 줄이고, 한은 가장 빠른 수 뒤에 외통까지 가장 먼 받기를 고른다", () => {
    // 차와 포, 한 궁 16: 수 배우기 「남은 기물로 외통할 수 있나」 첫 연습(외통까지 11수)
    const board = place({ "16": "hK", "38": "cR", "47": "cC", "95": "cK" });
    const now = endgameDistance(board, "c", "score");
    expect(now).toBe(11);
    const moves = winningMoves(board, "score");
    expect(moves.length).toBeGreaterThan(0);
    for (const m of moves) expect(m.left).toBeLessThan(11);
    const best = fastestMoves(board, "score")[0] as Move;
    const after = applyMove(board, best);
    const replies = [
      ...legalMoves(after, "h").map((m) => applyMove(after, m)),
      [...after],
    ].map((b) => endgameDistance(b, "c", "score") ?? -1);
    // 한의 받기 가운데 가장 먼 것은 9수이고, 고른 받기가 그 9수다
    expect(Math.max(...replies)).toBe(9);
    const { move, left } = longestDefense(after, "score");
    expect(left).toBe(9);
    const chosen = move ? applyMove(after, move) : after;
    expect(endgameDistance(chosen, "c", "score")).toBe(9);
  });
});
