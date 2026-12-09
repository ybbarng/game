// 바둑 배우기·수 배우기 단원 퀴즈의 화면 정답 자리(tutorial/answer-slots.ts).
import { lessonAnswerSlotSuite } from "@/tutorial/lesson-answer-slots-suite";

import { BADUK_STUDY_LESSONS } from "./study-lessons";
import { BADUK_LESSONS } from "./tutorial";

lessonAnswerSlotSuite({
  "바둑 배우기": () => BADUK_LESSONS,
  "바둑 수 배우기 단원": () => BADUK_STUDY_LESSONS,
});
