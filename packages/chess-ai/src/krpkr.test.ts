import { legalMoves, parseFen, toFen } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import {
  inCheckSide,
  playRook,
  type RookEnding,
  rookCells,
  rookMoves,
  toRookEnding,
} from "./krpkr";
import { rookOutcome } from "./rook-ending";

const fenOf = (s: RookEnding) =>
  toFen({
    board: rookCells(s) as never,
    turn: s.turn,
    castling: "",
    ep: null,
    halfmove: 0,
    fullmove: 1,
  });

const fromFen = (fen: string): RookEnding => {
  const pos = parseFen(fen);
  const s = toRookEnding(pos.board, pos.turn);
  if (!s) throw new Error(`룩 끝내기 판이 아니다: ${fen}`);
  return s;
};

/** 놓일 수 있는 판 가운데 칸 번호로 고르게 뽑은 표본(늘 같은 판). 폰 편·둘 차례를 번갈아 */
function samples(): RookEnding[] {
  const out: RookEnding[] = [];
  let n = 0;
  for (let wk = 0; wk < 64; wk += 7)
    for (let bk = 3; bk < 64; bk += 11)
      for (let wr = 1; wr < 64; wr += 13)
        for (let br = 5; br < 64; br += 9)
          for (let p = 9; p < 55; p += 5) {
            n++;
            const s: RookEnding = {
              wk,
              bk,
              wr,
              br,
              p,
              pawn: n % 2 ? "w" : "b",
              turn: n % 3 ? "w" : "b",
              queen: -1,
            };
            const sq = [wk, bk, wr, br, p];
            if (new Set(sq).size !== 5) continue;
            if (
              Math.max(
                Math.abs((wk & 7) - (bk & 7)),
                Math.abs((wk >> 3) - (bk >> 3)),
              ) <= 1
            )
              continue;
            if (inCheckSide(s, s.turn === "w" ? "b" : "w")) continue;
            out.push(s);
          }
  return out;
}

describe("킹+룩+폰 대 킹+룩 수 만들기", () => {
  it("표본 판마다 둘 수 있는 수가 엔진(승급은 퀸만)과 같다", () => {
    const list = samples();
    expect(list.length).toBeGreaterThan(300);
    for (const s of list) {
      const pos = parseFen(fenOf(s));
      const engine = legalMoves(pos)
        .filter((m) => !m.promotion || m.promotion === "Q")
        .map((m) => `${m.from}-${m.to}`)
        .sort();
      const ours = rookMoves(s)
        .map((m) => `${m.from}-${m.to}`)
        .sort();
      expect(ours, fenOf(s)).toEqual(engine);
    }
  });

  it("끝줄에 닿은 폰은 퀸이 되고, 잡힌 기물은 판에서 빠진다", () => {
    const s = fromFen("8/1P1k4/8/8/8/8/r7/1K3R2 w - - 0 1");
    const a = playRook(s, { from: s.p, to: s.p - 8 });
    expect(a.queen).toBe(s.p - 8);
    expect(a.p).toBe(-1);
    const t = fromFen("8/1P1k4/8/8/8/8/r7/RK6 w - - 0 1");
    const b = playRook(t, { from: t.wr, to: t.br });
    expect(b.br).toBe(-1);
    expect(b.wr).toBe(t.br);
  });
});

describe("끝 판", () => {
  it("흑이 잡을 수 없는 퀸이 생기면 폰 편 이김", () => {
    const s = fromFen("8/1P1k4/8/8/8/8/r7/1K3R2 w - - 0 1");
    expect(rookOutcome(playRook(s, { from: s.p, to: s.p - 8 }))).toBe("win");
  });

  it("흑 룩이 지키지 않은 퀸을 바로 잡을 수 있으면 아직 모른다", () => {
    const s = fromFen("8/1P1k4/8/8/8/8/1r6/K4R2 w - - 0 1");
    expect(rookOutcome(playRook(s, { from: s.p, to: s.p - 8 }))).toBeNull();
  });

  it("폰이 사라진 룩 대 룩은 비김, 룩 하나 대 킹은 룩 편 이김", () => {
    expect(rookOutcome(fromFen("8/3k3r/8/8/8/8/8/1K3R2 w - - 0 1"))).toBe(
      "hold",
    );
    // 둘 차례가 지키지 않은 상대 룩을 바로 잡을 수 있으면 아직 끝나지 않았다
    expect(rookOutcome(fromFen("8/3k4/8/8/8/8/r7/1K3R2 w - - 0 1"))).toBeNull();
    // 백이 흑 룩을 잡은 뒤: 킹+룩+폰 대 킹
    expect(rookOutcome(fromFen("8/1P1k4/8/8/8/8/8/1K3R2 b - - 0 1"))).toBe(
      "win",
    );
  });

  it("룩이 둘 다 사라지면 킹+폰 대 킹 승패표로 정한다", () => {
    // 흑 폰 e4, 흑 킹 f3(이기는 칸), 백 킹 e1: 흑이 이긴다
    expect(rookOutcome(fromFen("8/8/8/8/4p3/5k2/8/4K3 w - - 0 1"))).toBe("win");
    // 백 킹이 폰 바로 앞에서 마주 보면 비긴다
    expect(rookOutcome(fromFen("8/8/8/8/4k3/4p3/8/4K3 w - - 0 1"))).toBe(
      "hold",
    );
  });

  it("메이트와 스테일메이트", () => {
    // 흑 킹 a8을 b6 킹과 8번째 가로줄 룩이 메이트
    expect(rookOutcome(fromFen("R1k5/8/2K5/8/8/8/1P6/7r b - - 0 1"))).toBe(
      "win",
    );
  });
});
