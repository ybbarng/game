// 이 강을 볼 때 표기(R·U′ 같은 글자)를 배웠나(2026-12-05 처음 온 사람 점검). 표기를 배우기 전 강은 힌트·단추를 말로 쓴다
// (move-words.ts). 강의 차례로 정한다: 큐브의 기초 강은 크기 탭마다 표기 읽기 앞에 놓여(`basicsLessons`) 배우기 전이고,
// 표기 읽기와 해법 강은 배운 뒤다
import { BASICS_COURSES } from "./courses";

/** 표기를 가르치는 강 */
export const NOTATION_LESSON = "333-notation";

/**
 * 다른 강의를 마친 사람을 위한 기초 강의: 표기를 아는 독자라 배운 뒤로 본다(2026-12-05 2×2 처음 온 사람 점검).
 * 「3×3에서 2×2로」와 4×4는 「3×3 처음 맞추기를 마쳤다면」, 5×5는 「4×4 축소법을 마쳤다면」으로 열고 글이 R' D' R D·
 * 2R 같은 표기를 그대로 쓴다. 배우기 전으로 보면 단추가 면 이름 여섯뿐이라 4×4·5×5 놀이판의 「안쪽 층을 돌려 보세요」를
 * 단추로 할 수 없었다
 */
const FOR_READERS_WHO_KNOW = [
  "cube-basics-222-from333",
  "cube-basics-444",
  "cube-basics-555",
];

export function knowsNotation(lessonId: string): boolean {
  if (lessonId === NOTATION_LESSON) return true;
  const basics = BASICS_COURSES.find((c) =>
    c.lessons.some((l) => l.id === lessonId),
  );
  return !basics || FOR_READERS_WHO_KNOW.includes(basics.id);
}
