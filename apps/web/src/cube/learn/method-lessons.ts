// 해법 배우기(`/cube/methods`)의 해법 카드와 해법 화면이 보이는 강(docs/47 16-42). 강의 목록을 따로 두지 않고(2026-11-29
// 사용자), 해법 화면에서 단계 줄마다 그 단계를 배우는 강을 바로 아래에 둔다. 해법마다 강의는 하나뿐이다(`MapMethod.course`).
import { courseById, courseSizes, METHOD_COURSES } from "./courses";
import {
  edgeById,
  MAP_METHODS,
  type MapEdge,
  type MapMethod,
  type MapMethodId,
  methodSize,
} from "./solve-map";
import { teachingLessons } from "./solve-map-me";
import type { Course } from "./types";

const lessonCourse = new Map(
  METHOD_COURSES.flatMap((c) => c.lessons.map((l) => [l.id, c.id] as const)),
);
/** 강 id → 그 강이 든 강의 id */
export const courseOfLesson = (id: string) => lessonCourse.get(id);

/**
 * 단계에 붙어 있어도 해법 전체에 걸친 강(맨 앞에 둔다). 「안전한 회전」은 지도 자료에서 흰 십자 걸음에 들지만
 * 모든 단계에서 쓰는 생각이다(2026-11-29 사용자)
 */
const WHOLE_METHOD_LESSONS = new Set(["333-safe-turns"]);

/**
 * 강의의 주인 해법 카드: 그 강의를 가르치는 카드 가운데 기본으로 보이는 첫째(2×2 처음 맞추기 강의는 처음 맞추기,
 * 오르테가는 그 강의의 강 하나만 쓴다), 기본 카드가 없으면 접힌 카드. 카드가 없는 강의(블라인드, 6×6·7×7)는 없다
 */
export function courseOwner(courseId: string): MapMethod | undefined {
  // 접힌 카드(「더 보기」)만 있는 강의는 그 카드가 주인이다
  return (
    MAP_METHODS.find((m) => m.course === courseId && !m.extra) ??
    MAP_METHODS.find((m) => m.course === courseId)
  );
}

/** 해법 화면의 한 묶음: 이어진 단계(걸음) 줄과 그 아래 그 단계들을 배우는 강(강 차례) */
export interface StepGroup {
  edges: MapEdge[];
  lessons: string[];
  /**
   * 강에 소제목(`Lesson.section`)이 있으면 이어진 강을 소제목마다 나눈 것(소제목 없는 강은 title null). 없으면
   * `lessons`를 그대로 늘어놓는다
   */
  sections?: { title: string | null; lessons: string[] }[];
}

/** 강 id → 소제목 */
const lessonSection = new Map(
  METHOD_COURSES.flatMap((c) =>
    c.lessons.flatMap((l) => (l.section ? [[l.id, l.section] as const] : [])),
  ),
);

/** 강을 소제목마다 나눈다(소제목이 하나도 없으면 undefined) */
export function sectionsOf(
  lessons: readonly string[],
): StepGroup["sections"] | undefined {
  if (!lessons.some((l) => lessonSection.has(l))) return undefined;
  const out: NonNullable<StepGroup["sections"]> = [];
  for (const l of lessons) {
    const title = lessonSection.get(l) ?? null;
    const last = out.at(-1);
    if (last && last.title === title) last.lessons.push(l);
    else out.push({ title, lessons: [l] });
  }
  return out;
}

export interface MethodLessons {
  /** 해법 전체에 걸친 강(「○○ 한눈에」·「전체 흐름」·「안전한 회전」): 단계 줄 앞 */
  front: string[];
  groups: StepGroup[];
  /** 단계에 붙지 않은 뒤쪽 강(「처음부터 끝까지」 등): 단계 줄 뒤 */
  tail: string[];
  /** 이 해법의 강의 강 가운데 이 화면에 보이는 것(카드 진도 숫자의 분모, 강의 차례) */
  own: string[];
}

/**
 * 해법 화면의 단계 줄과 강. 단계마다 가르치는 강은 진도 밝기와 같은 판정(`teachingLessons`: 해법 강의의 강, 없으면
 * 앞 강의의 강)이다. 이어진 단계들이 같은 강을 나눠 가지면(CFOP OLL·PLL, 루 CMLL·LSE) 한 묶음으로 두고 강은 그 아래
 * 한 번. 단계 하나를 강 여럿이 맡으면(ZZ EO라인, 5×5 엣지) 강 차례대로 모두 둔다. 강의 주인 해법이면 단계에 붙지
 * 않은 강을 강의 차례대로 앞(첫 단계 강보다 앞)과 뒤로 나눠 둔다. 같은 강의를 쓰는 다른 카드의 단계에만 붙는 강(2×2
 * 처음 맞추기 강의의 「오르테가 소개」)은 주인 화면에서도 빼고 그 카드 화면에만 둔다. 주인이 아닌 해법(오르테가, 다른
 * 해법)은 단계에 붙은 강만 둔다. 그래서 강의의 강은 그 강의를 쓰는 카드 화면들 어딘가에 꼭 한 번 보인다
 */
