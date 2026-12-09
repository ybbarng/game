// 민화투 배우기 퀴즈의 화면 정답 자리(tutorial/answer-slots.ts). 화투패 익히기는 hwatu/learn이 본다.
import { lessonAnswerSlotSuite } from "@/tutorial/lesson-answer-slots-suite";

import { minhwatuLessons } from "./tutorial";

lessonAnswerSlotSuite({ 민화투: () => minhwatuLessons() });
