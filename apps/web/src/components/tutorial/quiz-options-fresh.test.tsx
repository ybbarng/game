// @vitest-environment jsdom
// 보기 글이 같은 문제가 이어져도 앞 문제의 정답 색이 다음 문제에 남지 않는다. 보기 단추는 색이 서서히 바뀌므로, 단추를 이어 쓰면
// 넘어간 직후 앞 문제의 정답 자리에 초록 테두리가 보인다.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { createTutorialProgress } from "@/tutorial/progress";
import type { Lesson } from "@/tutorial/types";

import type { TutorialKit } from "./kit";
import { LessonPlayer } from "./LessonPlayer";

afterEach(cleanup);

const grade = (question: string, answer: number) => ({
  kind: "quiz" as const,
  question,
  options: ["좋은 수", "괜찮은 수", "아쉬운 수"],
  ordered: true,
  answer,
  explain: "차이로 평가해요.",
});
const lesson: Lesson<unknown, unknown, unknown, unknown> = {
  id: "review",
  title: "내 판 복기하기",
  summary: "요약",
  steps: [
    grade("7턴의 평가는 무엇일까요?", 0),
    grade("8턴의 평가는 무엇일까요?", 2),
  ],
};

it("다음 문제로 가면 보기 글이 같아도 단추를 새로 그린다", () => {
  const kit = {
    lessons: [lesson],
    progress: createTutorialProgress("quiz-options-fresh"),
  } as unknown as TutorialKit<unknown, unknown, unknown, unknown>;
  render(<LessonPlayer tutorial={kit} lessonId="review" onExit={() => {}} />);
  const before = screen.getByRole("button", { name: "좋은 수" });
  fireEvent.click(before);
  fireEvent.click(screen.getByRole("button", { name: "다음" }));
  expect(screen.getByRole("heading").textContent).toBe(
    "8턴의 평가는 무엇일까요?",
  );
  expect(screen.getByRole("button", { name: "좋은 수" })).not.toBe(before);
});
