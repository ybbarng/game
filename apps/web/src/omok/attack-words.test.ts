/**
 * 공격 문제의 틀린 수 글과 둘째 수부터의 도움말이 판에서 참인지(`attack-words-suite.ts`). 틀린 수의 까닭은 두 번
 * 이하로 남은 판에서, 넷이 되는 수와 넷이 되지 않는 수 하나만 본다. 모든 판의 모든 수는 `attack-words.strength.ts`가 본다
 */
import { fivePoints, fourMoves, pointName } from "@game/omok-engine";
import { describe, expect, it } from "vitest";

import {
  type AttackMidHint,
  attackFirstHint,
  attackMidHint,
  attackMidHintText,
  attackPrompt,
  attackWrong,
  attackWrongText,
} from "./attack-words";
import {
  ATTACKS,
  type Attack,
  checkReasons,
  saidBy,
  spotsOf,
} from "./attack-words-suite";
import { OMOK_PUZZLE_SETS } from "./puzzles";
import { puzzleState, solutionOf, variantOf } from "./study";

const find = (id: string): Attack => {
  const puzzle = ATTACKS.find((p) => p.id === id);
  if (!puzzle) throw new Error(`${id}가 없다`);
  return puzzle;
};

const walked = new Map<Attack, ReturnType<typeof spotsOf>>();
/** 문제의 모든 판. 두 시험이 같은 판을 두 번 따라가지 않게 한 번만 센다 */
const spotsIn = (puzzle: Attack) => {
  const spots = walked.get(puzzle) ?? spotsOf(puzzle);
  walked.set(puzzle, spots);
  return spots;
};

it.each(ATTACKS)(
  "$id: 틀린 수의 까닭이 참이고, 둘째 수부터의 도움말에 맞는 수와 맞는 수가 꼭 같다",
  (puzzle) => {
    for (const spot of spotsIn(puzzle)) {
      const { step, left, right } = spot;
      if (left <= 2)
        expect(checkReasons(puzzle, spot, "fours").wrong).toEqual([]);
      if (step === 0) continue;
      const { kind, said } = saidBy(puzzle, spot);
      expect({ step, kind, said: said.map(pointName) }).toEqual({
        step,
        kind,
        said: [...right].sort((a, b) => a - b).map(pointName),
      });
    }
  },
);

/** 둘째 수부터의 도움말이 말해야 하는 것. 그 말에 맞는 수는 `saidBy`가 갈래로 센다 */
const midSaid = (puzzle: Attack, kind: AttackMidHint): string[] =>
  ({
    five: ["지금 두면 다섯이 되는 자리가 있어요."],
    last: puzzle.asWhite
      ? [
          "흑이 막을 수 없는 넷을 만들어요.",
          "다섯이 되는 자리가 두 곳이거나",
          "그 자리가 흑에게 금지 자리면",
        ]
      : ["다섯이 되는 자리가 두 곳 생기는 수", "백은 한 곳만 막을 수"],
    push: [
      `${puzzle.threes ? "넷이나 열린 셋을" : "넷을"} 한 번 더 만들어 ${puzzle.asWhite ? "흑이" : "백이"} 막게 해요.`,
      "막은 뒤에 막을 수 없는 넷을 만들 수 있는 쪽",
    ],
  })[kind];

it("둘째 수부터의 도움말은 그 판의 갈래가 말할 것을 말하고, 다른 갈래의 말은 하지 않는다", () => {
  const seen = new Set<string>();
  for (const puzzle of ATTACKS)
    for (const spot of spotsIn(puzzle)) {
      if (spot.step === 0) continue;
      const kind = attackMidHint(puzzle, spot.board, spot.step);
      const text = attackMidHintText(puzzle, kind);
      for (const words of midSaid(puzzle, kind))
        expect(text, puzzle.id).toContain(words);
      for (const other of ["five", "last", "push"] as const)
        if (other !== kind)
          expect(text, puzzle.id).not.toContain(midSaid(puzzle, other)[0]);
      // 셋까지 쓰는 문제가 아니면 셋을 말하지 않는다
      if (!puzzle.threes) expect(text, puzzle.id).not.toContain("셋");
      seen.add(`${puzzle.asWhite ? "백" : "흑"} ${kind}`);
    }
  expect([...seen].sort()).toEqual([
    "백 five",
    "백 last",
    "백 push",
    "흑 five",
    "흑 last",
    "흑 push",
  ]);
});

