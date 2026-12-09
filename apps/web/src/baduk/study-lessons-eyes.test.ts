// @vitest-environment node
/*
 * 읽는 단원 「수상전: 유가무가와 큰 눈」: 퀴즈 답을 단원의 세는 법이 정하고, 그 개념만 모르는 셈은 다른 답을, 다른 개념만 모르는 셈은
 * 같은 답을 내는지(고정 규칙 1절 개념 짝). 단원 하나만 열어도 배울 수 있게, 규칙 배우기 다음에 이 단원만 읽어도 용어 뜻이 먼저 나오는지 본다
 */
import { describe, expect, it } from "vitest";
import { earlyUses, lessonPlaces } from "@/tutorial/term-order";
import { FULL_RULES } from "./race-eyes";
import {
  BADUK_STUDY_LESSONS,
  EYE_COUNT_QUIZZES,
  quizWinner,
} from "./study-lessons";
import { BADUK_TERMS } from "./study-terms";
import { BADUK_LESSONS } from "./tutorial";

const lesson = BADUK_STUDY_LESSONS.find((l) => l.id === "lesson-race-eyes");
const quizzes = (lesson?.steps ?? []).filter((s) => s.kind === "quiz");
// 첫 퀴즈는 개념을 묻는 글 퀴즈, 그 뒤가 공배 수 퀴즈
const countQuizzes = quizzes.slice(1);

describe("유가무가·큰 눈 단원 퀴즈", () => {
  it("공배 수 퀴즈는 넷이고 답 자리가 흑·백 반씩이다", () => {
    expect(
      countQuizzes.map((q) => (q.kind === "quiz" ? q.answer : -1)),
    ).toEqual([0, 0, 1, 1]);
  });

  it.each(EYE_COUNT_QUIZZES.map((q, i) => [i + 1, q.concept, q] as const))(
    "%i번 공배 수 퀴즈(%s): 답은 단원의 세는 법이 정하고, 그 개념만 모르는 셈은 다른 답, 다른 개념만 모르는 셈은 같은 답을 낸다",
    (i, concept, q) => {
      const step = countQuizzes[i - 1];
      const right = quizWinner(q, FULL_RULES);
      expect(step?.kind === "quiz" ? step.answer : -1).toBe(
        right === 1 ? 0 : 1,
      );
      const off = { ...FULL_RULES, [concept]: false };
      const otherOff = {
        ...FULL_RULES,
        [concept === "yugamuga" ? "bigEye" : "yugamuga"]: false,
      };
      expect(quizWinner(q, off)).not.toBe(right);
      expect(quizWinner(q, otherOff)).toBe(right);
    },
  );
});

describe("유가무가·큰 눈 단원 글", () => {
  it("규칙 배우기 다음에 이 단원만 읽어도 용어(수상전·공배·유가무가·큰 눈 등)의 뜻을 먼저 알리고 쓴다", () => {
    if (!lesson) throw new Error("단원이 없다");
    const places = lessonPlaces([...BADUK_LESSONS, lesson]);
    const used = BADUK_TERMS.filter((t) =>
      places.some((p) => t.use.test(p.text)),
    );
    expect(used.map((t) => t.term)).toEqual(
      expect.arrayContaining([
        "수상전",
        "공배",
        "유가무가",
        "큰 눈",
        "눈 다툼 자리",
      ]),
    );
    expect(earlyUses(places, used)).toEqual([]);
  });
});
