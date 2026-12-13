"use client";

import { Quiz, type QuizFeedback } from "@/components/learn/Quiz";

import { COLOR_QUIZ_ITEMS } from "./color-quiz-items";

/** 별 이야기 본문이 합니다체라 채점 말도 맞춘다 */
const FEEDBACK: QuizFeedback = {
  right: "맞았습니다.",
  wrong: "다시 생각해 보세요.",
};

export function ColorQuiz() {
  return (
    <Quiz items={COLOR_QUIZ_ITEMS} onPass={() => {}} feedback={FEEDBACK} />
  );
}
