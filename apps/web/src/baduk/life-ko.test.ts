// @vitest-environment node
/*
 * 사활 문제(두 눈 만들기·눈 빼앗기·이름 있는 모양)의 판정이 패에 기대지 않는지 본다(docs/25 7절 「패가 끼는 사활 문제」).
 * 엔진 읽기는 정한 자리 안의 수만 두어 팻감이 없어, 같은 판 모양 금지로 막힌 되따내기를 「먼저 따낸 쪽이 이김」으로 읽는다.
 * 문제마다 둘 중 하나로 확인한다.
 * ① 정한 자리 안에서 두 편이 어떤 차례로 두어도 같은 판이 다시 나오지 않는다(ko-free.ts). 그러면 어떤 읽기에서도
 *    같은 판 모양 금지에 막히는 수가 0번이라 읽는 차례·기억(memo)과 상관없이 판정에 패가 끼지 않는다.
 * ② 그렇지 않으면, 상대가 모든 패를 이겨도 정답이 목표를 이루고, 흑이 모든 패를 이겨도 다른 첫 수는 반대 결과다(life-ko.ts).
 */
import { pointAt, pointName } from "@game/baduk-engine";
import { describe, expect, it } from "vitest";
import { koFree } from "./ko-free";
import { koSureAfter } from "./life-ko";
import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import { lifeProblem, PUZZLE_SIZE, puzzleState, solutionOf } from "./study";

type Life = Extract<BadukPuzzle, { kind: "life" }>;

const lives = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).filter(
  (p): p is Life => p.kind === "life",
);
const SHAPE_DEPTH: Record<number, number> = { 3: 8, 4: 16, 5: 28, 6: 34 };
const depthOf = (p: Life) =>
  (p.shape && SHAPE_DEPTH[p.area.length]) ||
  Math.min(16, 2 * p.area.length + 2);
const name = (p: number) => pointName(p, PUZZLE_SIZE);

/** 첫 수마다 패와 상관없는 결과가 정답·오답과 맞지 않는 자리 */
function koDependent(p: Life): string[] {
  const { board } = puzzleState(p);
  const problem = lifeProblem(p);
  const bad: string[] = [];
  for (const at of problem.area) {
    const sure = koSureAfter(board, problem, at, depthOf(p));
    if (!sure) continue;
    const right = at === solutionOf(p);
    if (right ? !sure.goal : !sure.opposite) bad.push(name(at));
  }
  return bad;
}

describe("사활 문제 판정에 패가 끼지 않는다", () => {
  it.each(lives.map((p) => [p.id, p] as const))(
    "%s: 정한 자리 안에 같은 판 되풀이가 없거나, 있으면 누가 패를 이기든 정답만 목표를 이루고 다른 수는 반대 결과다",
    (_id, p) => {
      const { board } = puzzleState(p);
      if (koFree(board, lifeProblem(p).area)) return;
      expect(koDependent(p)).toEqual([]);
    },
  );

  it("패가 낀 예전 판(눈 빼앗기 5번, 2026-12-08 바꿈)은 걸린다: 정답 C9도 백이 패를 이기면 잡지 못하고, 오답 A8도 패로 끝난다", () => {
    const old: Life = {
      id: "kill-old-5",
      kind: "life",
      goal: "kill",
      black: ["B9", "E9", "E8", "E7", "A6", "B6", "C6", "D6"],
      white: ["D9", "B8", "D8", "A7", "B7", "C7", "D7"],
      target: "B8",
      area: ["A9", "B9", "C9", "C8", "A8"],
      solution: "C9",
    };
    expect(koFree(puzzleState(old).board, lifeProblem(old).area)).toBe(false);
    expect(koDependent(old)).toEqual(["C9", "A8"]);
    expect(pointAt(old.solution, PUZZLE_SIZE)).toBe(solutionOf(old));
  });
});
