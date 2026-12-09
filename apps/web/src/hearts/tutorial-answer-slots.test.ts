// 하트 배우기 퀴즈의 화면 정답 자리(tutorial/answer-slots.ts).
import { lessonAnswerSlotSuite } from "@/tutorial/lesson-answer-slots-suite";

import { HEARTS_LESSONS } from "./tutorial";

lessonAnswerSlotSuite({ 하트: () => HEARTS_LESSONS });
