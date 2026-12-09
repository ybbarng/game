// 시험 도우미: 게임 배우기 단원 목록의 화면 정답 자리를 공용 점검(`slotFaults`)으로 본다.
// 게임마다 `lesson-answer-slots.test.ts`가 이 틀로 목록을 넘긴다(고정 규칙 1절 개념 짝 줄 「정답 자리는 고르게, 차례 규칙 없이」).
import { describe, expect, it } from "vitest";

import {
  type ChoiceQuiz,
  type LessonLike,
  lessonSlotGroups,
  slotFaults,
} from "./answer-slots";

/** 단원마다 `quiz` 목록을 둔 배우기 글(보안·별 따기 배우기): 단원마다와 목록 전체의 정답 자리 */
export function quizListSlotSuite(
  lists: Record<
    string,
    () => readonly { id: string; quiz: readonly ChoiceQuiz[] }[]
  >,
) {
  describe("배우기 퀴즈의 정답 자리는 고르고 차례 규칙이 없다", () => {
    it.each(Object.keys(lists))("%s", (name) => {
      const lessons = lists[name]?.() ?? [];
      const groups = [
        ...lessons.map((l) => ({ name: `${name} ${l.id}`, quiz: l.quiz })),
        { name: `${name} 전체`, quiz: lessons.flatMap((l) => l.quiz) },
      ];
      const faults = groups.flatMap((g) =>
        slotFaults(
          g.name,
          g.quiz.map((q) => q.answer),
          g.quiz.map((q) => q.options.length),
        ),
      );
      expect(faults).toEqual([]);
    });
  });
}

export function lessonAnswerSlotSuite(
  lists: Record<string, () => readonly LessonLike[]>,
) {
  describe("배우기 퀴즈의 화면 정답 자리는 고르고 차례 규칙이 없다", () => {
    it.each(Object.keys(lists))("%s", (name) => {
      const lessons = lists[name]?.() ?? [];
      const faults = lessonSlotGroups(name, lessons).flatMap((g) =>
        slotFaults(g.name, g.slots, g.counts),
      );
      expect(faults).toEqual([]);
    });
  });
}
