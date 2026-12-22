// 하트 입문 2 「카드 넘기기」의 문제(pass-quiz.ts). 답을 실제로 둔 게임에서 카드가 옮겨 간 자리로 다시 구하고,
// 문제마다 개념 하나로 풀리는지, 보기마다 이름 붙은 틀린 생각이 있는지 본다.
import {
  createMatch,
  decisionFor,
  directionFor,
  type MatchState,
  step,
} from "@game/hearts-engine";
import type { Card } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { lessonTexts, toneProblems } from "@/study/tone";
import { answerSpreadFaults } from "@/tutorial/option-shortcuts";

import {
  DIRECTION_NAME,
  directionBy,
  GIVER_PROBLEM,
  PASS_PROBLEMS,
  PASS_ROUNDS,
  type PassConcept,
  type PassProblem,
  RECEIVED_PROBLEM,
  ROUND_PROBLEMS,
} from "./pass-quiz";
import { reach, SEAT_NUMBERS } from "./score-rounds-suite";
import { HEARTS_LESSONS, HEARTS_TUTORIAL_RULES } from "./tutorial";

const RULES = HEARTS_TUTORIAL_RULES;
const LESSON = HEARTS_LESSONS.find((l) => l.id === "pass");
const right = ({ quiz }: PassProblem) => quiz.options[quiz.answer] as string;

/** 앞 판을 끝내고 다음 판을 시작한 상태 */
function roundStart(round: number): MatchState {
  if (round === 1) return createMatch({ rules: RULES, seed: 8 }).state;
  const reached = reach(RULES, { seed: 8, before: round - 2 });
  if (!reached) throw new Error("게임이 먼저 끝남");
  let { state } = reached;
  for (const seat of SEAT_NUMBERS) {
    const result = step(state, seat, { type: "continue" });
    if (!result.ok) throw new Error(result.error);
    state = result.state;
  }
  return state;
}

/** 넷이 모두 앞 3장을 넘긴 뒤, 내 카드가 간 자리와 나에게 온 카드를 넘긴 자리 */
function passAll(start: MatchState) {
  let state = start;
  const picked = SEAT_NUMBERS.map((s) =>
    (state.round.hands[s] ?? []).slice(0, 3),
  );
  for (const seat of SEAT_NUMBERS) {
    const result = step(state, seat, {
      type: "pass",
      cards: picked[seat] as Card[],
    });
    if (!result.ok) throw new Error(result.error);
    state = result.state;
  }
  const holder = (card: Card) =>
    state.round.hands.findIndex((h) => h.includes(card));
  return {
    state,
    to: holder(picked[0]?.[0] as Card),
    from: SEAT_NUMBERS.find((s) => holder(picked[s]?.[0] as Card) === 0),
  };
}

// 자리는 시계 방향으로 왼쪽 사람부터 1·2·3이다
const SIDE = ["", "왼쪽", "맞은편", "오른쪽"];

describe("답", () => {
  it.each(ROUND_PROBLEMS.map((p) => [p.round as number, p] as const))(
    "%i번째 판의 방향은 실제 게임에서 내 카드가 간 쪽이다",
    (round, problem) => {
      const start = roundStart(round);
      const passing = decisionFor(start, 0)?.kind === "pass";
      expect(right(problem)).toBe(
        passing ? SIDE[passAll(start).to] : "넘기지 않아요",
      );
    },
  );

  it("오른쪽으로 넘기는 판에 카드를 준 사람", () => {
    const { to, from } = passAll(roundStart(2));
    expect(SIDE[to]).toBe("오른쪽");
    expect(right(GIVER_PROBLEM)).toBe(`${SIDE[from ?? 0]} 사람`);
  });

  it("왼쪽으로 한 번 넘긴 판에는 받은 카드를 다시 넘길 수 없고 손에 들고 시작한다", () => {
    const { state, to, from } = passAll(roundStart(1));
    expect(SIDE[to]).toBe("왼쪽");
    const mine = state.round.hands[0] ?? [];
    const received = (roundStart(1).round.hands[from ?? 0] ?? []).slice(0, 3);
    expect(received.every((c) => mine.includes(c))).toBe(true);
    expect(step(state, 0, { type: "pass", cards: received }).ok).toBe(false);
    expect(right(RECEIVED_PROBLEM)).toBe("내 손에 들고 판을 시작해요");
  });
});

describe("개념", () => {
  it("방향 셈은 개념을 모두 알면 열두 판 모두 엔진과 같다", () => {
    for (let round = 1; round <= 12; round++)
      expect(
        directionBy(round, () => true),
        `${round}판`,
      ).toBe(directionFor(RULES, round));
  });

  it.each(ROUND_PROBLEMS.map((p) => [p.round as number, p] as const))(
    "%i번째 판: 그 개념만 모르면 틀리고, 물음이 알려 주지 않은 다른 개념은 몰라도 맞는다",
    (round, problem) => {
      const lacking = (c: PassConcept) =>
        DIRECTION_NAME[directionBy(round, (k) => k !== c)];
      expect(lacking(problem.concept)).not.toBe(right(problem));
      const needed = (["order", "rest", "repeat"] as const).filter(
        (c) =>
          c !== problem.concept &&
          !problem.tells?.includes(c) &&
          lacking(c) !== right(problem),
      );
      expect(needed).toEqual([]);
    },
  );

  it.each(PASS_PROBLEMS.map((p) => [p.quiz.question, p] as const))(
    "%s: 틀린 보기는 모두 이름 붙은 틀린 생각이 고른다",
    (_, p) => {
      const wrong = p.quiz.options.filter((o) => o !== right(p));
      expect(new Set(Object.values(p.wrongs))).toEqual(new Set(wrong));
    },
  );

  it("가르치는 개념마다 문제가 있다", () => {
    const all: Record<PassConcept, true> = {
      order: true,
      rest: true,
      repeat: true,
      giver: true,
      once: true,
    };
    expect(new Set(PASS_PROBLEMS.map((p) => p.concept))).toEqual(
      new Set(Object.keys(all)),
    );
  });
});

describe("문제", () => {
  it("네 방향이 모두 답으로 나오고, 되풀이한 뒤의 판도 묻는다", () => {
    expect(new Set(ROUND_PROBLEMS.map(right)).size).toBe(4);
    expect(PASS_ROUNDS.filter((r) => r > 4).length).toBeGreaterThan(1);
    expect(answerSpreadFaults(ROUND_PROBLEMS.map((p) => p.quiz))).toEqual([]);
  });

  it("단원에 모두 들어 있고, 글은 해요체 마침표 문장이다", () => {
    expect(LESSON?.steps).toEqual(
      expect.arrayContaining(PASS_PROBLEMS.map((p) => p.quiz)),
    );
    expect(toneProblems(lessonTexts(LESSON ? [LESSON] : []).slice(1))).toEqual(
      [],
    );
  });
});
