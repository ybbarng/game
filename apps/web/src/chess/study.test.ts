// @vitest-environment node
import {
  applyMove,
  inCheck,
  isCheckmate,
  legalMoves,
  type Move,
  mateInOneMoves,
  mateInTwoMoves,
  moveToSan,
  parseFen,
  sanToMove,
  step,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import {
  CHESS_PUZZLE_SETS,
  type ChessPuzzle,
  RETIRED_TACTIC_IDS,
} from "./puzzles";
import { nextMove } from "./reveal";
import {
  defenseFor,
  explainMate,
  judgeMove,
  puzzleState,
  solutionMove,
} from "./study";

const all = CHESS_PUZZLE_SETS.flatMap((s) => s.puzzles);
const rows = (ps: readonly ChessPuzzle[]) => ps.map((p) => [p.id, p] as const);
const mates = all.filter((p) => p.kind === "mate");
const one = mates.filter((p) => p.kind === "mate" && p.mateIn === 1);
const two = mates.filter((p) => p.kind === "mate" && p.mateIn === 2);

describe("체스 문제 데이터", () => {
  it("한 수 10개 이상, 두 수 6개 이상이고 번호가 겹치지 않는다", () => {
    expect(one.length).toBeGreaterThanOrEqual(10);
    expect(two.length).toBeGreaterThanOrEqual(6);
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length);
  });

  it("바꾸거나 뺀 문제의 번호는 다시 쓰지 않는다(기기에 남은 옛 기록이 새 문제에 붙지 않게)", () => {
    const retired = new Set(RETIRED_TACTIC_IDS);
    expect(all.map((p) => p.id).filter((id) => retired.has(id))).toEqual([]);
  });

  it.each(rows(all))(
    "%s: 백이 둘 차례이고, 어느 편도 체크가 아닌 판에서 시작한다",
    (_id, p) => {
      const { position } = puzzleState(p);
      expect(position.turn).toBe("w");
      expect(inCheck(position.board, "w")).toBe(false);
      expect(inCheck(position.board, "b")).toBe(false);
    },
  );
});

describe("메이트 문제", () => {
  it.each(rows(one))("%s: 한 수 메이트는 정답 하나뿐이다", (_id, p) => {
    const { position } = puzzleState(p);
    const found = mateInOneMoves(position).map((m) => moveToSan(position, m));
    expect(found).toEqual([p.solution]);
  });

  it.each(rows(two))(
    "%s: 한 수 메이트는 없고, 두 수 메이트의 첫 수는 정답 하나뿐이다",
    (_id, p) => {
      const { position } = puzzleState(p);
      expect(mateInOneMoves(position)).toEqual([]);
      const found = mateInTwoMoves(position).map((m) => moveToSan(position, m));
      expect(found).toEqual([p.solution]);
    },
  );

  it.each(rows(two))(
    "%s: 정답 보기가 보이는 수를 따라 두면 고수가 받아도 둘째 수에 메이트한다",
    (_id, p) => {
      const state = puzzleState(p);
      expect(nextMove(p, state, 0)).toEqual(solutionMove(p));
      expect(judgeMove(p, state, solutionMove(p), 0)).toBe("next");
      const first = step(state, 0, { type: "move", ...solutionMove(p) });
      if (!first.ok) throw new Error(first.error);
      const reply = defenseFor(first.state);
      const second = step(first.state, 1, reply);
      if (!second.ok) throw new Error(second.error);
      const shown = nextMove(p, second.state, 1) as Move;
      expect(isCheckmate(applyMove(second.state.position, shown))).toBe(true);
      expect(judgeMove(p, second.state, shown, 1)).toBe("solved");
    },
  );

  it.each(rows(all))("%s: 메이트도 정답도 아닌 수는 틀린 수다", (_id, p) => {
    const state = puzzleState(p);
    const answer = solutionMove(p);
    const wrong = legalMoves(state.position).find(
      (m) =>
        m.from !== answer.from && !isCheckmate(applyMove(state.position, m)),
    );
    expect(wrong).toBeDefined();
    expect(judgeMove(p, state, wrong as Move, 0)).toBe("wrong");
  });

  it("해설은 체크한 기물과 킹이 피할 칸을 말한다", () => {
    const p = one[0] as ChessPuzzle;
    const lines = explainMate(puzzleState(p).position, solutionMove(p));
    expect(lines[0]).toBe("룩을 b8로(Rb8#): 체크!");
    expect(lines.join(" ")).toContain("흑 기물이 막고 있어요");
    expect(lines.at(-1)).toBe("막거나 잡을 수도 없어 체크메이트예요.");
  });

  it("킹 바로 옆의 백 기물은 「피할 칸」이 아니라 「지켜 킹이 잡을 수 없다」고 말한다(Qxg7#, 나이트 e6이 지킴)", () => {
    const pos = parseFen("3q3k/6pp/4N3/8/6Q1/6P1/8/K7 w - - 0 31");
    const lines = explainMate(pos, sanToMove(pos, "Qxg7") as Move);
    expect(lines).toContain("퀸(g7)은 나이트가 지켜 킹이 잡을 수 없어요.");
    expect(lines.join(" ")).not.toContain("피할 g7");
  });

  it("체크를 막을 수 있지만 킹과 한 줄에 묶인 흑 기물을 말한다(Qa8#: 룩 g7은 g8에서 막을 수 있지만 a1 퀸에 묶임)", () => {
    const pos = parseFen("7k/6rp/8/Q7/8/8/8/Q4K2 w - - 0 31");
    const lines = explainMate(pos, sanToMove(pos, "Qa8") as Move);
    expect(lines).toContain(
      "흑 룩(g7)은 g8에서 체크를 막을 수 있지만, 퀸(a1)과 킹 사이에 묶여 움직이면 킹이 잡혀요.",
    );
  });
});
