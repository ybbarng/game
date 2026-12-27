// @vitest-environment node
// 전술 문제의 정답이 깊게 읽어도 맞는지(docs/26 6절 「깊은 읽기」). 읽기 자체는 무거워 bench `tactics-deep.strength.ts`가 하고,
// 여기서는 그 기록이 지금 문제의 것인지와 기록된 값, 그리고 판정 함수만 본다
import { applyMove, legalMoves, moveToSan, parseFen } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS } from "./puzzles";
import {
  DEEP_SELECTED,
  type DeepRead,
  deepProblems,
  deepWrong,
  otherMates,
  pickDeep,
} from "./tactic-deep-suite";
import CHECKED from "./tactics-deep-checked.json";

const puzzles = CHESS_PUZZLE_SETS.flatMap((s) => s.puzzles).flatMap((p) =>
  p.kind === "tactic" ? [{ id: p.id, fen: p.fen, solution: p.solution }] : [],
);
const recordOf = (id: string) =>
  CHECKED.find((c) => c.id === id) as DeepRead | undefined;

const read = (over: Partial<DeepRead>): DeepRead => ({
  start: 0,
  answer: 500,
  other: "Ka1",
  best: 0,
  depth: 12,
  nodes: 1,
  mates: [],
  ...over,
});

describe("전술 문제: 깊은 읽기 기록", () => {
  it("문제마다 지금 판과 정답으로 읽은 기록이 있다", () => {
    expect(
      CHECKED.map(({ id, fen, solution }) => ({ id, fen, solution })),
    ).toEqual(puzzles);
  });

  it("다른 수로 세 수 안에 메이트가 되거나, 정답이 비기거나 지는데 더 나은 수가 있는 문제가 없다", () => {
    expect(
      CHECKED.flatMap((c) => deepWrong(c).map((why) => `${c.id}: ${why}`)),
    ).toEqual([]);
  });

  it.each(DEEP_SELECTED)(
    "%s: 이기고, 이득이 남고, 다른 수보다 뚜렷이 낫다",
    (id) => {
      expect(deepProblems(recordOf(id) as DeepRead)).toEqual([]);
    },
  );
});

describe("깊은 읽기 판정", () => {
  it.each([
    ["정답이 이기고 이득이 남음", read({}), 0, 0],
    ["다른 수로 세 수 안에 메이트", read({ mates: ["Qh7+"] }), 1, 1],
    ["정답이 지는데 다른 수는 비김", read({ start: -900, answer: -300 }), 1, 3],
    ["정답도 다른 수도 비김", read({ start: -300, answer: 0 }), 0, 2],
    ["얻은 기물을 되잃음", read({ start: 400, best: 100 }), 0, 1],
    ["다른 수도 비슷하게 좋음", read({ best: 400 }), 0, 1],
  ])("%s", (_, r, wrong, problems) => {
    expect([deepWrong(r).length, deepProblems(r).length]).toEqual([
      wrong,
      problems,
    ]);
  });

  it("정답 말고 두 수 안에 메이트하는 첫 수만 찾는다", () => {
    // 백 룩 둘 사다리: Ra7은 다음에 Rb8 메이트, 정답으로 준 Rb7도 메이트라 빠진다
    const pos = parseFen("7k/8/R7/1R6/8/8/8/K7 w - - 0 30");
    const answer = legalMoves(pos).find((m) => moveToSan(pos, m) === "Rb7");
    if (!answer) throw new Error("없는 수");
    const found = otherMates(pos, answer, 2);
    expect(found).toContain("Ra7");
    expect(found).not.toContain("Rb7");
    expect(otherMates(pos, answer, 1)).toEqual([]);
    expect(applyMove(pos, answer).turn).toBe("b");
  });

  it("고른 후보가 걸리면 빼고 다시 고르며, 고르지 않은 후보는 읽지 않는다", () => {
    const cands = ["a", "b", "c", "d"].map((fen) => ({ fen, solution: "" }));
    const seen: string[] = [];
    const r = pickDeep(
      cands,
      (left) => ({ cases: left.slice(0, 1) }),
      (c) => {
        seen.push(c.fen);
        return read({ answer: c.fen === "c" ? 500 : 0 });
      },
    );
    expect(r?.cases.map((c) => c.fen)).toEqual(["c"]);
    expect(seen).toEqual(["a", "b", "c"]);
  });
});
