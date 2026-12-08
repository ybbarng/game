// @vitest-environment node
/*
 * 중반 단원에 더한 수상전 응용(docs/25 7-1, 2026-12-08 둘째 묶음).
 * 두 무리를 함께 읽는 수상전 읽기(엔진 `raceWinner`·`raceKeyMoves`)로 정답이 하나뿐이고 다른 수(쉬기 포함)는 백이 먼저 따내는지,
 * 정답이 수 늘리기·막기인지, 해설이 말하는 사실이 판마다 맞는지 본다
 */
import {
  groupOf,
  passAliveStones,
  pointAt,
  pointName,
  raceAfter,
  raceKeyMoves,
  raceWinner,
  tryPlace,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";
import { koFree } from "./ko-free";
import { shapeKey } from "./puzzle-shape";
import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import { raceStaysApart } from "./race-apart";
import {
  judgeMove,
  PUZZLE_SIZE,
  puzzleState,
  raceDepth,
  raceProblem,
  solutionOf,
} from "./study";
import { blockStory, explainSolved } from "./study-explain";

type Race = Extract<BadukPuzzle, { kind: "race" }>;

const setOf = (id: string) =>
  (BADUK_PUZZLE_SETS.find((s) => s.id === id)?.puzzles ?? []) as Race[];
const applied = setOf("race-apply");
const rows = (ps: Race[]) => ps.map((p) => [p.id, p] as const);
const name = (p: number) => pointName(p, PUZZLE_SIZE);
const at = (n: string) => pointAt(n, PUZZLE_SIZE);

describe("수상전 응용: 묶음", () => {
  it("문제가 여덟 개이고 수 늘리기·막기가 넷씩이며, 정답 둘레 모양이 가까이(두 칸)도 넓게(세 칸)도 판 대칭으로 모두 달라 거의 같은 판이 없다", () => {
    expect(applied).toHaveLength(8);
    expect(applied.filter((p) => p.lesson === "extend")).toHaveLength(4);
    expect(applied.filter((p) => p.lesson === "block")).toHaveLength(4);
    for (const radius of [2, 3]) {
      const keys = applied.map((p) =>
        shapeKey(puzzleState(p).board, PUZZLE_SIZE, solutionOf(p), radius),
      );
      expect(new Set(keys).size).toBe(applied.length);
    }
    expect(new Set(applied.map((p) => p.solution)).size).toBe(applied.length);
  });
});

describe("수상전 응용", () => {
  it.each(rows(applied))(
    "%s: 두 무리 모두 눈이 둘이 아니고 활로가 둘 넘으며 모두 정한 자리 안에 있고, 둘레 돌은 정한 자리 밖에 활로가 있어 잡히지 않는다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const { black, white, area } = raceProblem(p);
      expect(board[black]).toBe(1);
      expect(board[white]).toBe(2);
      expect(passAliveStones(board, 1).has(black)).toBe(false);
      expect(passAliveStones(board, 2).has(white)).toBe(false);
      const bg = groupOf(board, black);
      const wg = groupOf(board, white);
      for (const g of [bg, wg]) {
        expect(g.liberties.length).toBeGreaterThan(1);
        expect(g.liberties.filter((l) => !area.includes(l))).toEqual([]);
      }
      board.forEach((c, q) => {
        if (!c || bg.stones.includes(q) || wg.stones.includes(q)) return;
        expect(groupOf(board, q).liberties.some((l) => !area.includes(l))).toBe(
          true,
        );
      });
      expect(koFree(board, area)).toBe(true);
    },
  );

  it.each(rows(applied))(
    "%s: 두 무리를 함께 읽으면 흑이 먼저 백을 따내는 첫 수는 정답 하나뿐이고, 다른 수나 쉬기는 백이 먼저 흑 무리를 따내며, 흑이 따내기까지 두 편 합 다섯 수 넘게 든다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const problem = raceProblem(p);
      const depth = raceDepth(p);
      expect(raceKeyMoves(board, problem, depth).map(name)).toEqual([
        p.solution,
      ]);
      for (const at of [...problem.area, null]) {
        if (at === solutionOf(p)) continue;
        const after = raceAfter(board, problem, at, depth);
        if (after === null) continue; // 흑이 둘 수 없는 자리
        expect(after).toBe(2);
      }
      expect(raceWinner(board, problem, 1, 4)).not.toBe(1);
      expect(raceWinner(board, problem, 1, depth)).toBe(1);
      expect(judgeMove(p, puzzleState(p), solutionOf(p), 0)).toBe("solved");
    },
  );

  it.each(rows(applied.filter((p) => p.lesson === "extend")))(
    "%s(수 늘리기): 정답은 흑 무리에만 붙은 공배이고, 두면 흑 무리의 공배가 는다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const { black, white } = raceProblem(p);
      const right = solutionOf(p);
      expect(groupOf(board, black).liberties).toContain(right);
      expect(groupOf(board, white).liberties).not.toContain(right);
      const placed = tryPlace(board, right, 1);
      if (!placed.ok) throw new Error(placed.error);
      expect(groupOf(placed.board, black).liberties.length).toBeGreaterThan(
        groupOf(board, black).liberties.length,
      );
    },
  );

  it.each(rows(applied.filter((p) => p.lesson === "block")))(
    "%s(막기): 정답은 백의 바깥 공배이고, 다른 바깥 공배부터 메우면 백이 정답 자리에 뻗어 공배를 늘린다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const { black, white } = raceProblem(p);
      const right = solutionOf(p);
      expect(groupOf(board, white).liberties).toContain(right);
      expect(groupOf(board, black).liberties).not.toContain(right);
      expect(blockStory(p)).not.toBeNull();
    },
  );

  it("첫 문제 해설(수 늘리기): 두 무리의 공배, 늘어난 흑 공배, 다른 자리", () => {
    const p = applied[0] as Race;
    const { board } = puzzleState(p);
    expect(explainSolved(p, board, solutionOf(p), 1)).toEqual([
      "흑 무리의 공배는 D3·C2 둘, △ 백 무리의 공배는 E3·F3·G3 셋이에요.",
      "D3은 흑 무리에만 붙은 공배예요. 두면 흑 무리가 넓어져 공배가 C3·E3·C2 셋으로 늘어요(수 늘리기).",
      "D3 말고 C3·E3·F3·G3·C2 가운데 어디에 두어도 백이 먼저 흑 무리를 따내요.",
    ]);
  });

  it("막기 해설 둘: 백이 먼저 두면 흑 공배가 공동 공배로 바뀐다(F3), 다른 바깥 공배부터 메우면 백이 뻗어 공배가 는다(F7)", () => {
    const lineOf = (p: Race) =>
      explainSolved(p, puzzleState(p).board, solutionOf(p), 1)[1];
    expect(blockStory(applied[1] as Race)).toEqual({
      kind: "share",
      turned: [at("E3")],
    });
    expect(lineOf(applied[1] as Race)).toBe(
      "F3은 백 무리의 바깥 공배예요. 백이 먼저 F3에 두면 흑 무리에만 붙어 있던 E3이 백 무리에도 붙어 공동 공배가 돼요.",
    );
    expect(lineOf(applied[5] as Race)).toBe(
      "F7은 백 무리의 바깥 공배예요. 흑이 E8부터 메우면 백 공배는 둘로 줄지만, 백이 F7에 뻗어 G9·E7·G7 셋으로 다시 늘어요.",
    );
  });
});

