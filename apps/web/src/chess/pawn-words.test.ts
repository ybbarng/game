/**
 * 「킹과 폰」·「바깥 패스 폰」의 틀린 수 글·해설·도움말이 판에서 참인지.
 * 바깥 패스 폰의 「그 수로는 이기지 못해요.」는 outside-suite.ts가 끝까지 읽어 본다
 */
import { kpkWins } from "@game/chess-ai";
import {
  applyMove,
  kingOf,
  legalMoves,
  type Move,
  moveToSan,
  type Position,
  parseFen,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS } from "./puzzles";
import {
  canTake,
  explainEndgame,
  KING_WAY_HINT,
  kingWay,
  outsidePawnOf,
  solutionMove,
} from "./study";

const puzzlesOf = (id: string) => {
  const set = CHESS_PUZZLE_SETS.find((s) => s.id === id);
  if (!set) throw new Error(`${id} 묶음이 없다`);
  return set.puzzles.map((p) => {
    const pos = parseFen(p.fen);
    return { id: p.id, pos, answer: solutionMove(p) };
  });
};
const kingPawn = puzzlesOf("king-pawn");
const outside = puzzlesOf("outside-pawn");

const sans = (pos: Position, moves: readonly Move[]) =>
  moves.map((m) => moveToSan(pos, m));

describe("킹과 폰", () => {
  it("정답 밖의 모든 첫 수는 백이 이기지 못해 비긴다", () => {
    for (const { id, pos, answer } of kingPawn) {
      const winning = legalMoves(pos).filter((m) => {
        const { board } = applyMove(pos, m);
        return kpkWins(
          1,
          kingOf(board, "w"),
          kingOf(board, "b"),
          board.indexOf("wP"),
        );
      });
      expect({ id, winning: sans(pos, winning) }).toEqual({
        id,
        winning: sans(pos, [answer]),
      });
    }
  });

  it("폰부터 밀면 바로 잡히는 판에서만 해설이 폰을 잡힌다고 한다", () => {
    const told = kingPawn.filter(({ pos, answer }) =>
      explainEndgame(pos, answer).some((l) => l.includes("바로 폰을 잡아")),
    );
    const taken = kingPawn.filter(({ pos }) => {
      const pawn = pos.board.indexOf("wP");
      const push = legalMoves(pos).find(
        (m) => m.to === pawn - 8 && m.from === pawn,
      );
      return push !== undefined && canTake(applyMove(pos, push), push.to);
    });
    expect(taken.map((p) => p.id)).toEqual(["king-pawn-10"]);
    expect(told.map((p) => p.id)).toEqual(taken.map((p) => p.id));
  });

  it("옆으로 돌아 나가라는 도움말의 정답 자리에서는 폰 바로 앞 칸에 들어갈 수 있다", () => {
    const around = kingPawn.filter(
      ({ pos, answer }) => kingWay(pos, answer) === "around",
    );
    expect(around.length).toBeGreaterThan(0);
    for (const { id, pos, answer } of around) {
      const front = pos.board.indexOf("wP") - 8;
      const near =
        Math.abs((answer.to % 8) - (front % 8)) <= 1 &&
        Math.abs((answer.to >> 3) - (front >> 3)) <= 1;
      expect({ id, near }).toEqual({ id, near: true });
    }
  });

  it("폰보다 앞 가로줄에 서라는 도움말은 정답 자리가 폰보다 앞 가로줄인 판에서만 나온다", () => {
    const rows = kingPawn
      .map(({ id, pos, answer }) => ({
        id,
        way: kingWay(pos, answer),
        ahead: answer.to >> 3 < pos.board.indexOf("wP") >> 3,
      }))
      .filter((r) => r.way === "ahead" || r.way === "around");
    expect(rows.filter((r) => r.ahead !== (r.way === "ahead"))).toEqual([]);
  });

  it("도움말은 네 갈래가 모두 나오고 갈래마다 글이 다르다", () => {
    const ways = new Set(kingPawn.map((p) => kingWay(p.pos, p.answer)));
    expect([...ways].sort()).toEqual(Object.keys(KING_WAY_HINT).sort());
    expect(new Set(Object.values(KING_WAY_HINT)).size).toBe(ways.size);
  });
});

describe("바깥 패스 폰", () => {
  it("흑 킹이 폰을 바로 잡을 수 있고 밀면 잡히지 않는 판에서만 정답이 폰 밀기다", () => {
    const rows = outside.map(({ id, pos, answer }) => {
      const pawn = outsidePawnOf(pos.board);
      if (pawn === null) throw new Error(`${id}: 바깥 패스 폰이 없다`);
      const push = legalMoves(pos).find((m) => m.from === pawn);
      const hinted =
        canTake({ ...pos, turn: "b", ep: null }, pawn) &&
        push !== undefined &&
        !canTake(applyMove(pos, push), push.to);
      return { id, hinted, pushes: answer.from === pawn };
    });
    expect(rows.filter((r) => r.hinted !== r.pushes)).toEqual([]);
    expect(rows.filter((r) => r.pushes)).toHaveLength(2);
  });
});
