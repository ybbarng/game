// 시험 도우미: 게임 배우기 단원 목록의 화면 정답 자리를 공용 점검으로 본다(고정 규칙 1절 개념 짝 줄
// 「정답 자리는 고르게, 차례 규칙 없이」). 게임마다 `tutorial-answer-slots.test.ts`가 이 틀로 목록을 넘긴다.
// - 자리 고르기·차례 지름길(`slotFaults`)과 화면 보기 지름길(혼자 차례가 어긋난 보기·그 옆, 수 보기 k번째, `screenFaults`)
// - 수만 든 보기가 작은 수부터나 큰 수부터인데 `ordered`를 적지 않은 문제(`orderFlagFaults`)
// - 앞 문제의 정답 글을 다시 고르거나 빼는 풀이, 두 보기에서 앞과 같은 쪽·반대쪽을 고르는 풀이(`neighborGuessFaults`)
import { describe, expect, it } from "vitest";

import {
  type ChoiceQuiz,
  groupFaultsOf,
  type LessonLike,
  lessonSlotGroups,
  orderFlagFaults,
} from "./answer-slots";
import { neighborGuessFaults } from "./neighbor-answers-suite";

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
      const faults = [
        ...orderFlagFaults(
          name,
          lessons.flatMap((l) => l.quiz),
        ),
        ...groups.flatMap((g) =>
          groupFaultsOf({
            name: g.name,
            slots: g.quiz.map((q) => q.answer),
            counts: g.quiz.map((q) => q.options.length),
            shown: g.quiz.map((q) => [...q.options]),
          }),
        ),
        ...lessons.flatMap((l) =>
          neighborGuessFaults(l.quiz).map((f) => `${name} ${l.id}: ${f}`),
        ),
      ];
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
      const quizzes = lessons.flatMap((l) =>
        l.steps.flatMap((s) =>
          s.kind === "quiz"
            ? [
                {
                  options: s.options ?? [],
                  answer: s.answer ?? 0,
                  ...(s.ordered === undefined ? {} : { ordered: s.ordered }),
                },
              ]
            : [],
        ),
      );
      const faults = [
        ...orderFlagFaults(name, quizzes),
        ...lessonSlotGroups(name, lessons).flatMap(groupFaultsOf),
      ];
      expect(faults).toEqual([]);
    });
  });

  describe("앞 문제의 정답 글만 보고 찍는 풀이는 단원마다 3분의 2를 넘게 맞히지 못한다", () => {
    it.each(Object.keys(lists))("%s", (name) => {
      const faults = (lists[name]?.() ?? []).flatMap((l) =>
        neighborGuessFaults(
          l.steps.flatMap((s) =>
            s.kind === "quiz"
              ? [{ options: s.options ?? [], answer: s.answer ?? 0 }]
              : [],
          ),
        ).map((f) => `${l.id}: ${f}`),
      );
      expect(faults).toEqual([]);
    });
  });
}
