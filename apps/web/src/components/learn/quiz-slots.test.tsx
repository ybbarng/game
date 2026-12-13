// 보안 배우기 퀴즈의 정답 자리(tutorial/answer-slots.ts).
import { quizListSlotSuite } from "@/tutorial/lesson-answer-slots-suite";

import { ADVANCED, LESSONS } from "./LearnPage";

quizListSlotSuite({
  "보안 배우기": () => LESSONS,
  "보안 배우기 심화": () => ADVANCED,
});
