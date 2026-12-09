// 강의 → 해법 이름(강 화면 이동 경로, docs/47 16-31). 이름은 해법 카드(`solve-map.ts` MAP_METHODS)와 같은 것을 쓴다.
import { MAP_METHODS, type MapMethodId } from "./solve-map";
import type { Course } from "./types";

/**
 * 해법 카드가 없는 강의의 해법 이름. 6×6·7×7은 지도·카드가 없고(docs/47 16-29) 4×4·5×5 축소법을 넓힌 것,
 * 블라인드 강의는 올드 포흐만 해법 하나를 가르친다(이름은 강의 이름과 같게, 2026-11-29 HQ docs/47 16-39)
 */
const NO_CARD: Readonly<Record<string, string>> = {
  "big-666-777": "축소법",
  "bld-op": "블라인드(올드 포흐만)",
};

/**
 * 해법이 아니라 여러 해법이 함께 쓰는 단계를 가르치는 강의(해법 카드·해법 이름이 없고 강의 이름으로 부른다). 「3×3 십자와
 * F2L」은 2단계 OLL·PLL과 CFOP의 아래 두 층이다(docs/60 3절)
 */
export const STEP_COURSES: ReadonlySet<string> = new Set(["333-cross-f2l"]);

export interface CourseMethod {
  /** 해법 카드 이름(「CFOP」, 「축소법」) */
  title: string;
  /** 해법 카드 id. 카드가 없는 해법은 없다 */
  id?: MapMethodId;
  /**
   * 해법을 이름으로 부르는 곳에 쓰는 공식 이름 「<크기 붙인 해법 이름> 해법」(「2×2 처음 맞추기 해법」). 둘째
   * 이름(별칭)은 넣지 않는다: 별칭은 해법 카드와 해법 화면 머리에만(2026-11-28 사용자, docs/47 16-38)
   */
  label: string;
  /** 크기를 앞에 붙인 해법 이름(「CFOP」, 「4×4 야우」). 강의 이름(`Course.title`)은 이것과 같게 둔다 */
  name: string;
}

const sizeText = (course: Course) =>
  (course.sizes ?? [course.size]).map((n) => `${n}×${n}`).join("·");

/**
 * 크기를 붙일지: 3×3이 아니면 붙인다. 3×3도 다른 크기에 같은 이름의 카드가 있으면 붙인다(「처음 맞추기」는 2×2·3×3
 * 둘이라 「3×3 처음 맞추기」, 2026-11-29 HQ docs/47 16-39)
 */
function needsSize(course: Course, title: string): boolean {
  if (course.sizes || course.size !== 3) return true;
  return MAP_METHODS.some(
    (m) => !m.extra && m.title === title && (m.size ?? 3) !== 3,
  );
}

/**
 * 크기 붙인 이름. 이름이 크기(숫자)로 시작하면 크기 뒤에 괄호로 둔다: 「2×2 3×3을 아는 사람」은 크기 둘이 이어져
 * 어색해 「2×2(3×3을 아는 사람)」(2026-11-29 HQ docs/47 16-39)
 */
function sizedName(course: Course, title: string): string {
  if (!needsSize(course, title)) return title;
  const size = sizeText(course);
  return /^\d/.test(title) ? `${size}(${title})` : `${size} ${title}`;
}

/**
 * 강의를 사용자에게 부르는 이름: 해법이면 공식 이름 「○○ 해법」(이어서 하기·강의 끝 글·다음 강의 링크, 별칭 없음),
 * 해법이 아닌 강의(큐브의 기초)는 강의 이름(2026-11-28 사용자, docs/47 16-38)
 */
export const courseLabel = (course: Course): string =>
  courseMethod(course)?.label ?? course.title;

/**
 * 이 강의가 가르치는 해법. 카드가 여럿이면(2×2 처음 맞추기 강의 = 처음 맞추기·오르테가) 기본으로 펼친 카드의 첫째.
 * 해법이 아닌 강의(큐브의 기초)는 없다
 */
export function courseMethod(course: Course): CourseMethod | undefined {
  // 접힌 카드(「더 보기」)만 있는 해법은 그 카드를 쓴다
  const card =
    MAP_METHODS.find((m) => m.course === course.id && !m.extra) ??
    MAP_METHODS.find((m) => m.course === course.id);
  const title = card?.title ?? NO_CARD[course.id];
  if (!title) return undefined;
  const name = sizedName(course, title);
  return {
    title,
    ...(card ? { id: card.id } : {}),
    name,
    label: `${name} 해법`,
  };
}
