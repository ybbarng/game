// 강·해법 정적 페이지에 실을 글(docs/47 16-77): 검색 결과 제목·설명과, 스크립트가 돌기 전에도 HTML에 들어 있는 강 머리·첫 쪽
// 글. 강 화면(`LearnApp`)·해법 화면(`MethodsApp`)이 그리는 것과 같은 자료(강 제목·한 줄 소개·첫 쪽 글, 해법 카드 이름·단계)에서
// 뽑는다. 쪽을 나중에 불러오는 강(ZBLL, `Lesson.load`)은 첫 쪽 글 없이 한 줄 소개까지만 싣는다.
import { courseLabel, courseMethod } from "./course-method";
import { COURSES, findLesson, isBasicsCourse } from "./courses";
import { methodLessons } from "./method-lessons";
import { edgeById, MAP_METHODS, methodSize } from "./solve-map";
import type { Course, Lesson } from "./types";

/** 검색 결과·공유 미리보기에 붙이는 사이트 안 이름 */
const CUBE_NAME = "큐브 맞추기";

/** 정적 HTML에 싣는 첫 쪽 글의 최대 문단 수(강 하나가 수백 개라 HTML을 가볍게 두려고) */
export const INTRO_PARAGRAPHS = 3;

/** 설명(description)의 최대 글자 수. 검색 결과에 잘리지 않을 만큼 */
const DESCRIPTION_MAX = 150;

export interface PageText {
  /** 페이지 제목(`<title>`·og:title) */
  title: string;
  /** 검색 결과 설명(description·og:description) */
  description: string;
  /** 화면 머리 큰 제목(강 화면 h1과 같은 글) */
  heading: string;
  /** 머리 위 이동 경로(이름과 주소) */
  crumbs: { label: string; href: string }[];
  /** 한 줄 소개 */
  summary: string;
  /** 첫 쪽 글 문단(또는 해법 화면의 단계·강 목록) */
  paragraphs: string[];
}

/** 문장 끝에 마침표가 없으면 붙인다 */
const sentence = (s: string) =>
  /[.!?。]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`;

/** 설명 글자 수를 줄인다(낱말 중간이 아니라 띄어쓰기에서 자르고 「…」) */
export function clip(text: string, max = DESCRIPTION_MAX): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trim()}…`;
}

/** 모든 강 id(정적 페이지·사이트맵, 과정 차례) */
export function allLessonIds(): string[] {
  return [...new Set(COURSES.flatMap((c) => c.lessons.map((l) => l.id)))];
}

function lessonCrumbs(course: Course): PageText["crumbs"] {
  const method = courseMethod(course);
  // 해법 카드가 없는 해법 강의(3×3 십자와 F2L)는 강 화면 이동 경로(`LearnApp` LessonCrumbs)처럼 「<강의 이름> 강의」
  if (!method && !isBasicsCourse(course))
    return [
      { label: "해법 배우기", href: "/cube/methods" },
      { label: `${course.title} 강의`, href: `/cube/methods?m=${course.id}` },
    ];
  if (!method) return [{ label: "큐브의 기초", href: "/cube/basics" }];
  return [
    { label: "해법 배우기", href: "/cube/methods" },
    {
      label: method.label,
      href: method.id
        ? `/cube/methods/${method.id}`
        : `/cube/methods?m=${course.id}`,
    },
  ];
}

/** 강 하나의 페이지 글. 없는 강이면 null */
export function lessonPageText(id: string): PageText | null {
  const found = findLesson(id);
  if (!found) return null;
  const { course, lesson } = found;
  const no = course.lessons.findIndex((l) => l.id === lesson.id) + 1;
  const where = courseLabel(course);
  const heading = `${no}강 ${lesson.title}`;
  return {
    title: `${lesson.title} · ${where} · ${CUBE_NAME}`,
    description: clip(`${where} ${heading}. ${sentence(lesson.summary)}`),
    heading,
    crumbs: lessonCrumbs(course),
    summary: sentence(lesson.summary),
    paragraphs: firstPage(lesson),
  };
}

/** 첫 쪽 글 문단(쪽을 나중에 불러오는 강은 없음) */
function firstPage(lesson: Lesson): string[] {
  const body = lesson.steps[0]?.body ?? "";
  return body
    .split("\n")
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, INTRO_PARAGRAPHS);
}

/** 해법 이름(크기를 붙이고, 둘째 이름은 괄호로: 해법 화면 머리처럼) */
function methodName(m: (typeof MAP_METHODS)[number]): {
  base: string;
  head: string;
} {
  const size = methodSize(m);
  const base = size === 3 ? m.title : `${size}×${size} ${m.title}`;
  return { base, head: m.alias ? `${base}(${m.alias})` : base };
}

/** 모든 해법 id(정적 페이지) */
export function allMethodIds(): string[] {
  return MAP_METHODS.map((m) => m.id);
}

/** 이 해법 화면에 강이 하나라도 있나(사이트맵은 강이 있는 해법만) */
export function methodHasLessons(id: string): boolean {
  const m = MAP_METHODS.find((x) => x.id === id);
  return !!m && methodLessons(m).own.length > 0;
}

/** 해법 화면의 페이지 글. 없는 해법이면 null */
export function methodPageText(id: string): PageText | null {
  const m = MAP_METHODS.find((x) => x.id === id);
  if (!m) return null;
  const { base, head } = methodName(m);
  // 「CFOP 해법 배우기 · 프리드리히 해법」: 둘째 이름은 해법 화면 머리처럼 함께, 「해법」이 겹치지 않게 따로 둔다
  const alias = m.alias ? ` · ${m.alias}` : "";
  const steps = m.edges
    .map((e) => edgeById(e)?.title)
    .filter((s): s is string => !!s);
  const course = m.course ? COURSES.find((c) => c.id === m.course) : undefined;
  const lessons = methodLessons(m)
    .own.map((lid) => findLesson(lid)?.lesson)
    .filter((l): l is Lesson => !!l);
  const summary = course ? sentence(course.summary) : "";
  const stepLine = steps.length > 0 ? `단계: ${steps.join(" → ")}.` : "";
  const lessonLine =
    lessons.length > 0
      ? `강 ${lessons.length}개: ${lessons.map((l) => l.title).join(", ")}.`
      : "";
  return {
    title: `${base} 해법 배우기${alias} · ${CUBE_NAME}`,
    description: clip(
      [`${base} 해법을 강과 공식 연습으로 배워요.`, summary, stepLine]
        .filter(Boolean)
        .join(" "),
    ),
    heading: head,
    crumbs: [{ label: "해법 배우기", href: "/cube/methods" }],
    summary,
    paragraphs: [stepLine, lessonLine].filter(Boolean),
  };
}
