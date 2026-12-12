// 끝내기 표로 판 값 읽기(tablebase-probe.ts): 백에만 폰이 있으면 판을 뒤집고 색을 바꿔 읽고, 그 값이 킹+폰 표(kpk.ts)와 같으며,
// 표가 다루지 않는 판은 닫지 않는다.
import { parseFen, squareAt } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { kpkWins } from "./kpk";
import { tablebaseBoardOf, tablebaseLeaf } from "./tablebase-probe";

describe("끝내기 표로 닫기", () => {
  it("백에만 폰이 있으면 판을 뒤집고 색을 바꿔 표 판으로 옮긴다", () => {
    const tb = tablebaseBoardOf(parseFen("8/8/8/4k3/8/8/4P3/4K3 w - - 0 1"));
    expect(tb?.flipped).toBe(true);
    expect(tb?.material).toEqual({ white: null, black: "P" });
    expect(tb?.board).toEqual({
      stm: "b",
      wk: squareAt("e4"),
      bk: squareAt("e8"),
      a: -1,
      b: squareAt("e7"),
    });
  });

  it("뒤집어 센 킹+폰 대 킹의 이김·비김이 킹+폰 표(kpk.ts)와 e·a 세로줄 폰의 모든 판에서 같다", () => {
    let checked = 0;
    let differ = 0;
    for (const file of [0, 4])
      for (let y = 1; y <= 6; y++)
        for (let wk = 0; wk < 64; wk++)
          for (let bk = 0; bk < 64; bk++)
            for (const turn of ["w", "b"] as const) {
              const p = y * 8 + file;
              if (wk === bk || wk === p || bk === p) continue;
              if (
                Math.abs((wk & 7) - (bk & 7)) <= 1 &&
                Math.abs((wk >> 3) - (bk >> 3)) <= 1
              )
                continue;
              const board = Array(64).fill("");
              board[wk] = "wK";
              board[bk] = "bK";
              board[p] = "wP";
              const pos = {
                board,
                turn,
                castling: "",
                ep: null,
                halfmove: 0,
                fullmove: 1,
              };
              // 차례가 아닌 편이 체크를 받는 판은 놓일 수 없다
              if (
                turn === "w" &&
                bk >> 3 === y - 1 &&
                Math.abs((bk & 7) - file) === 1
              )
                continue;
              const v = tablebaseLeaf(pos, 1);
              if (v === null) throw new Error("표로 닫지 못함");
              const whiteWins = turn === "w" ? v > 0 : v < 0;
              checked++;
              if (whiteWins !== kpkWins(turn === "w" ? 0 : 1, wk, bk, p))
                differ++;
            }
    expect(differ).toBe(0);
    expect(checked).toBeGreaterThan(40_000);
  });

  it("기물이 다섯 이상이거나 두 편 모두 폰이면 표로 닫지 않는다", () => {
    expect(
      tablebaseBoardOf(parseFen("4k3/4p3/8/8/8/8/4P3/4K3 w - - 0 1")),
    ).toBeNull();
    expect(
      tablebaseBoardOf(parseFen("4k3/4p3/8/8/8/8/3QP3/4K3 w - - 0 1")),
    ).toBeNull();
  });
});
