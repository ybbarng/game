// 마이티 배우기 퀴즈의 화면 정답 자리(tutorial/answer-slots.ts).
import { lessonAnswerSlotSuite } from "./lesson-answer-slots-suite";
import { LESSONS } from "./lessons";

lessonAnswerSlotSuite({ 마이티: () => LESSONS });
