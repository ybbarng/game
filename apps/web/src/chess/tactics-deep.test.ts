// @vitest-environment node
// 전술 문제의 정답이 깊게 읽어도 맞는지(docs/26 6절 「깊은 읽기」). 읽기 자체는 무거워 bench `tactics-deep.strength.ts`가 하고,
// 여기서는 그 기록이 지금 문제의 것인지와 기록된 값, 그리고 판정 함수만 본다
import { applyMove, legalMoves, moveToSan, parseFen } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS, RETIRED_TACTIC_IDS } from "./puzzles";
import {
  DEEP_SELECTED,
  type DeepRead,
  deepProblems,
  deepWrong,
  otherMates,
  pickDeep,
  readShown,
  type ShownRead,
  shownMoves,
  shownProblems,
} from "./tactic-deep-suite";
import RECORD from "./tactics-deep-checked.json";
import {
  tacticsDeepSourceCount,
  tacticsDeepSourceHash,
} from "./tactics-deep-hash-suite";

const CHECKED = RECORD.puzzles;

const puzzles = CHESS_PUZZLE_SETS.flatMap((s) => s.puzzles).flatMap((p) =>
  p.kind === "tactic" ? [p] : [],
);
const recordOf = (id: string) =>
  CHECKED.find((c) => c.id === id) as DeepRead | undefined;

const shown = (answer: number, best: number): ShownRead[] => [
  {
    line: ["Kh8", "Kxa2"],
    answer,
    other: "Ka1",
    best,
    depth: 12,
    nodes: 1,
  },
];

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
    ).toEqual(puzzles.map(({ id, fen, solution }) => ({ id, fen, solution })));
  });

  it("지금 소스로 읽은 기록이다(다르면 bench를 UPDATE=1로 다시 돌린다)", () => {
    expect(tacticsDeepSourceCount()).toBe(10);
    expect(RECORD.source).toBe(tacticsDeepSourceHash());
  });

  it("다른 수로 세 수 안에 메이트가 되거나, 정답이 비기거나 지는데 더 나은 수가 있는 문제가 없다", () => {
    expect(
      CHECKED.flatMap((c) => deepWrong(c).map((why) => `${c.id}: ${why}`)),
    ).toEqual([]);
  });

  it("해설이 보이는 백의 수를 모두, 지금 수순으로 읽은 기록이 있다", () => {
    expect(puzzles.map((p) => [p.id, shownMoves(p)])).toEqual(
      puzzles.map((p) => [p.id, recordOf(p.id)?.shown?.map((s) => s.line)]),
    );
  });

  it("해설대로 두면 폰 둘 이상 손해거나 이기던 판이 비기는 문제가 없다", () => {
    expect(
      CHECKED.flatMap((c) =>
        c.shown.flatMap(shownProblems).map((why) => `${c.id}: ${why}`),
      ),
    ).toEqual([]);
  });

  it("바꾼 문제(`no`)가 하나 이상 있고, 뺀 번호는 들지 않는다", () => {
    expect(DEEP_SELECTED.length).toBeGreaterThan(0);
    expect(
      DEEP_SELECTED.filter((id) => RETIRED_TACTIC_IDS.includes(id)),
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
    ["해설대로 두어도 가장 좋음", read({ shown: shown(500, 490) }), 0, 0],
    ["해설의 수가 폰 하나쯤 나쁨", read({ shown: shown(500, 600) }), 0, 0],
    ["해설의 수가 폰 둘 나쁨", read({ shown: shown(300, 500) }), 0, 1],
    ["해설대로 두면 이기던 판이 비김", read({ shown: shown(0, 150) }), 0, 1],
    [
      "흑의 체크에서 못 벗어남",
      read({ endless: { held: ["Ke6 Rxb8"], unknown: [], quiet: [] } }),
      0,
      1,
    ],
    [
      "못 벗어나는지 모름",
      read({ endless: { held: [], unknown: [""], quiet: ["Kf8"] } }),
      0,
      0,
    ],
    ["해설대로 두든 아니든 비김", read({ shown: shown(0, 40) }), 0, 0],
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

  it("받기 뒤의 판에서 해설의 다음 수와 가장 좋은 다른 수를 견준다", () => {
    // 룩이 체크하고 흑 킹이 비키면 h8의 퀸을 잡는다. 해설이 킹을 옮기라고 했다면 퀸을 잡는 수가 훨씬 낫다
    const p = { fen: "4k2q/8/8/8/8/8/8/RK6 w - - 0 30", solution: "Ra8+" };
    const takes = readShown(p, ["Kd7", "Rxh8"], 3_000);
    expect(takes.line).toEqual(["Kd7", "Rxh8"]);
    expect(shownProblems(takes)).toEqual([]);
    const waits = readShown(p, ["Kd7", "Kc2"], 3_000);
    expect(waits.other).toBe("Rxh8");
    expect(shownProblems(waits)).toHaveLength(1);
  });

  it("해설이 보이는 백의 수: 주된 수순과 그 뒤, 다른 받기, 되잡기, 잡지 않는 까닭", () => {
    const p = { fen: "", solution: "", line: ["a", "B", "every"] };
    expect(shownMoves(p)).toEqual([["a", "B"]]);
    expect(
      shownMoves({
        ...p,
        more: {
          regain: ["c", "D", "e"],
          others: [
            ["f", "G"],
            ["h", "#"],
          ],
          retake: ["i", "J", "k", "L"],
          block: ["o", "P"],
          guard: ["m", "N"],
        },
      }),
    ).toEqual([
      ["a", "B"],
      ["a", "B", "c", "D"],
      ["f", "G"],
      ["i", "J"],
      ["i", "J", "k", "L"],
      ["o", "P"],
      ["a", "B", "m", "N"],
    ]);
  });

  it("고른 후보가 걸리면 빼고 다시 고르며, 고르지 않은 후보는 읽지 않는다", () => {
    const cands = ["a", "b", "c", "d"].map((fen) => ({
      fen,
      solution: "",
      line: [],
    }));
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