export function methodLessons(m: MapMethod): MethodLessons {
  const course = m.course ? courseById(m.course) : undefined;
  const groups: StepGroup[] = [];
  const placed = new Set<string>();
  for (const id of m.edges) {
    const e = edgeById(id) as MapEdge;
    const lessons = teachingLessons(e, m, courseOfLesson).filter(
      (l) => !WHOLE_METHOD_LESSONS.has(l),
    );
    const last = groups.at(-1);
    if (last && lessons.some((l) => last.lessons.includes(l))) {
      last.edges.push(e);
      for (const l of lessons)
        if (!last.lessons.includes(l)) last.lessons.push(l);
    } else groups.push({ edges: [e], lessons: [...lessons] });
  }
  // 한 강은 한 번만(앞 묶음에 이미 있으면 뒤 묶음에서는 뺀다)
  for (const g of groups) {
    g.lessons = g.lessons.filter((l) => !placed.has(l));
    for (const l of g.lessons) placed.add(l);
  }
  // 묶음 안 강은 강의 차례로
  const order = (l: string) => {
    const c = courseById(courseOfLesson(l) ?? "");
    return c ? c.lessons.findIndex((x) => x.id === l) : 0;
  };
  for (const g of groups) {
    g.lessons.sort((a, b) => order(a) - order(b));
    const sections = sectionsOf(g.lessons);
    if (sections) g.sections = sections;
  }

  const front: string[] = [];
  const tail: string[] = [];
  const mine = course?.lessons.map((l) => l.id) ?? [];
  if (course && courseOwner(course.id) === m) {
    // 같은 강의를 쓰는 다른 카드의 걸음에만 붙는 강(2×2 처음 맞추기 강의의 「오르테가 소개」)은 그 카드 화면에만 둔다
    const others = new Set(
      MAP_METHODS.filter((x) => x !== m && x.course === course.id).flatMap(
        (x) =>
          x.edges.flatMap((id) =>
            teachingLessons(edgeById(id) as MapEdge, x, courseOfLesson),
          ),
      ),
    );
    const firstPlaced = mine.findIndex((l) => placed.has(l));
    mine.forEach((l, i) => {
      if (placed.has(l) || others.has(l)) return;
      if (firstPlaced < 0 || i < firstPlaced) front.push(l);
      else tail.push(l);
    });
  }
  const shown = new Set([...front, ...placed, ...tail]);
  return {
    front,
    groups,
    tail,
    own: mine.filter((l) => shown.has(l)),
  };
}

/**
 * 해법 화면 강 줄의 번호: 이 해법 강의의 강이면 강의 안 차례(1부터), 다른 강의에서 가져온 강(2단계 OLL·PLL 화면의 흰
 * 십자 등)이면 없음. 가져온 강에 그 강의의 번호를 달면 이 해법 강의 번호와 겹쳤다(2026-11-29 HQ, docs/47 16-42)
 */
export function lessonNumber(m: MapMethod, id: string): number | undefined {
  if (!m.course || courseOfLesson(id) !== m.course) return undefined;
  return lessonNo(id);
}

const lessonNos = new Map<string, number>();
/**
 * 강 번호(해법 화면 강 줄과 강 화면 머리 「n강」이 함께 쓴다): 주인 해법 화면에 보이는 강을 화면 차례로 1부터, 다른
 * 카드 화면에만 보이는 강(CFOP의 1LLL 강, ZZ의 COLL·ZBLL 강, 2×2의 오르테가 소개)은 그 뒤로 강의 차례대로 잇는다.
 * 강의 안 차례를 그대로 쓰면 CFOP 화면이 20강 다음 73강으로 뛰었다(2026-12-05 처음 온 사람 점검). 해법 강의가 아닌
 * 강(큐브의 기초)은 없음
 */
export function lessonNo(id: string): number | undefined {
  if (lessonNos.size === 0)
    for (const c of METHOD_COURSES) {
      const owner = courseOwner(c.id);
      const r = owner ? methodLessons(owner) : null;
      const own = r
        ? [...r.front, ...r.groups.flatMap((g) => g.lessons), ...r.tail].filter(
            (l) => courseOfLesson(l) === c.id,
          )
        : [];
      const rest = c.lessons.map((l) => l.id).filter((l) => !own.includes(l));
      for (const [i, l] of [...own, ...rest].entries()) lessonNos.set(l, i + 1);
    }
  return lessonNos.get(id);
}

/** 해법 배우기 첫 화면의 카드 하나: 지도 자료가 있는 해법이거나, 카드가 없는 강의(띠 없이 이름·진도) */
export type HomeCard =
  | { kind: "method"; m: MapMethod }
  | { kind: "course"; course: Course };

/**
 * 크기 탭 하나에 보일 강의 카드(지도 해법 카드 다음에 둔다): 주인 해법 카드가 그 크기에 없는 강의. 블라인드는 3×3,
 * 6×6·7×7 축소법은 6×6·7×7 탭
 */
export function courseCardsFor(size: number): Course[] {
  return METHOD_COURSES.filter((c) => {
    if (!courseSizes(c).includes(size)) return false;
    const owner = courseOwner(c.id);
    return !owner || methodSize(owner) !== size;
  });
}

/**
 * 해법 카드 사이에 서는 강의 카드: 강의 id → 그 앞에 설 해법 카드. 「3×3 십자와 F2L」은 해법이 아니라 2단계 OLL·PLL과 CFOP의
 * 아래 두 층이라, 3×3 큰 길 차례대로 2단계 OLL·PLL 카드 바로 앞에 둔다(docs/60 3절). 없는 강의는 해법 카드 다음에
 */
export const COURSE_CARD_BEFORE: Readonly<Record<string, MapMethodId>> = {
  "333-cross-f2l": "two-look",
};

/** 강의를 여는 해법 카드(주인 해법), 없으면 강의 카드로 */
export function homeCardOf(course: Course): HomeCard {
  const m = courseOwner(course.id);
  return m ? { kind: "method", m } : { kind: "course", course };
}
