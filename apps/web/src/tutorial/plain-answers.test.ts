// 정답 자리를 손으로 적은 마이티 문제의 답이 엔진으로 다시 구한 답과 같은지 본다. 판정 자료가 있는 문제는 그 단원의 시험이 엔진으로 본다.
import { describe, expect, it } from "vitest";

import { FRIEND_QUIZZES } from "./basics";
import { BID_STEP_DATA as BID_COUNT } from "./bid-count-lessons";
import { BID_STEP_DATA as BID_VALUE } from "./bid-value-lessons";
import { COUNT_STEP_DATA } from "./count-lessons";
import { ELECTION_STEP_DATA } from "./election-lessons";
import { ENDGAME_STEP_DATA } from "./endgame-lessons";
import { FRIEND_STEP_DATA } from "./friend-lessons";
import { FRIEND_PLAY_DATA } from "./friend-play-lessons";
import { JOKER_STEP_DATA } from "./joker-lessons";
import { JOKER_PLAY_DATA, JOKER_READ_DATA } from "./joker-play-lessons";
import { FIRST_STEP_DATA, LEAD_STEP_DATA } from "./lead-lessons";
import { LESSONS } from "./lessons";
import {
  NO_TRUMP_BID_DATA,
  NO_TRUMP_DATA,
  NO_TRUMP_MONEY_DATA,
} from "./no-trump-lessons";
import {
  COMBO_QUESTION,
  DEAL_MISS_QUESTION,
  ODDS_STEP_DATA,
} from "./odds-lessons";
import { plainAnswer, type Quiz } from "./plain-answers-suite";
import { POWER_RULE_DATA, POWER_STEP_DATA } from "./power-lessons";
import { REVIEW_STEP_DATA } from "./review-lessons";
import { ROOM_STEP_DATA } from "./room-rules-lessons";
import { RUFF_STEP_DATA } from "./ruff-lessons";
import { SCORE_STEP_DATA } from "./score-lessons";
import { SEAT_STEP_DATA } from "./seat-lessons";
import { TWO_STEP_DATA } from "./two-lessons";
import { VOID_STEP_DATA } from "./void-lessons";

/** 단원 시험이 답을 구해 보는 문제들. 조합과 딜미스 두 문제는 odds-lessons.test.ts가, 프렌드 고르기는 basics.test.ts가 본다 */
const CHECKED: readonly { has: (step: Quiz) => boolean }[] = [
  BID_COUNT,
  BID_VALUE,
  COUNT_STEP_DATA,
  ELECTION_STEP_DATA,
  ENDGAME_STEP_DATA,
  FRIEND_PLAY_DATA,
  FRIEND_STEP_DATA,
  JOKER_STEP_DATA,
  JOKER_PLAY_DATA,
  JOKER_READ_DATA,
  FIRST_STEP_DATA,
  LEAD_STEP_DATA,
  NO_TRUMP_BID_DATA,
  NO_TRUMP_DATA,
  NO_TRUMP_MONEY_DATA,
  ODDS_STEP_DATA,
  POWER_RULE_DATA,
  POWER_STEP_DATA,
  REVIEW_STEP_DATA,
  ROOM_STEP_DATA,
  RUFF_STEP_DATA,
  SCORE_STEP_DATA,
  SEAT_STEP_DATA,
  TWO_STEP_DATA,
  VOID_STEP_DATA,
  { has: (step) => FRIEND_QUIZZES.includes(step) },
  {
    has: (step) => [COMBO_QUESTION, DEAL_MISS_QUESTION].includes(step.question),
  },
];

const BY_HAND = LESSONS.flatMap((lesson) =>
  lesson.steps.flatMap((step) =>
    step.kind === "quiz" && !CHECKED.some((c) => c.has(step))
      ? [[lesson.id, step.question, step] as const]
      : [],
  ),
);

describe("정답을 손으로 적은 문제", () => {
  it("입문 단원에 있다(목록이 비면 아래 시험이 아무것도 보지 않는다)", () => {
    expect(new Set(BY_HAND.map(([id]) => id))).toContain("trick");
  });

  it.each(BY_HAND)("%s: %s", (_, __, quiz) => {
    expect(plainAnswer(quiz)).toEqual([quiz.options[quiz.answer]]);
  });
});
