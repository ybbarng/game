// 하트 입문 2 「카드 넘기기」의 문제(pass-quiz.ts). 답을 실제로 둔 게임에서 카드가 옮겨 간 자리로 다시 구한다.
import {
  createMatch,
  decisionFor,
  type MatchState,
  step,
} from "@game/hearts-engine";
import type { Card } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { lessonTexts, toneProblems } from "@/study/tone";
import { answerSpreadFaults } from "@/tutorial/option-shortcuts";

import {
  GIVER_QUIZ,
  PASS_ROUNDS,
  RECEIVED_QUIZ,
  ROUND_QUIZZES,
} from "./pass-quiz";
import { reach, SEAT_NUMBERS } from "./score-rounds-suite";
import { HEARTS_LESSONS, HEARTS_TUTORIAL_RULES } from "./tutorial";

const LESSON = HEARTS_LESSONS.find((l) => l.id === "pass");
const right = (q: { options: string[]; answer: number }) => q.options[q.answer];

/** 앞 판을 끝내고 다음 판을 시작한 상태 */
function roundStart(round: number): MatchState {
  if (round === 1)
    return createMatch({ rules: HEARTS_TUTORIAL_RULES, seed: 8 }).state;
  const reached = reach(HEARTS_TUTORIAL_RULES, { seed: 8, before: round - 2 });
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
  it.each(PASS_ROUNDS.map((round, i) => [round, i] as const))(
    "%i번째 판의 방향은 실제 게임에서 내 카드가 간 쪽이다",
    (round, i) => {
      const start = roundStart(round);
      const passing = decisionFor(start, 0)?.kind === "pass";
      expect(right(ROUND_QUIZZES[i] as (typeof ROUND_QUIZZES)[number])).toBe(
        passing ? SIDE[passAll(start).to] : "넘기지 않는다",
      );
    },
  );

  it("오른쪽으로 넘기는 판에 카드를 준 사람", () => {
    const { to, from } = passAll(roundStart(2));
    expect(SIDE[to]).toBe("오른쪽");
    expect(right(GIVER_QUIZ)).toBe(`${SIDE[from ?? 0]} 사람`);
  });

  it("한 번 넘긴 판에는 받은 카드를 다시 넘길 수 없다", () => {
    const { state } = passAll(roundStart(1));
    const received = state.round.hands[0]?.slice(0, 3) ?? [];
    expect(step(state, 0, { type: "pass", cards: received }).ok).toBe(false);
    expect(right(RECEIVED_QUIZ)).toBe("넘길 수 없어요");
  });
});

describe("문제", () => {
  it("네 방향이 모두 답으로 나오고, 되풀이한 뒤의 판도 묻는다", () => {
    expect(new Set(ROUND_QUIZZES.map(right)).size).toBe(4);
    expect(PASS_ROUNDS.filter((r) => r > 4).length).toBeGreaterThan(1);
    expect(answerSpreadFaults([...ROUND_QUIZZES])).toEqual([]);
  });

  it("판을 잘못 세는 생각마다 틀리는 문제가 있다", () => {
    const cycle = ["왼쪽", "오른쪽", "맞은편", "넘기지 않는다"];
    const wrongs: Record<string, (round: number) => string | undefined> = {
      "안 넘기는 판을 빼고 세 방향만 되풀이한다": (r) => cycle[(r - 1) % 3],
      "안 넘기는 판에서 되돌아온다": (r) =>
        [...cycle, "맞은편", "오른쪽"][(r - 1) % 6],
      "네 판이 지나면 더 넘기지 않는다": (r) => cycle[r - 1] ?? cycle[3],
      "늘 왼쪽으로 넘긴다": () => cycle[0],
      "첫 판은 넘기지 않는다": (r) => cycle[(r + 2) % 4],
    };
    for (const [name, wrong] of Object.entries(wrongs)) {
      const missed = PASS_ROUNDS.filter(
        (round, i) =>
          wrong(round) !==
          right(ROUND_QUIZZES[i] as (typeof ROUND_QUIZZES)[number]),
      );
      expect(missed.length, name).toBeGreaterThan(0);
    }
  });

  it("단원에 모두 들어 있고, 글은 해요체 마침표 문장이다", () => {
    expect(LESSON?.steps).toEqual(
      expect.arrayContaining([...ROUND_QUIZZES, GIVER_QUIZ, RECEIVED_QUIZ]),
    );
    expect(toneProblems(lessonTexts(LESSON ? [LESSON] : []).slice(1))).toEqual(
      [],
    );
  });
});
