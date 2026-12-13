// 체스 배우기 퀴즈의 화면 정답 자리(tutorial/answer-slots.ts).
import { lessonAnswerSlotSuite } from "@/tutorial/lesson-answer-slots-suite";

import { CHESS_LESSONS } from "./tutorial";

lessonAnswerSlotSuite({ 체스: () => CHESS_LESSONS });
