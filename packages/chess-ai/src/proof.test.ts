// 되풀이를 아는 증명 탐색(proof.ts): 되풀이·스테일메이트는 증명된 0, 메이트는 메이트 값(표의 메이트 거리와 같다),
// 깊이가 모자라면 판 값이 아니라 「모름」 구간, 끝내기 표로 닫는 판은 색을 뒤집어도 킹+폰 표와 같다.
import {
  applyMove,
  inCheck,
  type legalMoves,
  parseFen,
  positionKey,
  sanToMove,
  squareAt,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { kpkWins } from "./kpk";
import {
  newProofContext,
  PROOF_INF,
  proveMove,
  proveNegamax,
  tablebaseBoardOf,
  tablebaseLeaf,
} from "./proof";
import { MATE } from "./search";

const full = (fen: string, depth: number) =>
  proveNegamax(parseFen(fen), depth, -PROOF_INF, PROOF_INF, newProofContext());

const moveOf = (fen: string, san: string) => {
  const m = sanToMove(parseFen(fen), san);
  if (!m) throw new Error(`둘 수 없는 수 ${san}`);
  return m;
};

describe("끝판", () => {
  it("스테일메이트 판(흑 Ka8, 백 Kb6·Qc7, 흑 차례)은 깊이 없이도 증명된 0이다", () => {
    expect(full("k7/2Q5/1K6/8/8/8/8/8 b - - 0 1", 0)).toEqual({ lo: 0, hi: 0 });
  });

  it("메이트된 판은 −MATE + 플라이다", () => {
    // 흑 Ka8, 백 Kb6·Rh8: 흑이 메이트됐다
    expect(full("k6R/8/1K6/8/8/8/8/8 b - - 0 1", 0)).toEqual({
      lo: -MATE + 1,
      hi: -MATE + 1,
    });
  });

  it("지나온 길에 있던 판이 다시 나오면 증명된 0이다(되풀이 비김)", () => {
    const pos = parseFen("6k1/8/8/8/8/8/5PPP/3Q2K1 w - - 0 1");
    const ctx = newProofContext({ history: [positionKey(pos)] });
    expect(proveNegamax(pos, 5, -PROOF_INF, PROOF_INF, ctx)).toEqual({
      lo: 0,
      hi: 0,
    });
  });
});

describe("메이트 값", () => {
  it("한 수 메이트(Rh8#)는 수를 둔 편에서 MATE − 2이고 표로 센 값과 같다", () => {
    const fen = "k7/8/1K6/8/8/8/8/7R w - - 0 1";
    const r = proveMove(parseFen(fen), moveOf(fen, "Rh8#"), {
      maxDepth: 4,
      goal: "exact",
    });
    expect(r.value).toEqual({ lo: MATE - 2, hi: MATE - 2 });
    expect(tablebaseLeaf(parseFen(fen), 1)).toBe(MATE - 2);
  });

  it("두 수 메이트 판(킹+룩 대 킹)은 판 값 없이 메이트 값으로 닫히고, 그 값이 표의 메이트 거리와 같다", () => {
    const fen = "k7/8/2K5/8/8/8/8/7R w - - 0 1";
    const v = full(fen, 4);
    expect(v).toEqual({ lo: MATE - 4, hi: MATE - 4 });
    expect(tablebaseLeaf(parseFen(fen), 1)).toBe(MATE - 4);
  });

  it("깊이가 모자라면 판 값 대신 메이트 거리로 정해지는 「모름」 구간을 돌려준다(두 수 메이트를 두 플라이로 보면 한 수 메이트는 없다는 것만 안다)", () => {
    const v = full("k7/8/2K5/8/8/8/8/7R w - - 0 1", 2);
    expect(v).toEqual({ lo: -MATE + 5, hi: MATE - 4 });
  });
});

describe("무한 체크(되풀이)", () => {
  // 영어 위키백과 「Perpetual check」의 Reinfeld 판: 흑이 룩·비숍·폰을 더 가졌지만 백 퀸이 끝없이 체크한다
  const REINFELD = "6k1/6p1/8/6KQ/1r6/q2b4/8/8 w - - 0 1";
  const onlyWhiteChecks = (
    pos: ReturnType<typeof parseFen>,
    ms: ReturnType<typeof legalMoves>,
  ) =>
    pos.turn === "w"
      ? ms.filter((m) => {
          const next = applyMove(pos, m);
          return inCheck(next.board, next.turn);
        })
      : ms;

  it("백이 체크만 두어도 1.Qe8+ Kh7 2.Qh5+ Kg8 3.Qe8+로 같은 판이 되풀이되어 지지 않는다(0 이상이 증명됨)", () => {
    const pos = parseFen(REINFELD);
    const r = proveMove(pos, moveOf(REINFELD, "Qe8+"), {
      maxDepth: 8,
      movesOf: onlyWhiteChecks,
      goal: "hold",
    });
    expect(r.value.lo).toBe(0);
    // 처음 판으로 돌아오는 것은 넷째 플라이(1.Qe8+ Kh7 2.Qh5+ Kg8)다
    expect(r.depth).toBe(4);
  });

  it("되풀이가 나오기 전 깊이(셋째 플라이)까지만 보면 0이 증명되지 않고 메이트 거리 끝의 「모름」이다", () => {
    const pos = parseFen(REINFELD);
    const r = proveMove(pos, moveOf(REINFELD, "Qe8+"), {
      maxDepth: 3,
      movesOf: onlyWhiteChecks,
      goal: "hold",
    });
    expect(r.value).toEqual({ lo: -MATE + 5, hi: MATE - 6 });
  });
});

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
