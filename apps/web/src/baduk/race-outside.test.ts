// @vitest-environment node
/*
 * 수상전·따내기 문제의 답이 정한 자리 밖까지 넣어도 하나인지 본다(docs/25 7절 「정한 자리 밖의 단수」). 사활은 life-outside.test.ts.
 * 오래 걸리는 수상전은 race-outside.strength.ts가 같은 방법으로 읽는다. 판을 바꾸면 번호도 바뀌어(issued-puzzles.test.ts)
 * 아래 목록 시험이 실패하니, 그때 bench를 다시 돌리고 번호를 적는다
 */
import { legalPoints, pointAt, pointName } from "@game/baduk-engine";
import { describe, expect, it } from "vitest";

import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import {
  type Capture,
  capturesWithin,
  laddersFrom,
  type Race,
  raceOutside,
} from "./race-outside-suite";
import {
  midgameFalse,
  playsOut,
  RACES_BY_BENCH,
  raceAnswers,
} from "./race-outside-table";
import { PUZZLE_SIZE, puzzleState, solutionOf } from "./study";
import { explainSolved } from "./study-explain";

const puzzles = BADUK_PUZZLE_SETS.flatMap(
  (s): readonly BadukPuzzle[] => s.puzzles,
);
const races = puzzles.filter((p): p is Race => p.kind === "race");
const captures = puzzles.filter((p): p is Capture => p.kind === "capture");
const find = <T extends BadukPuzzle>(from: readonly T[], id: string): T => {
  const found = from.find((p) => p.id === id);
  if (!found) throw new Error(`${id} 문제가 없다`);
  return found;
};
const at = (name: string) => pointAt(name, PUZZLE_SIZE);
const named = (points: readonly number[]) =>
  points.map((l) => pointName(l, PUZZLE_SIZE));

const LADDER_THEMES: readonly string[] = ["ladder", "long-ladder", "breaker"];
const isLadder = (p: Capture) => LADDER_THEMES.includes(p.theme);

describe("수상전의 정한 자리 밖", () => {
  it("bench로 읽는 문제는 모두 지금 있는 문제다", () => {
    expect(
      RACES_BY_BENCH.filter((id) => !races.some((p) => p.id === id)),
    ).toEqual([]);
  });

  it.each(
    races.filter((p) => !RACES_BY_BENCH.includes(p.id)).map((p) => [p.id, p]),
  )(
    "%s: 판 전체의 첫 수를 밖까지 읽으면 흑이 이기는 수는 문제가 아는 수뿐이고, 나머지는 백이 먼저 따낸다",
    (_id, p) => {
      const { expected, black, open } = raceAnswers(p);
      expect(named(open)).toEqual([]);
      expect(named(black)).toEqual(named(expected));
    },
  );
});

describe("끝까지 두는 수상전의 도중 판", () => {
  it.each(
    races
      .filter(playsOut)
      .filter((p) => !RACES_BY_BENCH.includes(p.id))
      .map((p) => [p.id, p]),
  )("%s: 틀린 수에 화면이 말한 까닭은 밖까지 읽어도 참이다", (_id, p) => {
    expect(midgameFalse(p)).toEqual([]);
  });
});

describe("따내기의 밖의 단수", () => {
  it.each(captures.filter((p) => !isLadder(p)).map((p) => [p.id, p]))(
    "%s: 둘레 약한 돌의 활로까지 읽어도 정한 수 안에 따내는 첫 수는 정답뿐이다",
    (_id, p) => {
      const found = legalPoints(puzzleState(p)).filter((first) =>
        capturesWithin(p, first, p.within),
      );
      expect(named(found)).toEqual(named([solutionOf(p)]));
    },
  );

  it.each(captures.filter(isLadder).map((p) => [p.id, p]))(
    "%s: 단수만 이어 잡는 첫 수는 정답뿐이다",
    (_id, p) => {
      const found = legalPoints(puzzleState(p)).filter((first) =>
        laddersFrom(p, first),
      );
      expect(named(found)).toEqual(named([solutionOf(p)]));
    },
  );
});

describe("축 읽기", () => {
  it("단수에 몰린 백이 단수인 둘레 흑 돌을 따내며 벗어나면 축이 아니다", () => {
    const base = find(captures, "ladder-6");
    const p = {
      ...base,
      black: ["C5", "D6", "C4", "D3"],
      white: ["D5", "D7"],
      target: "D5",
    };
    expect(laddersFrom(p, at("E5"))).toBe(true);
    // 백 C6이 있으면 흑 D6이 단수라, 흑 E5에 백이 E6으로 D6을 따낸다
    const held = { ...p, white: [...p.white, "C6"] };
    expect(laddersFrom(held, at("E5"))).toBe(false);
  });
});

describe("축 5번의 해설", () => {
  it("F3에서 몰면 멀리 있는 C6 백 돌 때문에 축이 끊긴다고 말한다", () => {
    const p = find(captures, "ladder-6");
    const { board } = puzzleState(p);
    expect(explainSolved(p, board, solutionOf(p), 1)).toContain(
      "반대쪽 F3에서 치면 백이 E4로 뻗어요. 계속 몰아도 C6 백 돌과 이어지거나 활로가 셋으로 늘어 축에서 빠져나가요.",
    );
  });
});

describe("돌을 더하기 전의 예전 판", () => {
  const without = <T extends Race | Capture>(p: T, stone: string): T => ({
    ...p,
    white: p.white.filter((s) => s !== stone),
  });

  it.each([
    ["race-9", "B4", ["B4", "A4"]],
    ["race-10", "B6", ["A6", "B6"]],
    ["race-11", "H6", ["H6", "J6"]],
    ["race-12", "F8", ["F9", "F8"]],
    ["race-13", "E2", ["E2", "E1"]],
  ])(
    "%s에서 백 %s을 빼면 밖의 단수로 한 수를 벌어 정답이 아닌 수로도 흑이 이긴다",
    (id, stone, others) => {
      const old = without(find(races, id), stone);
      expect(others.map((name) => raceOutside(old, at(name), 6))).toEqual([
        1, 1,
      ]);
    },
  );

  it("축 5번(ladder-6)에서 백 C6을 빼면 F3으로 몰아도 축이 된다", () => {
    const p = find(captures, "ladder-6");
    expect(laddersFrom(without(p, "C6"), at("F3"))).toBe(true);
    expect(laddersFrom(p, at("F3"))).toBe(false);
  });
});
