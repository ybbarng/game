// 배우기 과정 목록(docs/47 8절). 단원 글(lessons-*.ts)을 모으는 곳은 여기 하나다.
// 단원 글을 고치면 이 파일을 부르는 화면만 다시 시험한다: 과정이 필요 없는 화면은 notation·types·alg-sets를 바로 부른다.
import { lessonPath } from "../nav/learn-paths";
import { BEGINNER_STAGE_WORDS } from "./beginner-words";
import { withFinale } from "./finale";
import { TWO_LOOK_LL } from "./lessons-2look";
import { BASICS_222, BEGINNER_222, INTRO_222_ID } from "./lessons-222";
import { BASICS_222_FROM333, FROM_333_222 } from "./lessons-222-from333";
import { BASICS_333, BEGINNER_333 } from "./lessons-333";
import {
  BASICS_444,
  BASICS_555,
  REDUCTION_444,
  REDUCTION_555,
} from "./lessons-big";
import { BIG_666_777 } from "./lessons-big67";
import { BLD_OP } from "./lessons-bld";
import { CFOP_INTRO } from "./lessons-cfop";
import { CORNERS_FIRST_333 } from "./lessons-corners-first";
import { CROSS_F2L } from "./lessons-cross-f2l";
import { ONE_ALG_333 } from "./lessons-one-alg";
import { PICTURE_333 } from "./lessons-picture";
import { ROUX } from "./lessons-roux";
import { TWIST_FIRST_333 } from "./lessons-twist-first";
import { YAU_444 } from "./lessons-yau";
import { PETRUS, ZZ } from "./lessons-zz";
import { STAGE_SPECS, withStages } from "./stage-map";
import type { Course, Lesson } from "./types";
import { ROUX_LL_WORDS, ZZ_BLOCK_WORDS, ZZ_EOLINE_WORDS } from "./zz-words";

/**
 * 먼저 배우면 좋은 과정(목록에 보이기만 하고 잠그지 않는다). 과정 끝 「다음에 할 것」은 이 표의 거꾸로다.
 * 3×3 큰 길은 처음 맞추기 → 「3×3 십자와 F2L」 → 「2단계 OLL·PLL」 → CFOP다(docs/standing-rules.md 1절, docs/60 3절).
 * 3×3을 아는 사람의 2×2는 3×3 초보자 과정을, 큰 큐브는 3×3 풀이를 쓴다. 루·ZZ·4×4 야우·블라인드는 F2L 짝만이 아니라
 * 2단계·전체 PLL 공식(A퍼뮤·Y퍼뮤·T퍼뮤·PLL 21 알아보기)도 쓰니 그대로 CFOP를 가리킨다(CFOP가 새 강의까지 잇는다).
 * courses.test.ts가 이 표에 순환이 없고 큰 길 차례가 그대로인지 본다
 */
export const REQUIRES: Record<string, string[]> = {
  // 코너 방향 먼저(신광사 해법)는 일곱 단계 모두 따로 가르치지만, 3×3 처음 맞추기와 견주어 배우면 좋다(docs/47 16-33)
  "333-twist-first": ["333-beginner"],
  // 공식 하나로 맞추기는 흰 십자를 3×3 처음 맞추기 강으로 잇는다(docs/56 3-2)
  "333-one-alg": ["333-beginner"],
  "222-from333": ["333-beginner"],
  "333-cross-f2l": ["333-beginner"],
  "333-2look": ["333-cross-f2l"],
  cfop: ["333-2look"],
  roux: ["cfop"],
  zz: ["cfop"],
  petrus: ["zz"],
  // 코너 먼저의 「코너 여덟」은 3×3 처음 맞추기의 코너 돌리기·「코너 자리」 공식 그대로다(docs/47 16-59)
  "333-corners-first": ["333-beginner"],
  "444-reduction": ["333-beginner"],
  "444-yau": ["444-reduction", "cfop"],
  "555-reduction": ["444-reduction"],
  "big-666-777": ["555-reduction"],
  "bld-op": ["cfop"],
};

const needs = (c: Course): Course => {
  const requires = REQUIRES[c.id];
  return requires ? { ...c, requires } : c;
};

/** 단계 지도를 단다(STAGE_SPECS에 있는 과정만). 마무리 단원보다 먼저 붙여 지도가 준비 단원 바로 뒤에 온다 */
const staged = (c: Course): Course => {
  const spec = STAGE_SPECS[c.id];
  return spec ? withStages(c, spec) : c;
};

