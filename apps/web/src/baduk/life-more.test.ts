// @vitest-environment node
/*
 * 기초 단원에 더한 사활 묶음(docs/25 7-1, 2026-12-08 둘째 묶음): 좁혀서 잡기·옥집.
 * 정답이 하나뿐이고 다른 수는 백이 사는지는 life.test.ts가, 읽기에 패가 끼지 않는지는 life-ko.test.ts가 다른 사활 문제와 함께 본다.
 * 여기서는 정답이 그 묶음의 모양인지와 해설이 말하는 사실이 판마다 맞는지 엔진으로 본다
 */
import {
  canLive,
  passAliveStones,
  pointName,
  tryPlace,
  xyOf,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";
import { shapeKey } from "./puzzle-shape";
import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import {
  lifeDepth,
  lifeProblem,
  PUZZLE_SIZE,
  puzzleState,
  solutionOf,
  targetOf,
} from "./study";
import {
  chainsAround,
  enclosedEyeSpace,
  explainSolved,
  eyeShaped,
} from "./study-explain";

type Life = Extract<BadukPuzzle, { kind: "life" }>;

const setOf = (id: string) =>
  (BADUK_PUZZLE_SETS.find((s) => s.id === id)?.puzzles ?? []) as Life[];
const narrows = setOf("narrow");
const falseEyes = setOf("false-eye");
const rows = (ps: Life[]) => ps.map((p) => [p.id, p] as const);
const name = (p: number) => pointName(p, PUZZLE_SIZE);
const edgeLine = (p: number) => {
  const [x, y] = xyOf(p, PUZZLE_SIZE);
  return Math.min(x, y, PUZZLE_SIZE - 1 - x, PUZZLE_SIZE - 1 - y) + 1;
};

describe.each([
  ["좁혀서 잡기", narrows],
  ["옥집", falseEyes],
] as const)("%s: 묶음", (_title, set) => {
  it("문제가 여덟 개이고 모두 백을 잡는 문제이며, 정답 둘레 모양이 가까이(두 칸)도 넓게(세 칸)도 판 대칭으로 모두 달라 거의 같은 판이 없다", () => {
    expect(set).toHaveLength(8);
    expect(set.every((p) => p.goal === "kill")).toBe(true);
    for (const radius of [2, 3]) {
      const keys = set.map((p) =>
        shapeKey(puzzleState(p).board, PUZZLE_SIZE, solutionOf(p), radius),
      );
      expect(new Set(keys).size).toBe(set.length);
    }
    expect(new Set(set.map((p) => p.solution)).size).toBe(set.length);
  });
});

describe("좁혀서 잡기", () => {
  it.each(rows(narrows))(
    "%s: 정답은 판 맨 끝 줄이고 백이 둘러싼 눈 자리 밖이며, 백이 먼저 두면 백이 둘러싼 눈 자리가 늘고 백이 산다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const problem = lifeProblem(p);
      const right = solutionOf(p);
      expect(edgeLine(right)).toBe(1);
      const before = enclosedEyeSpace(board, problem.area, 2);
      expect(before).not.toContain(right);
      const theirs = tryPlace(board, right, 2);
      if (!theirs.ok) throw new Error(theirs.error);
      expect(
        enclosedEyeSpace(theirs.board, problem.area, 2).length,
      ).toBeGreaterThan(before.length);
      expect(canLive(theirs.board, problem, 1, lifeDepth(p) - 1)).toBe(true);
    },
  );

  it("첫 문제 해설: 길목, 백이 먼저 두면 눈 자리가 는다, 흑이 막으면 남는 것, 다른 자리(C9에는 흑이 둘 수 없다)", () => {
    const p = narrows[0] as Life;
    const { board } = puzzleState(p);
    expect(explainSolved(p, board, solutionOf(p), 1)).toEqual([
      "판 맨 끝 줄의 빈 자리는 백이 먼저 두면 백 눈 자리를 넓히는 길목이에요. 그 길목을 흑이 먼저 막아요.",
      "백이 먼저 A8에 두면 백이 둘러싼 눈 자리가 C9 한 곳에서 A9·C9 두 곳으로 늘어 살아요.",
      "흑이 A8에 두어 막으면 백이 둘러싼 눈 자리는 C9만 남아 두 눈을 만들 수 없어요.",
      "A8 말고 A9에 두면 백이 살아요.",
    ]);
  });
});

describe("옥집", () => {
  it.each(rows(falseEyes))(
    "%s: 정답 뒤 백의 눈 모양 빈 자리 가운데 둘레 백 돌이 한 무리인 진짜 눈은 하나, 둘레가 끊긴 옥집이 하나 넘게 있고, 백이 먼저 두면 끊긴 곳이 이어져 두 눈으로 산다(벤슨 방법)",
    (_id, p) => {
      const { board } = puzzleState(p);
      const area = lifeProblem(p).area;
      const right = solutionOf(p);
      const mine = tryPlace(board, right, 1);
      if (!mine.ok) throw new Error(mine.error);
      const eyes = area.filter((q) => eyeShaped(mine.board, q, 2));
      const fake = eyes.filter((q) => chainsAround(mine.board, q) >= 2);
      expect(
        eyes.filter((q) => chainsAround(mine.board, q) === 1),
      ).toHaveLength(1);
      expect(fake.length).toBeGreaterThan(0);
      const theirs = tryPlace(board, right, 2);
      if (!theirs.ok) throw new Error(theirs.error);
      expect(fake.map((q) => chainsAround(theirs.board, q))).toEqual(
        fake.map(() => 1),
      );
      expect(passAliveStones(theirs.board, 2).has(targetOf(p))).toBe(true);
      // 해설이 옥집 자리를 짚는다
      expect(
        explainSolved(p, board, right, 1).some((l) =>
          l.includes(`${fake.map(name).join("·")}`),
        ),
      ).toBe(true);
    },
  );

  it("첫 문제 해설: 진짜 눈의 조건, 옥집과 진짜 눈, 백이 먼저 두면 산다(J9·J6에는 흑이 둘 수 없어 다른 자리 줄이 없다)", () => {
    const p = falseEyes[0] as Life;
    const { board } = puzzleState(p);
    expect(explainSolved(p, board, solutionOf(p), 1)).toEqual([
      "눈 모양 빈 자리라도 둘레 백 돌이 끊겨 있으면, 끊긴 한쪽이 단수가 될 때 백이 그 자리에 두어 이어야 해서 눈이 사라져요.",
      "흑이 H7에 두면 J6은 사방이 백 돌로 막혔지만 둘레 백 돌이 끊긴 채 남아 옥집이 돼요. 진짜 눈은 J9 하나뿐이라, 백은 두 눈을 만들 수 없어 잡혀요.",
      "백이 먼저 H7에 두면 끊긴 곳이 이어져 J9·J6 두 눈으로 살아요.",
    ]);
  });
});
