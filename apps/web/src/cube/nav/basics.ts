// 큐브의 기초 크기 탭(docs/47 16-35): 탭마다 보일 강의와 강 이름, 여는 크기, 강 주소. 큐브의 기초 화면이 열 때 멈추지 않게
// 강 글(`learn/courses`)을 부르지 않는다(light-screens.test.ts). 강 글이 필요한 곳은 `learn/courses`의 `basicsLessons`를 쓴다.
import { COURSE_LINES, type LessonLine } from "./course-lines";
import { lessonPath } from "./learn-paths";

/** 큐브의 기초 크기 탭 */
export const BASICS_SIZES = [2, 3, 4, 5] as const;

/**
 * 크기 탭마다 보일 기초 강의 id(차례대로). 2×2는 두 독자의 조각 강 둘을 나란히 둔다(2026-11-27 사용자): 2×2부터 하는
 * 사람의 「2×2의 조각」, 3×3을 아는 사람의 「3×3에서 2×2로」. 고르기 화면은 두지 않는다
 */
export const BASICS_IDS_BY_SIZE: Readonly<Record<number, readonly string[]>> = {
  2: ["cube-basics-222", "cube-basics-222-from333"],
  3: ["cube-basics"],
  4: ["cube-basics-444"],
  5: ["cube-basics-555"],
};

/** 크기와 상관없어 어느 탭에서나 보이는 기초 강(표기 읽기) */
const EVERY_SIZE_LESSON = "333-notation";

const linesOf = (courseId: string): readonly LessonLine[] =>
  COURSE_LINES.find((c) => c.id === courseId)?.lessons ?? [];

/** 크기 탭에 보일 강 이름(차례대로): 그 크기의 기초 강, 그다음 크기와 상관없는 강 */
export function basicsLessonLines(n: number): LessonLine[] {
  const own = (BASICS_IDS_BY_SIZE[n] ?? []).flatMap(linesOf);
  const every = Object.values(BASICS_IDS_BY_SIZE)
    .flat()
    .flatMap(linesOf)
    .filter((l) => l.id === EVERY_SIZE_LESSON && !own.includes(l));
  return [...own, ...every];
}

/** 크기 탭에서 강을 여는 주소: 그 탭의 기초 강의에 든 강이 아니면 탭 크기를 붙인다 */
export function basicsLessonHref(lessonId: string, tab: number): string {
  const path = lessonPath(lessonId);
  const own = (BASICS_IDS_BY_SIZE[tab] ?? []).flatMap(linesOf);
  return own.some((l) => l.id === lessonId) ? path : `${path}?n=${tab}`;
}

/**
 * 큐브의 기초를 열 크기 탭(보는 화면, docs/47 16-28·16-35): 주소 `?n=`가 탭에 있으면 그것, 아니면 지금 크기.
 * 지금 크기가 6×6·7×7이면 5×5(2026-11-27 사용자: 6×6·7×7 강의가 5×5 축소법을 먼저 배우게 되어 있고 조각 종류가
 * 가장 가깝다), 그 밖에 탭에 없으면 3×3
 */
export function basicsSizeFor(
  current: number,
  fromUrl?: number | null,
): number {
  const sizes = BASICS_SIZES as readonly number[];
  if (fromUrl != null && sizes.includes(fromUrl)) return fromUrl;
  if (sizes.includes(current)) return current;
  if (current >= 6) return 5;
  return 3;
}
