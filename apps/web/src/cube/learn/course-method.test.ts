import { describe, expect, it } from "vitest";
import { courseLabel, courseMethod, STEP_COURSES } from "./course-method";
import { BASICS, courseById, EXTRA_COURSES, METHOD_COURSES } from "./courses";
import { MAP_METHODS } from "./solve-map";

const course = (id: string) => {
  const c = courseById(id);
  if (!c) throw new Error(id);
  return c;
};

const FIXED_COURSE_TITLES = [
  "333-beginner | 3×3 처음 맞추기",
  "333-twist-first | 처음 맞추기(코너 방향 먼저)",
  // 2026-12-01 사용자 확정(docs/56 2·7절)
  "333-one-alg | 공식 하나로 맞추기",
  "222-beginner | 2×2 처음 맞추기",
  "222-from333 | 2×2(3×3을 아는 사람)",
  // 2026-12-08 새 강의, HQ 추천 이름을 사용자 확인 기한(2026-12-13 14:00)이 지나 그대로 정함(docs/47 16-86)
  "333-cross-f2l | 3×3 십자와 F2L",
  // 2026-11-29 사용자 확정(「마지막 층을 공식으로」를 되돌림, docs/47 16-39)
  "333-2look | 2단계 OLL·PLL",
  "cfop | CFOP",
  "roux | 루",
  "zz | ZZ",
  "petrus | 페트루스",
  // 2026-12-03 사용자가 이름을 맡겨 HQ가 정함: 해법 카드 이름 그대로(docs/47 16-59)
  "333-corners-first | 코너 먼저",
  "444-reduction | 4×4 축소법",
  "444-yau | 4×4 야우",
  "555-reduction | 5×5 축소법",
  "big-666-777 | 6×6·7×7 축소법",
  "bld-op | 블라인드(올드 포흐만)",
];

describe("해법·강의 이름은 사용자가 정한 값 그대로(docs/standing-rules.md 2절, 2026-11-29)", () => {
  // 이름을 바꾸면 이 시험이 깨진다. 기대값은 사용자 확인을 받은 뒤에만 고친다(#482에서 HQ가 묻지 않고 바꾼 일)
  it("해법 카드 이름과 둘째 이름", () => {
    expect(
      MAP_METHODS.map((m) => [m.id, m.title, m.alias ?? ""].join(" | ")),
    ).toEqual([
      "beginner | 처음 맞추기 | ",
      "beginner-twist-first | 처음 맞추기(코너 방향 먼저) | 신광사 해법",
      // 2026-12-01 사용자 확정, 둘째 이름 없음(docs/56 2·7절)
      "one-alg | 공식 하나로 맞추기 | ",
      "two-look | 2단계 OLL·PLL | ",
      "cfop | CFOP | 프리드리히 해법",
      "roux | 루 | ",
      "zz | ZZ | ",
      "petrus | 페트루스 | ",
      "zz-coll | ZZ(COLL·EPLL) | ",
      "zz-zbll | ZZ(ZBLL) | ",
      "cfop-1lll | CFOP(1LLL) | ",
      "corners-first | 코너 먼저 | ",
      "222-beginner | 처음 맞추기 | ",
      "222-from333 | 3×3을 아는 사람 | ",
      "ortega | 오르테가 | ",
      "444-reduction | 축소법 | ",
      "444-yau | 야우 | ",
      "555-reduction | 축소법 | ",
    ]);
  });

  it("강의 이름", () => {
    expect(METHOD_COURSES.map((c) => `${c.id} | ${c.title}`)).toEqual(
      FIXED_COURSE_TITLES,
    );
  });

  it("다른 강의 이름(해법 카드 밖)", () => {
    // 2026-12-03 사용자가 이름을 맡겨 HQ가 정함: 그림 큐브 강의(docs/47 16-62)
    expect(EXTRA_COURSES.map((c) => `${c.id} | ${c.title}`)).toEqual([
      "333-picture | 그림 큐브",
    ]);
    expect(courseLabel(course("333-picture"))).toBe("그림 큐브");
  });
});

