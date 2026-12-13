import {
  fivePoints,
  pointAt,
  pointName,
  winningFirstMoves,
} from "@game/omok-engine";
import { describe, expect, it } from "vitest";

import { OMOK_PUZZLE_SETS, type OmokPuzzle } from "./puzzles";
import {
  explainSolved,
  judgeMove,
  mainLine,
  meOf,
  puzzleState,
  replyFor,
  trapsOf,
  variantOf,
} from "./study";

type Attack = Extract<OmokPuzzle, { kind: "attack" }>;

const all = OMOK_PUZZLE_SETS.flatMap((s) => s.puzzles);
const attacks = all.filter((p): p is Attack => p.kind === "attack");
const fourAttacks = attacks.filter((p) => !p.threes);
const rows = <T extends { id: string }>(ps: T[]) =>
  ps.map((p) => [p.id, p] as const);
const names = (ps: number[]) => ps.map(pointName);

describe("오목 문제 데이터", () => {
  it("문제 번호는 겹치지 않고, 묶음마다 다섯 개 이상이다", () => {
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length);
    for (const set of OMOK_PUZZLE_SETS)
      expect(set.puzzles.length).toBeGreaterThanOrEqual(5);
  });

  it.each(rows(all))(
    "%s: 내가 둘 차례(금지로 이기기만 백, 그 밖은 흑)이고, 상대는 바로 다섯을 만들 수 없다",
    (_id, p) => {
      const state = puzzleState(p);
      const me = meOf(p);
      expect(state.blackSeat).toBe(me === 1 ? 0 : 1);
      expect(state.moves.length % 2).toBe(me === 1 ? 0 : 1);
      expect(fivePoints(state.board, me === 1 ? 2 : 1, variantOf(p))).toEqual(
        [],
      );
    },
  );
});

describe("공격 문제(사로 몰아 이기기)", () => {
  it.each(rows(fourAttacks))(
    "%s: 정해진 수 안에 이기는 첫 수는 정답 하나뿐이고, 더 빨리는 못 이긴다",
    (_id, p) => {
      const { board } = puzzleState(p);
      expect(names(winningFirstMoves(board, 1, variantOf(p), p.moves))).toEqual(
        [p.solution],
      );
      if (p.moves > 1)
        expect(winningFirstMoves(board, 1, variantOf(p), p.moves - 1)).toEqual(
          [],
        );
    },
  );

  it.each(rows(fourAttacks))(
    "%s: 바른 수순을 따라 두면 다섯으로 끝나고, 해설이 수마다 있다",
    (_id, p) => {
      const line = mainLine(p);
      expect(line).toHaveLength(2 * p.moves - 1);
      const board = [...puzzleState(p).board];
      line.forEach((move, i) => {
        if (i % 2 === 0) {
          const verdict = judgeMove(p, board, move, i / 2);
          expect(verdict).toBe(i === line.length - 1 ? "solved" : "next");
          board[move] = 1;
        } else {
          expect(replyFor(p, board)).toBe(move);
          board[move] = 2;
        }
      });
      expect(explainSolved(p)).toHaveLength(
        p.moves + trapsOf(p).length + (p.race ? 1 : 0),
      );
    },
  );

  it("렌주 문제는 금지가 없다면 이겼을 흑 자리(함정)가 있고, 그 자리는 정답이 아니다", () => {
    const renju = attacks.filter((p) => p.id.startsWith("renju-"));
    expect(renju).toHaveLength(10);
    for (const p of renju) {
      const traps = trapsOf(p);
      expect(traps.length).toBeGreaterThan(0);
      expect(traps.map((t) => pointName(t.at))).not.toContain(p.solution);
    }
  });

  it("정답이 아닌 첫 수는 틀렸다고 한다", () => {
    for (const p of fourAttacks) {
      const { board } = puzzleState(p);
      const wrong = board.findIndex(
        (c, at) => c === 0 && at !== pointAt(p.solution),
      );
      expect(judgeMove(p, board, wrong, 0)).toBe("wrong");
    }
  });
});
