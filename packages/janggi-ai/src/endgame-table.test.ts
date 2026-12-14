import {
  applyMove,
  type Cell,
  legalMoves,
  type Move,
  pointAt,
} from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import { checkTable, referenceValue } from "./endgame-check";
import {
  endgameDistance,
  fastestMoves,
  indexOfBoard,
  longestDefense,
  materialKey,
  winningMoves,
} from "./endgame-table";

/** 자리 이름으로 판을 놓는다 */
const place = (pieces: Record<string, Cell>): Cell[] => {
  const board = new Array<Cell>(90).fill("");
  for (const [name, cell] of Object.entries(pieces))
    board[pointAt(name)] = cell;
  return board;
};

describe("장기 끝내기 승패표", () => {
  it("조합 이름은 공격 기물 차례와 상관없이 같다", () => {
    expect(materialKey({ attack: ["A", "R"], guards: 1 })).toBe("R+A/1");
    expect(materialKey({ attack: ["R", "A"], guards: 1 })).toBe("R+A/1");
  });

  it("같은 종류 둘은 어느 차례로 놓아도 같은 판 번호다", () => {
    const m = { attack: ["R", "R"] as const, guards: 2 as const };
    const a = place({
      "95": "cK",
      "25": "hK",
      "14": "hA",
      "16": "hA",
      "41": "cR",
      "59": "cR",
    });
    const b = place({
      "95": "cK",
      "25": "hK",
      "16": "hA",
      "14": "hA",
      "59": "cR",
      "41": "cR",
    });
    expect(indexOfBoard(m, a, "c")).toBe(indexOfBoard(m, b, "c"));
  });

  for (const rule of ["score", "forbidden"] as const)
    for (const m of [
      { attack: ["R"] as const, guards: 0 as const },
      { attack: ["N"] as const, guards: 1 as const },
      { attack: ["C", "A"] as const, guards: 0 as const },
      { attack: ["P", "P"] as const, guards: 0 as const },
    ])
      it(`${materialKey(m)} ${rule}: 고른 판마다 표 값이 엔진 규칙으로 다시 센 값과 같다`, () => {
        // 판 번호를 듬성듬성 골라(겹치지 않는 간격) 엔진으로 다시 센다. bench는 모든 판을 본다
        const r = checkTable(m, rule, 97, 13);
        expect(r.checked).toBeGreaterThan(50);
        expect(r.first).toBeNull();
        expect(r.mismatches).toBe(0);
      });

  it("외통된 판은 0수, 한 수 외통이 있는 판은 1수다", () => {
    // 수 배우기 「한 수 외통」 첫 문제: 차 48을 44로 옮기면 차 15와 함께 한 궁 24를 외통한다
    const before = place({ "15": "cR", "24": "hK", "48": "cR", "96": "cK" });
    const mated = place({ "15": "cR", "24": "hK", "44": "cR", "96": "cK" });
    expect(referenceValue(mated, "h", "score")).toBe(1);
    expect(endgameDistance(mated, "h", "score")).toBe(0);
    expect(endgameDistance(before, "c", "score")).toBe(1);
    expect(fastestMoves(before, "score")).toEqual([
      { from: pointAt("48"), to: pointAt("44") },
    ]);
  });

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
