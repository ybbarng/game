// 「큐브의 수학」 카드와 큐브 첫 소개 문제의 화면 정답 자리(공용 tutorial/answer-slots.ts).
import { describe, expect, it } from "vitest";

import { slotFaults } from "@/tutorial/answer-slots";
import { neighborGuessFaults } from "@/tutorial/neighbor-answers-suite";

import { INTRO_QUIZZES, introQuizOrder } from "../learn/intro-quiz";
import { COUNT_PLANS } from "./counts";
import {
  countChoice,
  countQuizOrders,
  SIZE_CHOICES,
  SIZE_QUIZ_SIZES,
  sizeAnswer,
  sizeQuizOrders,
} from "./quiz-order";
import { sizeFacts } from "./sizes";

const shownSlots = (orders: readonly number[][], answers: readonly number[]) =>
  orders.map((o, i) => o.indexOf(answers[i] as number));

describe("큐브 문제의 화면 정답 자리는 고르고 차례 규칙이 없다", () => {
  it.each(Object.values(COUNT_PLANS).map((p) => [p.n, p] as const))(
    "%i×%i 세기 단계",
    (_n, plan) => {
      const slots = shownSlots(
        countQuizOrders(plan),
        plan.steps.map((s) => s.answer),
      );
      expect(
        slotFaults(
          `세기 ${plan.n}`,
          slots,
          plan.steps.map((s) => s.choices.length),
        ),
      ).toEqual([]);
    },
  );

  it("세기 단계와 크기 카드: 앞 문제의 정답 글만 보고 찍는 풀이가 3분의 2를 넘게 맞히지 못한다", () => {
    const groups = [
      ...Object.values(COUNT_PLANS).map((p) => p.steps.map(countChoice)),
      SIZE_QUIZ_SIZES.map((n) => ({
        options: SIZE_CHOICES,
        answer: sizeAnswer(sizeFacts(n)),
      })),
    ];
    expect(groups.flatMap(neighborGuessFaults)).toEqual([]);
  });

  it("크기 카드 물음: 원래 정답은 크기의 짝·홀로 번갈지만 화면 자리는 번갈지 않는다", () => {
    const answers = SIZE_QUIZ_SIZES.map((n) => sizeAnswer(sizeFacts(n)));
    expect(answers).toEqual([0, 1, 0, 1]);
    const slots = shownSlots(sizeQuizOrders(), answers);
    expect(
      slotFaults(
        "크기",
        slots,
        slots.map(() => SIZE_CHOICES.length),
      ),
    ).toEqual([]);
    expect(slots).not.toEqual([0, 1, 0, 1]);
    expect(slots).not.toEqual([1, 0, 1, 0]);
  });

  it("큐브 첫 소개 문제 둘", () => {
    const slots = INTRO_QUIZZES.map((q) => introQuizOrder(q).indexOf(q.answer));
    expect(
      slotFaults(
        "소개",
        slots,
        INTRO_QUIZZES.map((q) => q.choices.length),
      ),
    ).toEqual([]);
  });
});
