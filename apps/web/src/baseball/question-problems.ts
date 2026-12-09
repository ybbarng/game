/*
 * 숫자야구 중급 문제 장면(docs/60-curriculum-baseball.md 2절 중급 「좋은 질문은 고르게 나눈다」·「후보 밖의 수 묻기」).
 * 장면 고르기 도구(question-select-suite.ts)가 컴퓨터가 비밀 수를 푼 판에서 고른 목록을 옮긴 것이다(지금 목록은 모두
 * 중수가 둔 판에서 나왔다). 손으로 고치지 않는다: question-lessons.test.ts가 다시 골라 이 목록과 같은지 본다.
 * 고르기 기준을 바꾸면 도구가 내는 목록으로 바꾼다. 정답·해설의 값은 모두 엔진 답 묶음 `partitionOf`로 센다(question-quality.ts).
 */
import type { Clue } from "@game/baseball-engine";

import type { QuestionProblem } from "./question-quality";

const c = (guess: string, strikes: number, balls: number): Clue => ({
  guess,
  strikes,
  balls,
});

/** 판 번호 = 컴퓨터 차례(중수 0·고수 1·입문 2) × 504 + 비밀 수의 차례 */
export const QUESTION_PROBLEMS: readonly QuestionProblem[] = [
  {
    concept: "outside",
    game: 6,
    clues: [c("128", 2, 0), c("124", 2, 0)],
    options: ["356", "123", "186"],
    answer: 0,
  },
  {
    concept: "even",
    game: 10,
    clues: [c("568", 0, 1), c("641", 0, 2), c("426", 1, 0)],
    options: ["716", "415", "274"],
    answer: 0,
  },
  {
    concept: "outside",
    game: 15,
    clues: [c("674", 0, 1), c("243", 2, 0)],
    options: ["985", "153", "143"],
    answer: 1,
  },
  {
    concept: "even",
    game: 23,
    clues: [c("398", 0, 0), c("756", 1, 0), c("246", 0, 1)],
    options: ["154", "451", "712"],
    answer: 1,
  },
  {
    concept: "even",
    game: 27,
    clues: [c("487", 0, 0), c("621", 0, 1), c("592", 0, 2)],
    options: ["239", "578", "915"],
    answer: 2,
  },
  {
    concept: "outside",
    game: 30,
    clues: [c("714", 1, 1), c("781", 0, 1), c("419", 0, 2)],
    options: ["124", "682", "231"],
    answer: 2,
  },
  {
    concept: "outside",
    game: 31,
    clues: [c("459", 0, 1), c("865", 2, 0)],
    options: ["761", "165", "732"],
    answer: 0,
  },
  {
    concept: "outside",
    game: 34,
    clues: [c("126", 1, 1), c("316", 0, 2)],
    options: ["198", "465", "164"],
    answer: 1,
  },
  {
    concept: "outside",
    game: 37,
    clues: [c("749", 0, 2), c("967", 0, 1), c("194", 2, 0)],
    options: ["294", "834", "239"],
    answer: 2,
  },
  {
    concept: "outside",
    game: 38,
    clues: [c("174", 2, 0), c("374", 1, 0)],
    options: ["254", "124", "869"],
    answer: 0,
  },
  {
    concept: "outside",
    game: 39,
    clues: [c("681", 0, 2), c("863", 0, 1), c("126", 2, 0)],
    options: ["345", "456", "146"],
    answer: 1,
  },
  {
    concept: "even",
    game: 42,
    clues: [c("987", 1, 0), c("367", 0, 0), c("912", 1, 1)],
    options: ["924", "182", "745"],
    answer: 0,
  },
  {
    concept: "outside",
    game: 44,
    clues: [c("147", 1, 1), c("817", 0, 2)],
    options: ["172", "961", "273"],
    answer: 2,
  },
  {
    concept: "outside",
    game: 46,
    clues: [c("673", 0, 1), c("187", 2, 0)],
    options: ["142", "127", "132"],
    answer: 0,
  },
  {
    concept: "even",
    game: 48,
    clues: [c("439", 1, 0), c("536", 0, 0), c("719", 1, 1)],
    options: ["417", "879", "328"],
    answer: 1,
  },
  {
    concept: "even",
    game: 77,
    clues: [c("586", 0, 1), c("367", 0, 0), c("415", 0, 2)],
    options: ["148", "841", "152"],
    answer: 2,
  },
  {
    concept: "even",
    game: 80,
    clues: [c("853", 1, 0), c("473", 0, 0), c("659", 1, 1)],
    options: ["951", "869", "213"],
    answer: 0,
  },
  {
    concept: "even",
    game: 85,
    clues: [c("145", 0, 0), c("973", 1, 0), c("928", 0, 1)],
    options: ["263", "672", "876"],
    answer: 1,
  },
  {
    concept: "even",
    game: 87,
    clues: [c("853", 0, 1), c("628", 0, 2), c("287", 1, 0)],
    options: ["265", "142", "486"],
    answer: 2,
  },
  {
    concept: "even",
    game: 94,
    clues: [c("645", 1, 0), c("735", 1, 1)],
    options: ["875", "743", "581"],
    answer: 0,
  },
  {
    concept: "even",
    game: 97,
    clues: [c("561", 0, 0), c("234", 1, 0), c("738", 0, 1)],
    options: ["279", "297", "984"],
    answer: 1,
  },
  {
    concept: "even",
    game: 106,
    clues: [c("954", 0, 1), c("418", 0, 0), c("639", 0, 2)],
    options: ["365", "563", "392"],
    answer: 2,
  },
  {
    concept: "even",
    game: 128,
    clues: [c("269", 0, 0), c("371", 1, 0), c("481", 0, 1)],
    options: ["875", "354", "479"],
    answer: 0,
  },
  {
    concept: "even",
    game: 145,
    clues: [c("149", 0, 0), c("267", 1, 0), c("253", 0, 1)],
    options: ["568", "837", "542"],
    answer: 1,
  },
  {
    concept: "even",
    game: 148,
    clues: [c("528", 0, 1), c("483", 0, 1), c("876", 1, 0)],
    options: ["274", "891", "372"],
    answer: 2,
  },
];