// 수상전 응용 8판은 이 검사에 모두 걸린다(흑 무리가 바깥 흑 벽과 이어져 살 수 있다, #586 검토 2026-12-08).
// 판을 다시 고를 때까지 수상전 기초에만 건다. 다시 고른 판은 이 목록에 더한다
describe.each([["수상전", setOf("race")]] as const)(
  "%s: 두 무리는 끝까지 맞붙은 채로 남는다",
  (_title, set) => {
    it.each(rows([...set]))(
      "%s: 정한 자리 안에서 두 편이 어떤 차례로 두어도 두 무리가 바깥의 같은 색 돌(벽)과 이어지지 않는다(이어 살기로 이기는 판이 아니다)",
      (_id, p) => {
        expect(raceStaysApart(puzzleState(p).board, raceProblem(p))).toBe(true);
      },
    );
  },
);

describe("수상전 응용 예전 판은 벽과 이어지는 검사에 걸린다", () => {
  it("race-apply-1: D3 뒤 흑이 E3에 두면 흑 무리가 바깥 흑 벽 E4와 이어진다", () => {
    const p = applied[0] as Race;
    expect(raceStaysApart(puzzleState(p).board, raceProblem(p))).toBe(false);
  });
});

describe("수상전 기초도 두 무리를 함께 읽는 판정과 맞는다", () => {
  it.each(rows(setOf("race")))(
    "%s: 흑이 먼저 백을 따내는 첫 수는 정답 하나뿐이다",
    (_id, p) => {
      const { board } = puzzleState(p);
      expect(
        raceKeyMoves(board, raceProblem(p), raceDepth(p)).map(name),
      ).toEqual([p.solution]);
    },
  );
});