describe("강 화면 이동 경로의 해법 이름(docs/47 16-31)", () => {
  it("해법 배우기의 모든 강의가 해법 이름을 갖는다(해법의 단계를 가르치는 강의는 빼고)", () => {
    const missing = METHOD_COURSES.filter((c) => !courseMethod(c)).map(
      (c) => c.id,
    );
    expect(missing).toEqual([...STEP_COURSES]);
  });

  it("해법의 단계를 가르치는 강의는 해법 이름 없이 강의 이름으로 부른다", () => {
    expect(courseMethod(course("333-cross-f2l"))).toBeUndefined();
    expect(courseLabel(course("333-cross-f2l"))).toBe("3×3 십자와 F2L");
  });

  it("카드가 있는 해법은 해법 카드 이름을 그대로 쓰고 그 카드로 잇는다", () => {
    for (const c of METHOD_COURSES) {
      const m = courseMethod(c);
      if (!m?.id) continue;
      const card = MAP_METHODS.find((x) => x.id === m.id);
      expect(card?.title).toBe(m.title);
      expect(card?.course).toBe(c.id);
    }
  });

  it("3×3은 해법 이름만, 다른 크기는 크기를 앞에 붙인다(3×3도 같은 이름이 다른 크기에 있으면, 크기로 시작하는 이름은 괄호로)", () => {
    // 「처음 맞추기」는 2×2·3×3 둘이라 3×3도 크기를 붙인다(2026-11-29 HQ, docs/47 16-39)
    expect(courseMethod(course("333-beginner"))?.label).toBe(
      "3×3 처음 맞추기 해법",
    );
    // 해법을 이름으로 부르는 곳은 공식 이름만, 별칭은 넣지 않는다(2026-11-28 사용자)
    expect(courseMethod(course("cfop"))?.label).toBe("CFOP 해법");
    expect(courseMethod(course("333-twist-first"))?.label).toBe(
      "처음 맞추기(코너 방향 먼저) 해법",
    );
    expect(courseMethod(course("333-2look"))?.label).toBe("2단계 OLL·PLL 해법");
    expect(courseMethod(course("222-beginner"))?.label).toBe(
      "2×2 처음 맞추기 해법",
    );
    // 「2×2 3×3을 아는 사람」은 크기 둘이 이어져 어색하다
    expect(courseMethod(course("222-from333"))?.label).toBe(
      "2×2(3×3을 아는 사람) 해법",
    );
    expect(courseMethod(course("444-yau"))?.label).toBe("4×4 야우 해법");
    expect(courseMethod(course("big-666-777"))?.label).toBe(
      "6×6·7×7 축소법 해법",
    );
    expect(courseMethod(course("bld-op"))?.label).toBe(
      "블라인드(올드 포흐만) 해법",
    );
  });

  it("별칭(둘째 이름)은 해법을 부르는 이름에 들지 않는다: 해법 카드와 해법 화면 머리에만(docs/47 16-38)", () => {
    const named = MAP_METHODS.filter((m) => m.alias && m.course);
    expect(named.map((m) => m.alias)).toEqual([
      "신광사 해법",
      "프리드리히 해법",
    ]);
    for (const m of named) {
      const word = (m.alias as string).replace(/ 해법$/, "");
      expect(courseMethod(course(m.course as string))?.label).not.toContain(
        word,
      );
    }
  });

  it("CFOP 한눈에 첫 쪽은 둘째 이름 「프리드리히 해법」과 그 유래를 밝힌다(docs/47 16-38)", () => {
    expect(MAP_METHODS.find((m) => m.id === "cfop")?.alias).toBe(
      "프리드리히 해법",
    );
    const overview = course("cfop").lessons.find(
      (l) => l.id === "cfop-overview",
    );
    expect(overview?.steps[0]?.body).toContain(
      "제시카 프리드리히가 1997년 인터넷에 정리해 올리면서 널리 퍼져, 그 이름을 따 프리드리히 해법이라고도 해요.",
    );
  });

  it("강의 이름은 해법 이름과 같다(크기 붙인 꼴, 따로 두는 강의 없음)", () => {
    // 해법마다 강의가 하나라 강의 이름(이어서 하기·강의 목록·다음에 할 것·첫 화면 「다음 해법」)이 해법 이름과 다르면
    // 같은 것을 두 이름으로 부른다(2026-11-28 사용자 「문제를 찾았으면 고쳐야지」, docs/47 16-38). 강의 이름이 더
    // 쉬웠던 다섯은 해법 이름을 강의 이름 쪽으로 맞췄다(2026-11-29 HQ, docs/47 16-39)
    const got = METHOD_COURSES.filter((c) => !STEP_COURSES.has(c.id)).map(
      (c) => [c.id, c.title, courseMethod(c)?.name],
    );
    expect(got.filter(([, title, want]) => title !== want)).toEqual([]);
  });

  it("강의를 부르는 이름(이어서 하기·강의 끝 글·다음 강의 링크)은 해법 공식 이름, 기초는 강의 이름", () => {
    expect(courseLabel(course("cfop"))).toBe("CFOP 해법");
    expect(courseLabel(course("333-twist-first"))).toBe(
      "처음 맞추기(코너 방향 먼저) 해법",
    );
    expect(courseLabel(course("444-yau"))).toBe("4×4 야우 해법");
    expect(courseLabel(BASICS)).toBe("큐브의 기초");
  });

  it("큐브의 기초는 해법이 아니라 해법 이름이 없다", () => {
    expect(courseMethod(BASICS)).toBeUndefined();
  });
});