describe("횟수를 말하는 글", () => {
  it("물음은 첫 수에 정한 횟수를, 그다음은 남은 횟수를 말한다", () => {
    const fours = find("fours3-1");
    expect([0, 1, 2].map((step) => attackPrompt(fours, step))).toEqual([
      "넷으로 몰아붙여 세 번 안에 이기세요.",
      "계속 넷으로 몰아 남은 두 번 안에 다섯을 만드세요.",
      "이제 한 번 남았어요. 다섯을 만드세요.",
    ]);
  });

  it("첫 수의 물음에는 문제마다 횟수나 「가장 빨리」가 있다", () => {
    const words = ["", "한 수로", "두 번 안에", "세 번 안에", "네 번 안에"];
    for (const set of OMOK_PUZZLE_SETS)
      for (const p of set.puzzles) {
        if (p.kind !== "attack") continue;
        expect(attackPrompt(p, 0) ?? set.prompt, p.id).toContain(
          p.race ? "가장 빨리" : words[p.moves],
        );
      }
  });

  it("더 늦게 이기는 첫 수에는 이길 수 있다고 한다", () => {
    const fours = find("fours3-2");
    const { board } = puzzleState(fours);
    const late = board.flatMap((stone, at) =>
      stone === 0 && attackWrong(fours, board, at, 0) === "late"
        ? [pointName(at)]
        : [],
    );
    expect(late).toContain("G10");
    expect([
      attackWrongText(fours, "late", 0),
      attackWrongText(fours, "late", 1),
    ]).toEqual([
      "이길 수 있지만 세 번 안에는 안 돼요.",
      "이길 수 있지만 남은 두 번 안에는 안 돼요.",
    ]);
  });

  it("먼저 이기기의 첫 수를 틀리면 이기는 길이 있다고 하고, 넷을 두면 백이 막아야 한다는 도움말이 판마다 참이다", () => {
    const races = ATTACKS.filter((p) => p.race);
    expect(races.length).toBeGreaterThan(0);
    for (const p of races) {
      expect([
        attackWrongText(p, "late", 0),
        attackWrongText(p, "notInTime", 0),
      ]).toEqual(Array(2).fill("흑이 세 번 안에 이기는 길이 있어요."));
      expect(attackFirstHint(p)).toBe(
        "넷으로 몰아 이기는 길을 찾아요. 넷을 두면 백은 그 넷부터 막아야 해요.",
      );
      const { board } = puzzleState(p);
      const fours = fourMoves(board, 1, variantOf(p));
      expect(fours, p.id).toContain(solutionOf(p));
      // 백에게 다섯이 되는 자리가 없어, 흑이 넷을 두면 막지 않고 이기는 길이 없다
      expect(fivePoints(board, 2, variantOf(p)), p.id).toEqual([]);
    }
  });

  it("틀린 수의 글도 첫 수에는 정한 횟수를, 그다음은 남은 횟수를 말한다", () => {
    expect(attackWrongText(find("fours3-1"), "noFive", 2)).toBe(
      "그 자리에 두어도 다섯이 되지 않아요.",
    );
    expect([
      attackWrongText(find("fours4-2"), "notInTime", 0),
      attackWrongText(find("fours4-2"), "notInTime", 2),
      attackWrongText(find("threes-1"), "notInTime", 1),
      attackWrongText(find("threes-1"), "notInTime", 0),
      attackWrongText(find("fours3-1"), "notInTime", 0),
      attackWrongText(find("forbidden-win-7"), "notInTime", 0),
    ]).toEqual([
      "그 수는 넷으로 몰아 네 번 안에 이기는 수가 아니에요.",
      "그 수로는 남은 두 번 안에 이기지 못해요.",
      "그 수로는 남은 세 번 안에 이기지 못해요.",
      "그 수는 넷과 열린 셋으로 몰아 네 번 안에 이기는 수가 아니에요.",
      "그 수로는 세 번 안에 이기지 못해요.",
      "그 수로는 네 번 안에 이기지 못해요.",
    ]);
  });
});
