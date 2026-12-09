// 나이롱뽕 배우기 퀴즈의 화면 정답 자리(tutorial/answer-slots.ts). 맨 앞 화투패 단원은 hwatu/learn이 본다.
import { lessonAnswerSlotSuite } from "@/tutorial/lesson-answer-slots-suite";

import { NYRONGPPONG_LESSONS } from "./tutorial";

lessonAnswerSlotSuite({ 나이롱뽕: () => NYRONGPPONG_LESSONS });
