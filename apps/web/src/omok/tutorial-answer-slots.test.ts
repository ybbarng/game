// 오목 배우기 퀴즈의 화면 정답 자리(tutorial/answer-slots.ts).
import { lessonAnswerSlotSuite } from "@/tutorial/lesson-answer-slots-suite";

import { OMOK_LESSONS } from "./tutorial";

lessonAnswerSlotSuite({ 오목: () => OMOK_LESSONS });
