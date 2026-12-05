// 이 강을 볼 때 표기(R·U′ 같은 글자)를 배웠나(2026-12-05 처음 온 사람 점검). 표기를 배우기 전 강은 힌트·단추를 말로 쓴다
// (move-words.ts). 강의 차례로 정한다: 큐브의 기초 강은 크기 탭마다 표기 읽기 앞에 놓여(`basicsLessons`) 배우기 전이고,
// 표기 읽기와 해법 강은 배운 뒤다
import { BASICS_COURSES } from "./courses";

/** 표기를 가르치는 강 */
export const NOTATION_LESSON = "333-notation";

export function knowsNotation(lessonId: string): boolean {
  if (lessonId === NOTATION_LESSON) return true;
  return !BASICS_COURSES.some((c) => c.lessons.some((l) => l.id === lessonId));
}