/** 큐브의 기초(`/cube/basics`, docs/47 16-27) 3×3: 해법 배우기 목록에 넣지 않고 따로 보이는 과정 */
export const BASICS: Course = BASICS_333;

/** 큐브의 기초 크기 탭(docs/47 16-35) */
export const BASICS_SIZES = [2, 3, 4, 5] as const;

/**
 * 크기 탭마다 보일 기초 과정(차례대로). 2×2는 두 독자의 조각 강 둘을 나란히 둔다(2026-11-27 사용자): 2×2부터 하는
 * 사람의 「2×2의 조각」, 3×3을 아는 사람의 「3×3에서 2×2로」. 고르기 화면은 두지 않는다
 */
export const BASICS_BY_SIZE: Record<number, Course[]> = {
  2: [BASICS_222, BASICS_222_FROM333],
  3: [BASICS_333],
  4: [BASICS_444],
  5: [BASICS_555],
};

/** 크기와 상관없어 어느 탭에서나 보이는 기초 강(표기 읽기) */
const BASICS_EVERY_SIZE = BASICS_333.lessons.filter(
  (l) => l.id === "333-notation",
);

/** 크기 탭에 보일 강(차례대로): 그 크기의 기초 강, 그다음 크기와 상관없는 강 */
export function basicsLessons(n: number): Lesson[] {
  const own = (BASICS_BY_SIZE[n] ?? []).flatMap((c) => c.lessons);
  return [...own, ...BASICS_EVERY_SIZE.filter((l) => !own.includes(l))];
}

/**
 * 기초 강을 연 크기 탭(2026-12-05 2×2 처음 온 사람 점검): 크기와 상관없는 강(표기 읽기)은 여러 탭에 보여, 탭에서 열 때
 * 주소 `?n=`로 넘긴다(`basicsLessonHref`). 주소 크기 탭에 그 강이 있으면 그 탭, 아니면 그 강의 기초 과정의 탭.
 * 강 번호·돌아가기·다음 강이 이 탭을 따른다. 표기 읽기를 2×2 탭에서 열면 「3강」, 돌아가기는 2×2 탭, 다음 강은 2×2
 * 처음 맞추기 첫 강이다(전에는 3×3 탭 차례 「3강」·3×3 탭·3×3 처음 맞추기로 이어졌다)
 */
export function basicsTabOf(
  course: Course,
  lessonId: string,
  fromUrl?: number | null,
): number {
  if (fromUrl != null && basicsLessons(fromUrl).some((l) => l.id === lessonId))
    return fromUrl;
  return basicsSizeOf(course);
}

/** 기초 강 화면 머리의 강 번호: 그 크기 탭 강 목록의 차례(목록 화면의 번호와 같다) */
export function basicsLessonNo(lessonId: string, tab: number): number {
  return basicsLessons(tab).findIndex((l) => l.id === lessonId) + 1;
}

/** 크기 탭에서 강을 여는 주소: 그 강의 기초 과정 탭이 아니면 탭 크기를 붙인다 */
export function basicsLessonHref(lessonId: string, tab: number): string {
  const found = findLesson(lessonId);
  const path = lessonPath(lessonId);
  return found && basicsSizeOf(found.course) !== tab
    ? `${path}?n=${tab}`
    : path;
}

/**
 * 기초 강의 「다음 강」: 그 강을 연 크기 탭의 강의 탭이면 강의 차례대로(`nextLesson`), 다른 탭에서 연 크기와 상관없는 강
 * (표기 읽기)이면 그 탭의 첫 기초 과정이 이어지는 해법 강의의 첫 강
 */
export function basicsNext(
  course: Course,
  lessonId: string,
  tab: number,
): Lesson | null {
  if (basicsSizeOf(course) === tab) return nextLesson(course, lessonId);
  const then = BASICS_BY_SIZE[tab]?.[0]?.continues;
  return (then && courseById(then)?.lessons[0]) || null;
}

/** 큐브의 기초 과정 모두(3×3 먼저) */
export const BASICS_COURSES: Course[] = [
  BASICS_333,
  BASICS_222,
  BASICS_222_FROM333,
  BASICS_444,
  BASICS_555,
];

/** 큐브의 기초 과정인가(돌아가기·「이어서 하기」를 가른다) */
export const isBasicsCourse = (c: Course): boolean =>
  BASICS_COURSES.some((b) => b.id === c.id);

