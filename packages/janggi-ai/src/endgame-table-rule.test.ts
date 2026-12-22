import {
  applyMove,
  kingsFacing,
  legalMoves,
  type Move,
  pointAt,
} from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import { place } from "./endgame-place";
import {
  endgameDistance,
  fastestMoves,
  longestDefense,
  winningMoves,
} from "./endgame-table";

// 판은 표를 빨리 만드는 조합으로 둔다: 차 하나 대 사 하나는 칸이 차와 포의 10분의 1이고, 졸 둘은 칸 수는 같아도 졸이 갈 곳이 적어 빠르다.
// 고르는 규칙은 조합과 상관없다.
// 「수 배우기」 연습에 나오는 차와 포 판은 apps/web endgame-practice-a.test.ts가 본다
describe("장기 끝내기 승패표: 이기는 수와 버티는 받기", () => {
  it("이기는 수는 남은 수를 늘 줄이고, 한은 가장 빠른 수 뒤에 외통까지 가장 먼 받기를 고른다", () => {
    // 차 하나, 한 궁 15와 사 24, 빅장 금지: 외통까지 11수
    const board = place({ "15": "hK", "24": "hA", "93": "cR", "96": "cK" });
    expect(endgameDistance(board, "c", "forbidden")).toBe(11);
    const moves = winningMoves(board, "forbidden");
    expect(moves.length).toBeGreaterThan(0);
    for (const m of moves) expect(m.left).toBeLessThan(11);
    // 외통하는 길은 지키지만 남은 수가 줄지 않는 수가 있어도 이기는 수에 넣지 않는다
    const all = legalMoves(board, "c", true).map((m) =>
      endgameDistance(applyMove(board, m), "h", "forbidden"),
    );
    expect(Math.max(...all.map((left) => left ?? -1))).toBeGreaterThan(11);

    const best = fastestMoves(board, "forbidden")[0] as Move;
    const after = applyMove(board, best);
    const replies = [
      ...legalMoves(after, "h", true).map((m) => applyMove(after, m)),
      [...after],
    ].map((b) => endgameDistance(b, "c", "forbidden") ?? -1);
    // 한의 받기 가운데 가장 먼 것은 9수이고, 고른 받기가 그 9수다. 더 빨리 외통되는 받기도 있다
    expect(Math.max(...replies)).toBe(9);
    expect(Math.min(...replies)).toBe(3);
    const { move, left } = longestDefense(after, "forbidden");
    expect(left).toBe(9);
    const chosen = move ? applyMove(after, move) : after;
    expect(endgameDistance(chosen, "c", "forbidden")).toBe(9);
  });

  it("빅장이 점수로 끝나는 규칙이면 한은 오래 버티는 받기보다 빅장으로 외통을 면하는 받기를 고른다", () => {
    // 졸 둘, 한 궁 15, 초 궁 84. 한 궁이 14로 가면 빅장이고, 다른 받기는 3수나 5수 뒤 외통된다
    const board = place({ "15": "hK", "35": "cP", "37": "cP", "84": "cK" });
    const others = legalMoves(board, "h")
      .map((m) => applyMove(board, m))
      .filter((b) => !kingsFacing(b))
      .concat([[...board]])
      .map((b) => endgameDistance(b, "c", "score"));
    expect(others.sort()).toEqual([3, 5]);
    expect(longestDefense(board, "score")).toEqual({
      move: { from: pointAt("15"), to: pointAt("14") },
      left: null,
    });
  });
});
