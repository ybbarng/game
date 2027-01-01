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
  explainOutside,
  KING_WAY_HINT,
  type KingWay,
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

/** 흑 차례인 킹+폰 대 킹 판을 백이 이기나(승패표) */
const whiteWins = ({ board }: Position): boolean =>
  board.includes("wP") &&
  kpkWins(1, kingOf(board, "w"), kingOf(board, "b"), board.indexOf("wP"));

const row = (at: number) => at >> 3;
const pawnOf = (pos: Position) => pos.board.indexOf("wP");

/** 그 수 뒤 두 킹이 같은 가로줄이나 세로줄에서 `between`칸을 띄우고 마주 서나 */
const facesWith =
  (between: number) =>
  (pos: Position, m: Move): boolean => {
    const bk = kingOf(pos.board, "b");
    const dx = Math.abs((m.to % 8) - (bk % 8));
    const dy = Math.abs(row(m.to) - row(bk));
    return Math.min(dx, dy) === 0 && Math.max(dx, dy) === between + 1;
  };

/** 그 수 뒤 흑이 어떻게 받아도 백 킹이 폰보다 앞 가로줄로 나갈 수 있나(나간 판은 `after`에 맞아야 한다) */
const stepsAhead = (
  pos: Position,
  m: Move,
  after: (next: Position) => boolean = () => true,
): boolean => {
  const moved = applyMove(pos, m);
  return legalMoves(moved).every((reply) => {
    const mine = applyMove(moved, reply);
    return legalMoves(mine).some(
      (w) =>
        mine.board[w.from] === "wK" &&
        row(w.to) < row(pawnOf(pos)) &&
        after(applyMove(mine, w)),
    );
  });
};

/** 도움말마다, 킹 수가 그 말에 맞나 */
const SAID: Record<KingWay, (pos: Position, m: Move) => boolean> = {
  facing: facesWith(1),
  farFacing: facesWith(3),
  ahead: (pos, m) =>
    Math.abs((m.to % 8) - (pawnOf(pos) % 8)) === 1 &&
    row(m.to) < row(pawnOf(pos)),
  around: (pos, m) => stepsAhead(pos, m),
};

describe("킹과 폰", () => {
  it("정답 밖의 모든 첫 수는 백이 이기지 못해 비긴다", () => {
    for (const { id, pos, answer } of kingPawn) {
      const winning = legalMoves(pos).filter((m) =>
        whiteWins(applyMove(pos, m)),
      );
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

  it("도움말의 말에 맞는 킹 수는 정답 하나뿐이다", () => {
    for (const { id, pos, answer } of kingPawn) {
      const way = kingWay(pos, answer);
      const fits = legalMoves(pos).filter(
        (m) => pos.board[m.from] === "wK" && SAID[way](pos, m),
      );
      expect({ id, way, fits: sans(pos, fits) }).toEqual({
        id,
        way,
        fits: sans(pos, [answer]),
      });
    }
  });

  it("옆으로 돌아 나가는 판에서는 흑이 어떻게 받아도 다음 수에 폰보다 앞 가로줄로 나가 이긴다", () => {
    const around = kingPawn.filter(
      ({ pos, answer }) => kingWay(pos, answer) === "around",
    );
    expect(around.length).toBeGreaterThan(0);
    for (const { id, pos, answer } of around)
      expect({ id, wins: stepsAhead(pos, answer, whiteWins) }).toEqual({
        id,
        wins: true,
      });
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

  it("해설은 흑 킹이 폰을 바로 잡을 수 있고 밀어도 바로 잡히는 판에서만 그렇다고 한다", () => {
    const rows = outside.map(({ id, pos, answer }) => {
      const pawn = outsidePawnOf(pos.board);
      if (pawn === null) throw new Error(`${id}: 바깥 패스 폰이 없다`);
      // 5번은 흑 킹이 폰 앞을 막아 밀 수 없다
      const push = legalMoves(pos).find((m) => m.from === pawn);
      return {
        id,
        told: explainOutside(pos, answer).some((l) =>
          l.includes("한 칸 밀어도 흑 킹에게 바로 잡혀요"),
        ),
        caught:
          canTake({ ...pos, turn: "b", ep: null }, pawn) &&
          push !== undefined &&
          canTake(applyMove(pos, push), push.to),
      };
    });
    expect(rows.filter((r) => r.told !== r.caught)).toEqual([]);
    expect(rows.filter((r) => r.told).map((r) => r.id)).toEqual([
      "outside-pawn-2",
      "outside-pawn-3",
    ]);
  });
});
