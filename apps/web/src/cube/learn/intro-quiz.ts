/*
 * 큐브 첫 소개(`CubeIntroApp`)의 확인 문제 둘. 둘을 한 묶음으로 공용 셈(`tutorial/answer-slots.ts`)이 화면 보기 차례를 정한다.
 * `answer`는 원래 차례의 정답이고 화면의 `data-choice`도 원래 번호다.
 */
import {
  answerSlots,
  type ChoiceQuiz,
  screenOrderOf,
  slotChoices,
} from "@/tutorial/answer-slots";

export interface IntroQuiz {
  question: string;
  choices: string[];
  answer: number;
  why: string;
}

export const NOTATION_QUIZ: IntroQuiz = {
  question: "R U R' U'은 무엇일까요?",
  choices: ["표기 하나", "공식", "단축키"],
  answer: 1,
  why: "표기 넷을 차례로 이은 공식이에요.",
};

export const STEP_MARK_QUIZ: IntroQuiz = {
  question: "쪽 칸에서 ✓는 무엇일까요?",
  choices: ["지금 보는 쪽", "마친 쪽", "아직 못 여는 쪽"],
  answer: 1,
  why: "✓는 마친 쪽이에요. 지금 보는 쪽은 파란 칸이고, 모든 쪽은 언제든 열 수 있어요.",
};

/** 소개에 나오는 차례 */
export const INTRO_QUIZZES = [NOTATION_QUIZ, STEP_MARK_QUIZ] as const;

const asChoice = (q: IntroQuiz): ChoiceQuiz => ({
  options: q.choices,
  answer: q.answer,
});

const slotsOf = INTRO_QUIZZES.map((q) => slotChoices(asChoice(q)));
const slots = answerSlots(
  "cube-intro",
  INTRO_QUIZZES.map((q) => q.choices.length),
  { allowed: (i, s) => (slotsOf[i] as number[]).includes(s) },
);

/** 그 문제의 보기 차례(화면 i번 = 원래 보기 `order[i]`) */
export function introQuizOrder(q: IntroQuiz): number[] {
  const at = INTRO_QUIZZES.indexOf(q);
  return screenOrderOf(asChoice(q), slots[at] ?? q.answer, `cube-intro#${at}`);
}
