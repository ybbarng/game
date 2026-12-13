// 화투패 익히기(고스톱·민화투, 나이롱뽕 맨 앞 단원) 퀴즈의 화면 정답 자리(tutorial/answer-slots.ts).
import { lessonAnswerSlotSuite } from "@/tutorial/lesson-answer-slots-suite";

import { hwatuCardLessons } from "./card-lessons";
import { nyrongppongCardLessons } from "./hand-lessons";

lessonAnswerSlotSuite({
  "화투패 익히기": () => hwatuCardLessons(),
  "나이롱뽕 화투패": () => nyrongppongCardLessons(),
});
