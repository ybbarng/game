/*
 * 「큐브의 수학」 카드 문제의 화면 보기 차례(공용 `tutorial/answer-slots.ts`). 카드 글의 `answer`는 원래 차례의 정답이고,
 * 화면(`components/math/ui.tsx` `Quiz`)이 이 차례로 보기를 보인다(`data-choice`는 원래 보기 번호).
 * 묶음: 크기마다의 세기 단계(`COUNT_PLANS`), 크기 카드의 크기마다 물음(정답이 크기의 짝·홀로 번갈아 갈린다).
 */
import {
  answerSlots,
  type ChoiceQuiz,
  screenOrderOf,
  slotChoices,
} from "@/tutorial/answer-slots";

import type { CountPlan } from "./counts";
import { sizeFacts } from "./sizes";

/** 세기 단계의 고를 것(식 글)을 공용 셈의 꼴로 */
export const countChoice = (s: CountPlan["steps"][number]): ChoiceQuiz => ({
  options: s.choices,
  answer: s.answer,
});

/** 세기 단계마다 보기 차례(화면 i번 = 원래 보기 `order[i]`) */
export function countQuizOrders(plan: CountPlan): number[][] {
  const seed = `cube-math/count-${plan.n}`;
  const quizzes = plan.steps.map(countChoice);
  const choices = quizzes.map(slotChoices);
  const slots = answerSlots(
    seed,
    quizzes.map((q) => q.options.length),
    { allowed: (i, s) => (choices[i] as number[]).includes(s) },
  );
  return quizzes.map((q, i) =>
    screenOrderOf(q, slots[i] as number, `${seed}#${i}`),
  );
}

/** 크기 카드가 견주는 크기(차례대로) */
export const SIZE_QUIZ_SIZES = [4, 5, 6, 7] as const;
/** 크기 카드 물음 「바보토끼이빨이 생길 수 있을까요?」의 보기(원래 차례) */
export const SIZE_CHOICES = ["생길 수 있다", "생기지 않는다"];
/** 원래 차례의 정답: 3×3 단계에서 엣지 한 줄 둘만 바뀐 꼴(PLL 패리티)이 생기면 0번 */
export const sizeAnswer = (f: { pllParity: boolean }) => (f.pllParity ? 0 : 1);

let sizeOrders: number[][] | null = null;
/** 크기 카드 물음의 보기 차례(크기 차례). 정답이 짝·홀로 번갈아 갈리지 않게 공용 셈이 섞는다 */
export function sizeQuizOrders(): number[][] {
  sizeOrders ??= (() => {
    const answers = SIZE_QUIZ_SIZES.map((n) => sizeAnswer(sizeFacts(n)));
    const slots = answerSlots(
      "cube-math/sizes",
      answers.map(() => SIZE_CHOICES.length),
    );
    return answers.map((a, i) =>
      screenOrderOf(
        { options: SIZE_CHOICES, answer: a },
        slots[i] as number,
        `cube-math/sizes#${i}`,
      ),
    );
  })();
  return sizeOrders;
}