/** 이 기초 과정이 보이는 크기 탭 */
export const basicsSizeOf = (c: Course): number =>
  (BASICS_SIZES as readonly number[]).find((n) =>
    BASICS_BY_SIZE[n]?.some((b) => b.id === c.id),
  ) ?? 3;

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

/**
 * 해법 배우기(`/cube/methods`) 과정(차례대로 보여 줄 순서). 끝에 섞인 큐브를 처음부터 맞추는 마무리가 없는 과정에는 붙인다.
 * 마무리의 차례 고르기는 해법 지도 걸음 이름 그대로(docs/47 16-47·16-48·16-49, finale.test.ts가 모든 강의를 본다).
 * 공식 하나로 맞추기만 지도 걸음 이름이 길 꼬리표(쓰는 법, docs/56 3-1)라 그 걸음이 가리키는 강 제목(단계 이름)으로 둔다
 */
export const METHOD_COURSES: Course[] = [
  withFinale(staged(BEGINNER_333), {
    rule: "random-cross",
    stages: [
      "십자",
      "첫 층 코너",
      "둘째 층 엣지",
      "노란 십자",
      "옆면 맞추기",
      "코너 자리",
      "코너 방향",
    ],
    hold: "흰 면이 위, 초록 면이 앞인 그대로 흰 십자부터 맞추고, 첫 층 코너까지 맞추면 큐브를 뒤집어(z2) 흰 면을 아래로 둬요.",
    terms: BEGINNER_STAGE_WORDS,
    // 공식 훈련 묶음은 잇지 않는다: 2단계 OLL(10)은 이 과정에서 안 배운 공식이 대부분이다(다음 강의 「2단계 OLL·PLL」에서)
  }),
  withFinale(staged(TWIST_FIRST_333), {
    rule: "random-cross",
    stages: [
      "흰 십자",
      "첫 층 코너",
      "둘째 층 엣지",
      "엣지 방향",
      "엣지 위치",
      "코너 방향",
      "코너 위치",
    ],
    hold: "흰 면이 위, 초록 면이 앞인 그대로 흰 십자부터 맞추고, 첫 층 코너까지 맞추면 큐브를 뒤집어(z2) 흰 면을 아래로 둬요.",
  }),
  withFinale(staged(ONE_ALG_333), {
    rule: "random-cross",
    stages: [
      "흰 십자",
      "첫 층 코너",
      "둘째 층 엣지",
      "노란 십자",
      "위 엣지 위치",
      "위 코너 방향",
      "위 코너 위치",
    ],
    hold: "흰 면이 위, 초록 면이 앞인 그대로 흰 십자부터 맞추고, 첫 층 코너를 넣기 전에 큐브를 뒤집어(z2) 흰 면을 아래로 둬요.",
    elsewhere: "흰 십자는 3×3 처음 맞추기 강의에 있어요.",
  }),
  withFinale(staged(BEGINNER_222), {
    rule: "2x2-random",
    stages: ["첫 층", "윗면", "위 층 자리"],
    hold: "흰 코너 하나를 기준 코너로 삼아 흰 면을 위에 두고 첫 층을 맞춘 뒤, 큐브를 뒤집어(z2) 흰 면을 아래로 둬요.",
    drill: "ortega-oll",
    before: [INTRO_222_ID],
  }),
  withFinale(staged(FROM_333_222), {
    rule: "2x2-random",
    stages: ["첫 층", "코너 자리", "코너 방향"],
    hold: "흰 코너 하나를 기준 코너로 삼아 흰 면을 위에 두고 첫 층을 맞춘 뒤, 큐브를 뒤집어(z2) 흰 면을 아래로 둬요.",
    // 오르테가 OLL은 이 과정에서 배우지 않는다(2×2 처음 맞추기의 오르테가 단원에서)
  }),
  // 3×3 큰 길의 둘째 강의(docs/60 3절 1번). 해법이 아니라 2단계 OLL·PLL·CFOP의 아래 두 층이라 해법 카드·마무리가 없고,
  // 해법 목록에서는 2단계 OLL·PLL 카드 바로 앞에 강의 카드로 선다(method-lessons.ts COURSE_CARD_BEFORE)
  CROSS_F2L,
  withFinale(staged(TWO_LOOK_LL), {
    rule: "random-cross",
    stages: ["십자", "F2L", "노란 십자", "노란 면", "코너 자리", "엣지 자리"],
    hold: "흰 면이 위, 초록 면이 앞인 그대로 z2로 흰 면을 아래로 보내고, 아래에 십자를 만드는 것부터 시작해요.",
    terms:
      "F2L(First Two Layers, 아래 두 층)은 남은 아래 두 층을 코너 블럭과 엣지 블럭 짝 넷으로 채우는 단계예요.",
    elsewhere: "십자와 F2L은 3×3 십자와 F2L 강의에 있어요.",
  }),
  withFinale(staged(CFOP_INTRO), {
    rule: "random-cross",
    stages: ["십자", "F2L", "OLL", "PLL"],
    hold: "흰 면이 위, 초록 면이 앞인 그대로 z2로 흰 면을 아래로 보내고, 아래에 십자를 만드는 것부터 시작해요.",
    terms:
      "F2L(First Two Layers, 아래 두 층)은 남은 아래 두 층을 짝 넷으로 채우는 단계, OLL은 윗면을 노랗게, PLL은 위 층 조각의 자리를 맞추는 단계예요.",
    elsewhere: "십자와 F2L은 3×3 십자와 F2L 강의에 있어요.",
    drill: "f2l",
  }),
  withFinale(staged(ROUX), {
    rule: "roux-random",
    stages: [
      "첫 블록",
      "둘째 블록",
      "CMLL 방향",
      "CMLL 자리",
      "LSE 엣지 방향",
      "LSE 왼쪽·오른쪽",
      "LSE 가운데 줄",
    ],
    hold: "큐브는 흰 면이 아래로 가게 쥐어 두었으니, 지금 왼쪽에 있는 센터 블럭의 색으로 왼쪽에 첫 블록부터 만들어요.",
    terms: `${ZZ_BLOCK_WORDS} ${ROUX_LL_WORDS}`,
  }),
  // ZZ(COLL·EPLL)·ZZ(ZBLL) 카드도 이 강의를 쓰지만 「처음부터 끝까지」는 주인 카드 ZZ 화면에만 붙는다. COLL 강(docs/47
  // 16-60)은 「마지막 층」 뒤에 들고 ZZ(COLL·EPLL) 화면의 COLL 걸음에만 보인다. ZBLL 강은 없다

  withFinale(staged(ZZ), {
    rule: "zz-random",
    stages: ["EO라인", "블록", "노란 면", "코너 자리", "엣지 자리"],
    hold: "큐브는 흰 면이 아래, 초록 면이 앞이게 쥐어 두었으니, 돌려 쥐지 않고 그대로 EO라인부터 만들어요.",
    terms: `${ZZ_EOLINE_WORDS} ${ZZ_BLOCK_WORDS}`,
  }),
  // 해법 지도 페트루스 걸음 차례 그대로(docs/47 16-47). 마지막 층 세 걸음은 2단계 OLL·PLL 강의의 강이 가르친다
  withFinale(PETRUS, {
    rule: "petrus-random",
    stages: [
      "2×2×2",
      "2×2×3",
      "엣지 방향",
      "F2L 마무리",
      "노란 면",
      "코너 자리",
      "엣지 자리",
    ],
    hold: "큐브는 노란 면이 위, 초록 면이 앞이게 쥐어 두었으니, 그대로 뒤-왼쪽 아래 구석의 2×2×2 블록부터 만들어요.",
    elsewhere: "노란 면·코너 자리·엣지 자리는 2단계 OLL·PLL 강의에 있어요.",
  }),
  // 해법 지도 코너 먼저 걸음 둘 그대로(docs/47 16-59)
  withFinale(staged(CORNERS_FIRST_333), {
    rule: "random-cross",
    stages: ["코너 여덟", "엣지 열둘"],
    hold: "흰 면이 위, 초록 면이 앞인 그대로 흰 코너 블럭 넷부터 넣고, 큐브를 뒤집어(z2) 노란 코너 블럭 넷을 맞춘 뒤, 다시 뒤집어 흰 엣지부터 넣어요.",
  }),
  withFinale(staged(REDUCTION_444), {
    rule: "4x4-random",
    stages: ["센터", "엣지 짝", "3×3 맞추기"],
    hold: "지금 윗면을 흰 면, 앞면을 초록 면으로 정하고 센터부터 모아요.",
    drill: "parity-4x4",
  }),
  withFinale(staged(YAU_444), {
    rule: "4x4-random",
    stages: [
      "흰·노랑 센터",
      "흰 십자 셋",
      "옆 센터",
      "마지막 십자 엣지",
      "엣지 여덟",
      "3×3 맞추기",
    ],
    hold: "지금 윗면을 흰 면으로 정하고 흰 센터와 노란 센터부터 모은 뒤, 흰 십자 엣지 셋을 넣을 때부터는 흰 면을 아래로 쥐어요.",
    elsewhere:
      "3×3 맞추기의 F2L은 3×3 십자와 F2L 강의에, 마지막 층은 CFOP 강의에 있어요.",
  }),
  // 5×5는 마지막 강 「3×3 맞추기」에 섞인 큐브를 처음부터 끝까지 맞추는 해 보기가 있어 붙이지 않는다(docs/47 16-45·16-48)
  staged(REDUCTION_555),
  // 6×6·7×7은 4×4·5×5의 응용이라 새로 부딪히는 셋만 짧게(docs/47 16-29). 6×6·7×7 탭 둘에 함께 보인다(`sizes`)
  BIG_666_777,
  staged(BLD_OP),
].map(needs);

