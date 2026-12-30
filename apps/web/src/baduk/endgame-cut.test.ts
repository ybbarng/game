// 끝내기 문제 모두: 단수가 아니어도 끊겨서 받아야 하는 숨은 선수와, 처음부터 잡히는데 표시되지 않은 돌이 없는지 본다.
// 「큰 끝내기부터」의 옛 5번이 이런 판이라 정답이 틀렸다(2026-12-31, docs/25). 읽는 법과 범위는 endgame-cut-suite.ts
import { endgameReader, pointAt } from "@game/baduk-engine";
import { describe, expect, it } from "vitest";
import {
  CUT_DEPTH,
  CUT_NEAR,
  hiddenSente,
  unmarkedWeak,
} from "./endgame-cut-suite";
import { koFree } from "./ko-free";
import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import { endgameArea, PUZZLE_SIZE, puzzleState } from "./study";

type Endgame = Extract<BadukPuzzle, { kind: "endgame" }>;

const parsePoint = (name: string) => pointAt(name, PUZZLE_SIZE);

const all = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).filter(
  (p): p is Endgame => p.kind === "endgame",
);
const rows = all.map((p) => [p.id, p] as const);

/** 정답이 틀려서 뺀 옛 문제(번호 endgame-bigger-5). 정답을 F9라고 했지만 E3이 백 E2·E1을 끊는 선수라 E3부터가 낫다 */
const OLD_BIGGER_5: Endgame = {
  id: "endgame-bigger-5",
  kind: "endgame",
  mode: "bigger",
  target: "F9",
  black: "D1 D2 C3 D3 D4 D5 D6 D7 E7 D8 E8 F8 C9".split(" "),
  white: "E1 E2 F3 G3 E4 E5 E6 F7 G8 D9 E9 G9".split(" "),
  spots: [["E3"], ["F9"]],
  solution: "F9",
};
/** 흑 G1이 처음부터 백 G2로 잡히는데 표시하지 않아 뺀 옛 문제(번호 endgame-bigger-4) */
const OLD_BIGGER_4: Endgame = {
  id: "endgame-bigger-4",
  kind: "endgame",
  mode: "bigger",
  target: "E7",
  black: "F9 F8 G7 F6 F5 F4 F3 F2 G1".split(" "),
  white: "D9 D8 C8 F7 D7 E6 E5 E4 E3 C3 D2 F1 E1 D1".split(" "),
  spots: [["E9", "E8", "E7"], ["E2"]],
  solution: "E7",
};

describe(`끝내기 문제의 숨은 선수와 처음부터 잡히는 돌(돌에서 ${CUT_NEAR}칸 안, ${CUT_DEPTH}수까지)`, () => {
  it("읽는 범위는 돌에서 세 칸 안, 다섯 수다(docs/25에 적은 값)", () => {
    expect([CUT_NEAR, CUT_DEPTH]).toEqual([3, 5]);
  });

  it.each(rows)(
    "%s: 해설이 후수라고 한 수는 상대가 받지 않아도 새로 잡히는 돌이 없고, 선수라고 한 수는 있다",
    (_id, p) => {
      expect(hiddenSente(p)).toEqual([]);
    },
  );

  it.each(rows)(
    "%s: 표시된 곳 밖에서 상대가 먼저 두어 잡히는 돌이 처음 판에 없다",
    (_id, p) => {
      expect(unmarkedWeak(p)).toEqual([]);
    },
  );
});

describe("정답이 틀려서 뺀 옛 문제는 이 검사에 걸린다", () => {
  it("「큰 끝내기부터」 옛 5번: 후수라던 흑 E3이 백 E2·E1을 끊는 선수이고, 받는 자리까지 읽으면 정답이라던 F9보다 E3이 2점 낫다", () => {
    expect(hiddenSente(OLD_BIGGER_5)).toEqual(["흑 E3 → E2·E1"]);
    const { board } = puzzleState(OLD_BIGGER_5);
    const area = ["E3", "F9", "F2", "F1"].map(parsePoint);
    const read = endgameReader(board, area).choose(board, 1, false);
    const score = (at: string) =>
      read.choices.find((c) => c.at === parsePoint(at))?.score;
    expect([score("E3"), score("F9")]).toEqual([3, 1]);
  });

  it("「큰 끝내기부터」 옛 4번: 흑 G1이 처음부터 백 G2로 잡힌다", () => {
    expect(unmarkedWeak(OLD_BIGGER_4)).toEqual(["흑 G1 ← G2"]);
  });
});

describe("읽는 범위의 끝", () => {
  it("활로가 셋인 돌을 다섯 수에 잡는 것까지 찾는다(흑에 둘러싸인 백 B1)", () => {
    const p: Endgame = {
      id: "three-liberties",
      kind: "endgame",
      mode: "bigger",
      target: "J9",
      black: ["A2", "B3", "C2", "D1"],
      white: ["B1"],
      spots: [["J9"], ["J8"]],
      solution: "J9",
    };
    expect(unmarkedWeak(p)).toContainEqual(
      expect.stringMatching(/^백 B1 ← .*B2/),
    );
  });
});

describe("「큰 끝내기부터」는 두 곳에 패가 없다", () => {
  it.each(rows.filter(([, p]) => p.mode === "bigger"))(
    "%s: 두 곳 안에서 어떤 차례로 두어도 같은 판이 다시 나오지 않는다",
    (_id, p) => {
      expect(koFree(puzzleState(p).board, endgameArea(p))).toBe(true);
    },
  );
});
