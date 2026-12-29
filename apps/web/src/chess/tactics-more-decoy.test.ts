// @vitest-environment node
// 전술 더하기 둘째 묶음: 끌어들이기의 기물을 얻는 문제. 증명 방법은 tactics-suite.ts

import {
  applyMove,
  inCheck,
  legalMoves,
  type Move,
  moveToSan,
  type Position,
  parseFen,
  sanToMove,
  squareName,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS, type ChessPuzzle } from "./puzzles";
import { puzzleState, solutionMove } from "./study";
import { lureWin, otherLures, tacticsOf } from "./tactics";
import { tacticSuite } from "./tactics-suite";

tacticSuite(["decoy"], true, true);

type TacticPuzzle = Extract<ChessPuzzle, { kind: "tactic" }>;

const SET = CHESS_PUZZLE_SETS.find((s) => s.id === "decoy");
const PUZZLES = (SET?.puzzles ?? []).filter(
  (p): p is TacticPuzzle => p.kind === "tactic",
);

/** 백 나이트가 흑 킹과 퀸을 한 수로 함께 노리는 수들 */
const royalForks = (pos: Position) =>
  legalMoves(pos)
    .filter(
      (m) =>
        pos.board[m.from] === "wN" &&
        tacticsOf(pos, m).some(
          (s) =>
            s.tactic === "fork" &&
            ["bK", "bQ"].every((c) =>
              s.targets.some((t) => pos.board[t] === c),
            ),
        ),
    )
    .map((m) => moveToSan(pos, m));

const mates = (pos: Position) =>
  legalMoves(pos).some((m) => moveToSan(pos, m).endsWith("#"));

describe("끌어들이기 묶음 소개", () => {
  it("소개대로 처음 판에는 나이트로 흑 킹과 퀸을 함께 노리는 수가 없고, 흑이 내준 기물을 잡으면 생긴다", () => {
    expect(SET?.summary).toContain(
      "지금 자리에서는 내 나이트의 포크에 걸리지 않아도, 둘 가운데 하나가 다른 칸으로 옮겨 가면 걸릴 때가 있어요",
    );
    expect(PUZZLES.length).toBeGreaterThan(0);
    const rows = PUZZLES.map((p) => {
      const pos = puzzleState(p).position;
      const move = solutionMove(p);
      const after = applyMove(pos, move);
      const taken = legalMoves(after)
        .filter((r) => r.to === move.to)
        .map((r) => ({
          pulled: ["bK", "bQ"].includes(after.board[r.from] ?? ""),
          forks: royalForks(applyMove(after, r)).length > 0,
        }));
      return { id: p.id, before: royalForks(pos), taken };
    });
    expect(rows).toEqual(
      PUZZLES.map((p) => ({
        id: p.id,
        before: [],
        taken: [{ pulled: true, forks: true }],
      })),
    );
  });

  it.each(PUZZLES.map((p) => [p.id, p] as const))(
    "%s: 흑이 내준 기물을 잡으면 어떻게 두어도 백 나이트가 퀸을 잡고, 잡지 않으면 백이 바로 메이트한다",
    (_id, p) => {
      const pos = puzzleState(p).position;
      const move = solutionMove(p);
      const line = p.line as NonNullable<typeof p.line>;
      expect(lureWin(pos, move, line)?.kind).toBe("Q");
      const after = applyMove(pos, move);
      const stay = legalMoves(after).filter((r) => r.to !== move.to);
      expect(
        stay
          .filter((r) => !mates(applyMove(after, r)))
          .map((r) => moveToSan(after, r)),
      ).toEqual([]);
    },
  );
});

describe("끌어들이기 묶음: 다른 체크", () => {
  // 나이트가 아닌 기물로 하는 체크가 정답 하나뿐이면, 전술을 몰라도 그 체크만 고르면 맞는다(2026-12-27 HQ 리뷰)
  it.each(PUZZLES.map((p) => [p.id, p] as const))(
    "%s: 나이트가 아닌 기물로 빈칸에 가서 하는 체크가 정답 말고도 있고, 해설이 든 흑의 받기 뒤에는 포크도 메이트도 없다",
    (_id, p) => {
      const pos = puzzleState(p).position;
      const rows = otherLures(pos, solutionMove(p));
      expect(rows.length).toBeGreaterThan(0);
      for (const { check, reply } of rows) {
        expect(pos.board[check.from]).not.toBe("wN");
        const after = applyMove(pos, check);
        expect(inCheck(after.board, "b")).toBe(true);
        expect(legalMoves(after)).toContainEqual(reply);
        const next = applyMove(after, reply as Move);
        expect([royalForks(next), mates(next)]).toEqual([[], false]);
      }
    },
  );

  it("다른 체크가 메이트라 흑의 받기가 없으면, 안 되는 까닭이 없다고 알린다", () => {
    const pos = parseFen("6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 30");
    const rows = otherLures(pos, sanToMove(pos, "Ra2") as Move);
    expect(rows.map((r) => [squareName(r.check.to), r.reply])).toEqual([
      ["a8", null],
    ]);
  });

  it("다른 체크를 어떻게 받아도 백이 바로 메이트하면, 받기로 들지 않는다(Rb7+ 뒤 Kg8·Kh8 모두 Ra8#)", () => {
    const pos = parseFen("8/7k/R7/8/8/8/8/1R2K3 w - - 0 30");
    const rows = otherLures(pos, sanToMove(pos, "Ra7+") as Move);
    expect(rows.find((r) => squareName(r.check.to) === "b7")?.reply).toBeNull();
  });
});
