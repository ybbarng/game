// @vitest-environment node
/*
 * 단원 나누기 때 더한 묶음(docs/25 7절): 넓혀서 살기·먹여치기·수상전.
 * 정답이 하나뿐인지와 해설·소개 글이 말하는 사실(길목을 막으면 눈 자리가 늘어난다, 바로 단수 치면 백이 이어 나간다,
 * 정답은 공동 공배가 아닌 바깥 공배다, 다른 수는 백이 먼저 따낸다)이 판마다 맞는지 엔진으로 본다.
 * 넓혀서 살기의 정답 하나뿐·다른 수는 잡힘은 사활 문제와 함께 life.test.ts가, 먹여치기의 정답 하나뿐은 study.test.ts가 본다
 */
import {
  canKill,
  canLive,
  groupOf,
  lifeKeyMoves,
  passAliveStones,
  pointAt,
  pointName,
  snapbackGain,
  tryPlace,
  xyOf,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";
import { captureRepeats } from "./capture-repeats";
import { koFree } from "./ko-free";
import { shapeKey } from "./puzzle-shape";
import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import {
  judgeMove,
  lifeProblem,
  PUZZLE_SIZE,
  puzzleState,
  raceDepth,
  raceProblems,
  solutionOf,
  targetOf,
} from "./study";
import { enclosedEyeSpace, explainSolved } from "./study-explain";

type Life = Extract<BadukPuzzle, { kind: "life" }>;
type Capture = Extract<BadukPuzzle, { kind: "capture" }>;
type Race = Extract<BadukPuzzle, { kind: "race" }>;

const setOf = <T extends BadukPuzzle>(id: string) =>
  (BADUK_PUZZLE_SETS.find((s) => s.id === id)?.puzzles ?? []) as T[];
const widens = setOf<Life>("widen");
const throwIns = setOf<Capture>("throw-in");
const races = setOf<Race>("race");
const rows = <T extends { id: string }>(ps: T[]) =>
  ps.map((p) => [p.id, p] as const);
const name = (p: number) => pointName(p, PUZZLE_SIZE);
const edgeLine = (p: number) => {
  const [x, y] = xyOf(p, PUZZLE_SIZE);
  return Math.min(x, y, PUZZLE_SIZE - 1 - x, PUZZLE_SIZE - 1 - y) + 1;
};

describe.each([
  ["넓혀서 살기", widens],
  ["먹여치기", throwIns],
  ["수상전", races],
] as const)("%s: 묶음", (_title, set) => {
  it("문제가 여덟 개이고, 정답 둘레 모양이 판 대칭으로도 모두 다르다", () => {
    expect(set).toHaveLength(8);
    const keys = set.map((p) =>
      shapeKey(puzzleState(p).board, PUZZLE_SIZE, solutionOf(p)),
    );
    expect(new Set(keys).size).toBe(set.length);
  });
});

describe.each([
  ["넓혀서 살기", widens],
  ["수상전", races],
] as const)("%s: 패 없음", (_title, set) => {
  it.each(rows<Life | Race>([...set]))(
    "%s: 정한 자리 안에서 어떤 차례로 두어도 패 모양이 생기지 않는다(읽기 결과에 패가 끼지 않는다)",
    (_id, p) => {
      const { board } = puzzleState(p);
      expect(
        koFree(
          board,
          p.area.map((a) => pointAt(a, PUZZLE_SIZE)),
        ),
      ).toBe(true);
    },
  );
});

describe("넓혀서 살기", () => {
  it.each(rows(widens))(
    "%s: 정답은 판 맨 끝 줄이고 흑이 둘러싼 눈 자리 밖이며, 막으면 눈 자리가 늘고, 백이 먼저 두면 흑이 살 수 없다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const problem = lifeProblem(p);
      const right = solutionOf(p);
      const depth = Math.min(16, 2 * p.area.length + 2);
      expect(edgeLine(right)).toBe(1);
      const before = enclosedEyeSpace(board, problem.area);
      expect(before).not.toContain(right);
      const mine = tryPlace(board, right, 1);
      if (!mine.ok) throw new Error(mine.error);
      expect(enclosedEyeSpace(mine.board, problem.area).length).toBeGreaterThan(
        before.length,
      );
      // 백이 먼저 그 자리에 두면 흑은 어떻게 두어도 살지 못한다
      const theirs = tryPlace(board, right, 2);
      if (!theirs.ok) throw new Error(theirs.error);
      expect(canLive(theirs.board, problem, 1, depth - 1)).toBe(false);
    },
  );
});

describe("먹여치기: 되풀이 없음", () => {
  it.each(rows(throwIns))(
    "%s: 판 전체 첫 수부터 잡기 읽기가 훑는 모든 수순(오답 쪽 포함)에서 길에 나온 판이 다시 나오는 수가 0번이다(정답 하나뿐·오답 판정에 패가 끼지 않는다)",
    (_id, p) => {
      const { board } = puzzleState(p);
      expect(captureRepeats(board, 1, targetOf(p), p.within)).toBe(0);
    },
  );
});

