// @vitest-environment node
/*
 * 수상전 묶음의 두 무리가 끝까지 맞붙은 채로 남는지(race-apart.ts)와, 두 무리를 함께 읽는 수상전 읽기(엔진 `raceKeyMoves`)로도
 * 정답이 하나뿐인지 본다. 검사는 수상전·수상전 응용 묶음의 모든 판에 건다(2026-12-08 #586 검토: 벽과 이어져 사는 판은 공배 세기로 푸는 판이 아니다)
 */
import { pointName, raceKeyMoves } from "@game/baduk-engine";
import { describe, expect, it } from "vitest";
import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import { raceStaysApart } from "./race-apart";
import { PUZZLE_SIZE, puzzleState, raceDepth, raceProblem } from "./study";

type Race = Extract<BadukPuzzle, { kind: "race" }>;

// 유가무가·큰 눈은 뺀다. 판단 문제라 이기는 첫 수가 여럿이어도 되고, 벽 확인과 정답 첫 수가 이기는 수인지는
// bench race-eyes.strength.ts의 기록과 race-eyes.test.ts가 본다(판마다 읽기가 몇 초라 단위 시험에서 다시 읽지 않는다)
const races = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).filter(
  (p): p is Race => p.kind === "race" && p.eyes === undefined,
);
const rows = races.map((p) => [p.id, p] as const);
const name = (p: number) => pointName(p, PUZZLE_SIZE);

describe("수상전: 두 무리는 끝까지 맞붙은 채로 남는다", () => {
  it.each(rows)(
    "%s: 정한 자리 안에서 두 편이 어떤 차례로 두어도 두 무리가 바깥의 같은 색 돌(벽)과 이어지지 않는다(이어 살기로 이기는 판이 아니다)",
    (_id, p) => {
      expect(raceStaysApart(puzzleState(p).board, raceProblem(p))).toBe(true);
    },
  );

  it("흑 무리가 정한 빈 자리를 지나 바깥 흑 벽과 이어질 수 있는 판은 걸린다(#586 검토에서 뺀 판: D3 뒤 흑 E3이면 벽 E4와 이어짐)", () => {
    const old: Race = {
      id: "race-old-apply-1",
      kind: "race",
      black: ["E4", "F4", "G4", "H4", "H3", "D2", "H2", "C1", "D1", "H1"],
      white: [
        "B4",
        "C4",
        "D4",
        "B3",
        "B2",
        "E2",
        "F2",
        "G2",
        "B1",
        "E1",
        "F1",
        "G1",
      ],
      target: "E2",
      mine: "C1",
      area: ["C3", "C2", "D3", "E3", "F3", "G3"],
      solution: "D3",
    };
    expect(raceStaysApart(puzzleState(old).board, raceProblem(old))).toBe(
      false,
    );
  });

  it("흑 무리가 정한 빈 자리를 지나 넓은 곳(정한 자리 밖 빈 점)으로 나갈 수 있는 판은 걸린다(수상전 응용 1번에서 A1 백 벽을 뺀 판: 흑이 B1에 두면 A1이 공배가 된다)", () => {
    const first = races.find((p) => p.id === "race-apply-1");
    if (!first) throw new Error("수상전 응용 1번이 없다");
    const open: Race = {
      ...first,
      white: first.white.filter((s) => s !== "A1"),
    };
    expect(raceStaysApart(puzzleState(first).board, raceProblem(first))).toBe(
      true,
    );
    expect(raceStaysApart(puzzleState(open).board, raceProblem(open))).toBe(
      false,
    );
  });
});

describe("수상전: 두 무리를 함께 읽는 판정과 맞는다", () => {
  it.each(rows)(
    "%s: 흑이 먼저 백을 따내는 첫 수는 정답 하나뿐이다",
    (_id, p) => {
      const { board } = puzzleState(p);
      expect(
        raceKeyMoves(board, raceProblem(p), raceDepth(p)).map(name),
      ).toEqual([p.solution]);
    },
  );
});
