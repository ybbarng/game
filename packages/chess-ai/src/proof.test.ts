// 되풀이를 아는 증명 탐색(proof.ts): 되풀이·스테일메이트는 증명된 0, 메이트는 메이트 값(표의 메이트 거리와 같다),
// 깊이가 모자라면 판 값이 아니라 「모름」 구간, 한 편의 수를 좁혀 읽으면 둘 수가 없는 편은 그 판에서 진다.
import {
  applyMove,
  inCheck,
  type legalMoves,
  parseFen,
  positionKey,
  sanToMove,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { newProofContext, PROOF_INF, proveMove, proveNegamax } from "./proof";
import { MATE } from "./search";
import { tablebaseLeaf } from "./tablebase-probe";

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

  it("좁은 창(−1, 1)에서 먼저 읽은 수로 자르면, 위 끝을 넓혀 더 빠른 메이트(뒤에 읽을 Rh8#)까지 구간에 품는다", () => {
    // 백 Kb6·Rh4, 흑 Ka8·Pa4: 잡으며 체크하는 Rxa4+가 먼저 읽히고 표로 이김이 바로 증명돼 자른다. 참값은 한 수 메이트 Rh8#
    const pos = parseFen("k7/8/1K6/8/p6R/8/8/8 w - - 0 1");
    // 기물 셋 판만 표로 닫는다(기물 넷 표는 만들기 무겁다)
    const leaf = (p: typeof pos, ply: number) =>
      p.board.filter((c) => c !== "").length <= 3
        ? tablebaseLeaf(p, ply)
        : null;
    const truth = proveNegamax(
      pos,
      2,
      -PROOF_INF,
      PROOF_INF,
      newProofContext({ leaf }),
    );
    expect(truth).toEqual({ lo: MATE - 2, hi: MATE - 2 });
    const cut = proveNegamax(pos, 2, -1, 1, newProofContext({ leaf }));
    // 자른 뒤 위 끝은 이 판에서 나올 수 있는 가장 큰 값(한 플라이 뒤 메이트)이다
    expect(cut.hi).toBe(MATE - 2);
    expect(cut.lo).toBeGreaterThan(0);
    expect(cut.lo).toBeLessThan(MATE - 2);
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

  it("수를 체크로 좁힌 편이 체크할 수 없으면, 깊이가 남지 않아도 그 판에서 메이트된 값이다(「모름」이 아니다)", () => {
    // 백 Ka1·Pa2, 흑 Kh8: 백에게 체크하는 수가 없다
    const pos = parseFen("7k/8/8/8/8/8/P7/K7 w - - 0 1");
    const ctx = newProofContext({ movesOf: onlyWhiteChecks });
    expect(proveNegamax(pos, 0, -PROOF_INF, PROOF_INF, ctx)).toEqual({
      lo: -MATE + 1,
      hi: -MATE + 1,
    });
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