describe("먹여치기", () => {
  it.each(rows(throwIns))(
    "%s: 첫 수는 활로 하나뿐인 한 점을 내주는 수이고(환격 아님), 반대쪽에서 바로 단수를 치면 백이 정답 자리에 이어 활로가 둘 넘게 된다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const target = targetOf(p);
      const right = solutionOf(p);
      const thrown = tryPlace(board, right, 1);
      if (!thrown.ok) throw new Error(thrown.error);
      expect(thrown.captured).toEqual([]);
      const stone = groupOf(thrown.board, right);
      expect(stone.stones).toHaveLength(1);
      expect(stone.liberties).toHaveLength(1);
      expect(snapbackGain(board, 1, target, right)).toBe(0);
      const [other] = groupOf(board, target).liberties.filter(
        (l) => l !== right,
      );
      if (other === undefined) throw new Error("반대쪽 활로가 없다");
      const hit = tryPlace(board, other, 1);
      if (!hit.ok) throw new Error(hit.error);
      const out = tryPlace(hit.board, right, 2);
      if (!out.ok) throw new Error(out.error);
      expect(groupOf(out.board, right).liberties.length).toBeGreaterThan(1);
      // 해설이 반대쪽 단수를 짚는다
      expect(
        explainSolved(p, board, right, 1).some((l) => l.includes(name(other))),
      ).toBe(true);
    },
  );
});

describe("수상전", () => {
  it.each(rows(races))(
    "%s: 두 무리 모두 눈이 둘이 아니고 빈 자리는 모두 두 무리의 공배이며, 정답은 공동 공배가 아닌 백의 바깥 공배다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const { white, black } = raceProblems(p);
      expect(board[white.target]).toBe(2);
      expect(board[black.target]).toBe(1);
      expect(passAliveStones(board, 2).has(white.target)).toBe(false);
      expect(passAliveStones(board, 1).has(black.target)).toBe(false);
      const wl = groupOf(board, white.target).liberties;
      const bl = groupOf(board, black.target).liberties;
      for (const a of white.area)
        expect(wl.includes(a) || bl.includes(a)).toBe(true);
      const right = solutionOf(p);
      expect(wl).toContain(right);
      expect(bl).not.toContain(right);
    },
  );

  it("정답 둘레를 넓게(가로·세로 세 칸 안) 본 모양도 판 대칭으로 모두 달라, 거의 같은 판이 없다", () => {
    const keys = races.map((p) =>
      shapeKey(puzzleState(p).board, PUZZLE_SIZE, solutionOf(p), 3),
    );
    expect(new Set(keys).size).toBe(races.length);
    // 정답 자리도 한 판에만(같은 자리를 정답으로 둔 판은 판 대칭으로 다른 곳에 놓는다)
    expect(new Set(races.map((p) => p.solution)).size).toBe(races.length);
  });

  it.each(rows(races))(
    "%s: 백의 바깥 공배 가운데 흑이 둘 수 있는 자리는 정답 하나뿐이다(「바깥 공배부터」 규칙만으로 풀린다. 둘 수 없는 자리는 따로 센다)",
    (_id, p) => {
      const { board } = puzzleState(p);
      const { white, black } = raceProblems(p);
      const bl = groupOf(board, black.target).liberties;
      const outside = groupOf(board, white.target).liberties.filter(
        (l) => !bl.includes(l),
      );
      const playable = outside.filter((l) => tryPlace(board, l, 1).ok);
      expect(playable.map(name)).toEqual([p.solution]);
    },
  );

  it.each(rows(races))(
    "%s: 흑이 먼저 두어 백을 따내는 첫 수는 정답 하나뿐이고, 다른 수나 쉬기는 백이 먼저 흑 무리를 따낸다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const { white, black } = raceProblems(p);
      const depth = raceDepth(p);
      expect(lifeKeyMoves(board, white, 1, depth).map(name)).toEqual([
        p.solution,
      ]);
      expect(canKill(board, black, 2, depth)).toBe(true);
      for (const m of white.area) {
        if (m === solutionOf(p)) continue;
        const tried = tryPlace(board, m, 1);
        if (!tried.ok) continue;
        expect(canKill(tried.board, black, 2, depth - 1)).toBe(true);
      }
    },
  );

  it.each(rows(races))("%s: 정답만 푼 것이고 해설이 나온다", (_id, p) => {
    const state = puzzleState(p);
    expect(judgeMove(p, state, solutionOf(p), 0)).toBe("solved");
    const other = p.area.find((a) => a !== p.solution) as string;
    expect(judgeMove(p, state, solutionOf({ ...p, solution: other }), 0)).toBe(
      "wrong",
    );
    expect(
      explainSolved(p, state.board, solutionOf(p), 1).length,
    ).toBeGreaterThanOrEqual(3);
  });
});