/**
 * 해법 배우기 목록 밖의 강의(docs/47 16-62): 그림 큐브 「센터 방향 맞추기」 강 하나. 해법이 아니라 아는 해법 끝에 붙는
 * 걸음이라 해법 카드가 없고, 지도·해법 화면의 「센터 방향」 고리(종류가 그림일 때)가 연다
 */
export const EXTRA_COURSES: Course[] = [PICTURE_333];

/**
 * 단원이 든 과정 모두: 큐브의 기초 다음에 해법 과정. 단원을 id로 찾는 곳(단원 화면·「다음에 할 것」)과 단원을 모두 보는
 * 시험은 이것을 쓴다(기초 단원 id·진도는 3×3 초보자 과정에 있던 때 그대로)
 */
export const COURSES: Course[] = [
  ...BASICS_COURSES,
  ...METHOD_COURSES,
  ...EXTRA_COURSES,
];

/** 이 과정 다음에 배우면 좋은 과정(그 과정을 먼저 배울 것으로 둔 과정들, COURSES 차례) */
export function nextCourses(course: Course): Course[] {
  return COURSES.filter((c) => c.requires?.includes(course.id));
}

/**
 * 「먼저 배우면 좋아요」에 보일 강의: 이 강의로 이어지는 큐브의 기초(`continues`)와 먼저 배우면 좋은 강의(`requires`).
 * 해법 화면과, 깊은 주소로 바로 온 사람의 강 화면 머리가 함께 쓴다(2026-12-05 처음 온 사람 점검: 처음 맞추기 해법 화면과
 * 흰 십자 강에서 큐브의 기초로 가는 길이 보이지 않았다)
 */
