// 숫자야구 배우기 퀴즈의 화면 정답 자리(tutorial/answer-slots.ts).
import { lessonAnswerSlotSuite } from "@/tutorial/lesson-answer-slots-suite";

import { BASEBALL_LESSONS } from "./tutorial";

lessonAnswerSlotSuite({ 숫자야구: () => BASEBALL_LESSONS });
