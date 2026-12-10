// 큐브 강 고르기 문제의 화면 정답 자리(공용 tutorial/answer-slots.ts, 고정 규칙 1절 개념 짝 줄).
import { describe, expect, it } from "vitest";

import {
  guessMissesEnough,
  leastSequenceHits,
  sequenceHits,
  slotChoices,
  slotFaults,
  slotsEven,
} from "@/tutorial/answer-slots";

import { COURSES } from "./courses";
import { asChoice, lessonQuizOrders, quizOrder, relabeled } from "./quiz-order";
import type { Lesson, LessonStep } from "./types";

/**
 * 정답 자리를 고르게 두면 차례 지름길을 피할 수 없는 강(강 글을 바꾸지 않는 한). 보기 셋 문제 셋을 자리마다 하나씩 두면 늘
 * 한 방향으로 돌고(가→나→다·가→다→나), 그 방향 지름길이 뒤 보기 둘 문제 둘의 자리 바뀜까지 맞혀 넷 가운데 셋을 맞힌다.
 * 퀴즈 구성을 바꿔 이 예외를 없애는 일은 docs/map.json 큐브 할 일에 있다(2026-12-10 HQ 정함)
 */
const SEQUENCE_UNAVOIDABLE = new Set(["333-cf-corners"]);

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
  it("강마다 정답 자리가 고르고 차례 지름길에 걸리지 않는다(쪽을 나중에 불러오는 강 포함, 고르게 두면 피할 수 없는 강은 가장 덜 맞히는 자리)", async () => {
    const faults: string[] = [];
    const unavoidable: string[] = [];
    for (const lesson of LESSONS) {
      const steps = await stepsOf(lesson);
      const orders = lessonQuizOrders({ id: lesson.id, steps });
      const slots: number[] = [];
      const counts: number[] = [];
      const choices: number[][] = [];
      steps.forEach((s, i) => {
        if (!s.quiz) return;
        slots.push(orders[i]?.indexOf(s.quiz.answer) ?? -1);
        counts.push(s.quiz.choices.length);
        choices.push(slotChoices(asChoice(s.quiz)));
      });
      const found = slotFaults(lesson.id, slots, counts);
      if (!SEQUENCE_UNAVOIDABLE.has(lesson.id)) {
        faults.push(...found);
        continue;
      }
      // 자리 고르기는 그대로 보고, 차례 지름길은 고르게 둔 모든 자리 가운데 가장 작은 값인지 본다
      unavoidable.push(lesson.id);
      if (!slotsEven(slots, counts))
        faults.push(`${lesson.id}: 정답 자리가 고르지 않다`);
      const least = leastSequenceHits(counts, choices);
      const worst = Math.max(...sequenceHits(slots, counts).map((h) => h.hits));
      if (guessMissesEnough(least, counts.length - 1))
        faults.push(`${lesson.id}: 고르게 두고도 피할 수 있으니 목록에서 뺀다`);
      if (worst !== least)
        faults.push(
          `${lesson.id}: 차례 지름길 ${worst}, 가장 작은 값 ${least}`,
        );
    }
    expect(faults).toEqual([]);
    expect(unavoidable).toEqual([...SEQUENCE_UNAVOIDABLE]);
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