export function beforeCourses(course: Course): Course[] {
  return [
    ...BASICS_COURSES.filter((b) => b.continues === course.id),
    ...(course.requires ?? []).flatMap((id) => courseById(id) ?? []),
  ];
}

/** 이 강 하나를 열기 전에 보면 좋은 강(`Lesson.before`, 없는 id는 건너뛴다) */
export function beforeLessons(lesson: Lesson): Lesson[] {
  return (lesson.before ?? []).flatMap((id) => findLesson(id)?.lesson ?? []);
}

/** 해법 배우기 크기 탭에서 이 과정을 보일 크기들(`sizes`, 없으면 `size` 하나) */
export function courseSizes(course: Course): number[] {
  return course.sizes ?? [course.size];
}

/** 과정 id → 과정 */
export function courseById(id: string): Course | undefined {
  return COURSES.find((c) => c.id === id);
}

/** 단원 id → 그 단원과 과정 */
export function findLesson(
  id: string,
): { course: Course; lesson: Lesson } | null {
  for (const course of COURSES) {
    const lesson = course.lessons.find((l) => l.id === id);
    if (lesson) return { course, lesson };
  }
  return null;
}

/**
 * 단원 끝 「다음 단원」: 같은 과정의 다음 단원, 과정의 마지막 단원이면 이어 읽는 과정(`continues`)의 첫 단원.
 * 이어 읽는 과정이 없으면 없음(그때는 과정 끝 「다음에 할 것」)
 */
export function nextLesson(course: Course, lessonId: string): Lesson | null {
  const i = course.lessons.findIndex((l) => l.id === lessonId);
  if (i < 0) return null;
  const after = course.lessons[i + 1];
  if (after) return after;
  const then = course.continues ? courseById(course.continues) : undefined;
  return then?.lessons[0] ?? null;
}
