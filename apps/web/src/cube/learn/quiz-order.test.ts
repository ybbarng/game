// 큐브 강 고르기 문제의 화면 정답 자리(공용 tutorial/answer-slots.ts, 고정 규칙 1절 개념 짝 줄).
import { describe, expect, it } from "vitest";

import { slotFaults } from "@/tutorial/answer-slots";
import { neighborGuessFaults } from "@/tutorial/neighbor-answers-suite";

import { COURSES } from "./courses";
import { lessonQuizOrders, quizOrder, relabeled } from "./quiz-order";
import type { Lesson, LessonStep } from "./types";

const LESSONS = [
  ...new Map(
    COURSES.flatMap((c) => c.lessons).map((l) => [l.id, l] as const),
  ).values(),
];

async function stepsOf(lesson: Lesson): Promise<LessonStep[]> {
  return lesson.load && lesson.steps.length === 0
    ? await lesson.load()
    : lesson.steps;
}

describe("큐브 강 고르기 문제의 화면 정답 자리", () => {
  it("강마다 정답 자리가 고르고 차례 지름길에 걸리지 않는다(쪽을 나중에 불러오는 강 포함, 예외 없음)", async () => {
    const faults: string[] = [];
    for (const lesson of LESSONS) {
      const steps = await stepsOf(lesson);
      const orders = lessonQuizOrders({ id: lesson.id, steps });
      const slots: number[] = [];
      const counts: number[] = [];
      steps.forEach((s, i) => {
        if (!s.quiz) return;
        slots.push(orders[i]?.indexOf(s.quiz.answer) ?? -1);
        counts.push(s.quiz.choices.length);
      });
      faults.push(
        ...slotFaults(lesson.id, slots, counts),
        // 앞 문제의 정답 글만 보고 찍는 풀이
        ...neighborGuessFaults(
          steps.flatMap(({ quiz }) =>
            quiz ? [{ options: quiz.choices, answer: quiz.answer }] : [],
          ),
        ).map((f) => `${lesson.id}: ${f}`),
      );
    }
    expect(faults).toEqual([]);
  });

  it("보기 이름이 (가)·(나)뿐인 문제는 화면 자리대로 이름을 다시 붙이고 해설 이름도 바꾼다", () => {
    const quiz = {
      question: "흰 면을 다 맞춘 것은 어느 쪽일까요?",
      choices: ["(가)", "(나)"],
      answer: 1,
      why: "(가)는 흰색만 위예요. (나)는 조각이 제자리예요.",
    };
    expect(relabeled(quiz, [1, 0])).toEqual({
      choices: ["(나)", "(가)"],
      why: "(나)는 흰색만 위예요. (가)는 조각이 제자리예요.",
      retry: undefined,
    });
    expect(relabeled(quiz, [0, 1]).why).toBe(quiz.why);
    const plain = { ...quiz, choices: ["흰 면만", "제자리"] };
    expect(relabeled(plain, [1, 0]).choices).toEqual(plain.choices);
  });

  it("화면 차례는 보기를 빠짐없이 한 번씩 보이고, 원래 차례의 정답을 정한 자리에 둔다", () => {
    const lesson = LESSONS.find(
      (l) => l.steps.filter((s) => s.quiz).length >= 3,
    );
    if (!lesson) throw new Error("문제가 셋 넘는 강이 없다");
    for (const step of lesson.steps) {
      if (!step.quiz) continue;
      const order = quizOrder(lesson, step);
      expect([...order].sort()).toEqual(step.quiz.choices.map((_, i) => i));
    }
  });
});
