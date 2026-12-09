import { describe, expect, it } from "vitest";

import { slotFaults } from "@/tutorial/answer-slots";

import { COLOR_QUIZ_ITEMS, COLOR_QUIZ_SOURCE } from "./color-quiz-items";

describe("별의 색 확인해 보기 퀴즈의 화면 차례", () => {
  it("보기 셋인 세 문제의 정답이 화면 세 자리에 하나씩 온다", () => {
    expect(
      slotFaults(
        "별의 색",
        COLOR_QUIZ_ITEMS.map((q) => q.answer),
        COLOR_QUIZ_ITEMS.map((q) => q.options.length),
      ),
    ).toEqual([]);
    expect(COLOR_QUIZ_ITEMS.map((q) => q.answer).sort()).toEqual([0, 1, 2]);
  });

  it("보기를 옮겨도 문제마다 정답 글은 그대로다", () => {
    expect(COLOR_QUIZ_ITEMS.map((q) => q.options[q.answer] as string)).toEqual(
      COLOR_QUIZ_SOURCE.map((q) => q.options[q.answer] as string),
    );
  });
});
