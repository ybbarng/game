/*
 * 큐브 강 고르기 문제의 화면 보기 차례(공용 `tutorial/answer-slots.ts`). 강 하나가 한 묶음이고 씨앗은 강 id다.
 * 강 글의 `answer`는 원래 차례의 정답이고, 화면(`LessonActs` `QuizPanel`)과 시험이 같은 이 셈으로 보기를 옮긴다.
 * 쪽을 나중에 불러오는 강(`Lesson.load`)도 불러온 쪽으로 같은 셈을 한다.
 */
import {
  answerSlots,
  type ChoiceQuiz,
  screenOrderOf,
  slotChoices,
} from "@/tutorial/answer-slots";

import type { LessonStep, QuizSpec } from "./types";

const cache = new WeakMap<readonly LessonStep[], (number[] | null)[]>();

/** 큐브 고르기 문제를 공용 셈의 꼴로 */
export const asChoice = (q: QuizSpec): ChoiceQuiz => ({
  options: q.choices,
  answer: q.answer,
  ...(q.ordered === undefined ? {} : { ordered: q.ordered }),
});

/**
 * 강의 쪽마다 고르기 문제 보기를 보일 차례(화면 i번 = 원래 보기 `order[i]`, 문제가 없는 쪽은 null).
 * 차례 있는 고를 것은 원래 차례나 거꾸로, 그 밖은 전체를 섞는다(공용 `screenOrderOf`)
 */
export function lessonQuizOrders(lesson: {
  id: string;
  steps: readonly LessonStep[];
}): (number[] | null)[] {
  const cached = cache.get(lesson.steps);
  if (cached) return cached;
  const quizzes = lesson.steps.flatMap((s) =>
    s.quiz ? [asChoice(s.quiz)] : [],
  );
  // 둘 수 있는 자리는 문제마다 한 번만 센다(섞기를 많게는 수천 번 견주며 되풀이해 묻는다)
  const choices = quizzes.map(slotChoices);
  const slots = answerSlots(
    lesson.id,
    quizzes.map((q) => q.options.length),
    { allowed: (i, s) => (choices[i] as number[]).includes(s) },
  );
  let k = 0;
  const out = lesson.steps.map((s, i) =>
    s.quiz
      ? screenOrderOf(
          asChoice(s.quiz),
          slots[k++] as number,
          `${lesson.id}#${i}`,
        )
      : null,
  );
  cache.set(lesson.steps, out);
  return out;
}

const TAGS = ["가", "나", "다", "라"];
const TAG_CHOICE = /^\((가|나|다|라)\)$/;

/**
 * 보기 이름이 자리 글자(「(가)」·「(나)」)뿐인 문제는 섞은 뒤 화면 자리대로 이름을 다시 붙이고, 해설의 이름도 함께 바꾼다.
 * 돌려주는 `choices`는 원래 보기 번호 차례(화면 i번 = `choices[order[i]]`)
 */
export function relabeled(
  quiz: QuizSpec,
  order: readonly number[],
): { choices: string[]; why: string; retry: string | undefined } {
  if (!quiz.choices.every((c) => TAG_CHOICE.test(c)))
    return { choices: quiz.choices, why: quiz.why, retry: quiz.retry };
  const choices = quiz.choices.map((_, i) => `(${TAGS[order.indexOf(i)]})`);
  const swap = (text: string) =>
    text.replace(/\((가|나|다|라)\)/g, (m) => {
      const i = quiz.choices.indexOf(m);
      return i >= 0 ? (choices[i] as string) : m;
    });
  return {
    choices,
    why: swap(quiz.why),
    retry: quiz.retry === undefined ? undefined : swap(quiz.retry),
  };
}

/** 그 쪽 문제의 보기 차례(없으면 원래 차례) */
export function quizOrder(
  lesson: { id: string; steps: readonly LessonStep[] },
  step: LessonStep,
): number[] {
  const at = lesson.steps.indexOf(step);
  const quiz: QuizSpec | undefined = step.quiz;
  return (
    (at >= 0 ? lessonQuizOrders(lesson)[at] : null) ??
    Array.from({ length: quiz?.choices.length ?? 0 }, (_, i) => i)
  );
}
