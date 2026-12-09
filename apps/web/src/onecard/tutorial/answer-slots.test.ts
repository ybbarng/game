// 원카드 배우기 퀴즈의 화면 정답 자리(tutorial/answer-slots.ts).
import { lessonAnswerSlotSuite } from "@/tutorial/lesson-answer-slots-suite";

import { ONECARD_LESSONS } from "./lessons";

lessonAnswerSlotSuite({ 원카드: () => ONECARD_LESSONS });
