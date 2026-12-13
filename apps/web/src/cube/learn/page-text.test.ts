import { describe, expect, it } from "vitest";

import { isPathId } from "../nav/learn-paths";
import { COURSES } from "./courses";
import {
  allLessonIds,
  allMethodIds,
  clip,
  INTRO_PARAGRAPHS,
  lessonPageText,
  methodPageText,
} from "./page-text";
import { MAP_METHODS } from "./solve-map";

const everyLesson = COURSES.flatMap((c) => c.lessons);

describe("강 정적 페이지 글", () => {
  it("모든 과정의 모든 강 id를 한 번씩 낸다", () => {
    const ids = allLessonIds();
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(ids)).toEqual(new Set(everyLesson.map((l) => l.id)));
  });

  it("강 id와 해법 id는 주소 한 마디로 쓸 수 있는 꼴이다", () => {
    expect(allLessonIds().filter((id) => !isPathId(id))).toEqual([]);
    expect(allMethodIds().filter((id) => !isPathId(id))).toEqual([]);
  });

  it("CFOP 강: 제목에 강 이름과 해법 이름, 설명에 강 번호와 한 줄 소개, 첫 쪽 글", () => {
    const t = lessonPageText("cfop-full");
    expect(t?.title).toBe("전체 OLL·PLL로 넓히기 · CFOP 해법 · 큐브 맞추기");
    expect(t?.heading).toBe("3강 전체 OLL·PLL로 넓히기");
    expect(
      t?.description.startsWith("CFOP 해법 3강 전체 OLL·PLL로 넓히기. "),
    ).toBe(true);
    expect(t?.crumbs.map((c) => c.href)).toEqual([
      "/cube/methods",
      "/cube/methods/cfop",
    ]);
    expect(t?.paragraphs.length).toBeGreaterThan(0);
  });

  it("해법 카드가 없는 강의의 강(십자를 아래에서): 강의 이름과 「<강의 이름> 강의」 이동 경로", () => {
    const t = lessonPageText("cfop-cross");
    expect(t?.title).toBe("십자를 아래에서 · 3×3 십자와 F2L · 큐브 맞추기");
    expect(t?.heading).toBe("1강 십자를 아래에서");
    expect(
      t?.description.startsWith("3×3 십자와 F2L 1강 십자를 아래에서. "),
    ).toBe(true);
    expect(t?.crumbs).toEqual([
      { label: "해법 배우기", href: "/cube/methods" },
      {
        label: "3×3 십자와 F2L 강의",
        href: "/cube/methods?m=333-cross-f2l",
      },
    ]);
    expect(t?.paragraphs.length).toBeGreaterThan(0);
  });

  it("모든 강의 설명은 150자 안이고, 쪽이 있는 강은 첫 쪽 글을 싣는다(문단 셋까지)", () => {
    for (const l of everyLesson) {
      const t = lessonPageText(l.id);
      expect(t, l.id).not.toBeNull();
      expect(t?.description.length, l.id).toBeLessThanOrEqual(150);
      expect(t?.title.includes(l.title), l.id).toBe(true);
      if (l.steps.length > 0)
        expect(t?.paragraphs.length, l.id).toBeGreaterThan(0);
      expect(t?.paragraphs.length, l.id).toBeLessThanOrEqual(INTRO_PARAGRAPHS);
    }
  });

  // 사이트 빌드에서는 쪽을 나중에 불러오는 강(ZBLL, `Lesson.load`)의 쪽이 비어 있다(단위 시험은 쪽을 바로 만든다)
  it("쪽을 나중에 불러오는 강도 제목·한 줄 소개는 싣는다", () => {
    const lazy = everyLesson.filter((l) => l.load);
    expect(lazy.length).toBeGreaterThan(0);
    for (const l of lazy) {
      const t = lessonPageText(l.id);
      expect(t?.summary, l.id).toBe(
        /[.!?]$/.test(l.summary) ? l.summary : `${l.summary}.`,
      );
    }
  });

  it("없는 강은 null", () => {
    expect(lessonPageText("no-such-lesson")).toBeNull();
  });

  it("설명 줄이기는 띄어쓰기에서 자르고 「…」를 붙인다", () => {
    expect(clip("가나 다라 마바", 6)).toBe("가나 다라…");
    expect(clip("가나다라마 바사아자차", 9)).toBe("가나다라마…");
    expect(clip("짧은 글")).toBe("짧은 글");
  });
});

describe("해법 정적 페이지 글", () => {
  it("모든 해법 카드 id를 낸다", () => {
    expect(allMethodIds()).toEqual(MAP_METHODS.map((m) => m.id));
  });

  it("CFOP: 제목에 둘째 이름, 본문에 단계와 강 목록", () => {
    const t = methodPageText("cfop");
    expect(t?.title).toBe("CFOP 해법 배우기 · 프리드리히 해법 · 큐브 맞추기");
    expect(t?.heading).toBe("CFOP(프리드리히 해법)");
    expect(t?.paragraphs.some((p) => p.startsWith("단계: "))).toBe(true);
    expect(t?.paragraphs.some((p) => p.includes("전체 OLL·PLL로 넓히기"))).toBe(
      true,
    );
  });

  it("모든 해법의 설명은 150자 안이다", () => {
    for (const id of allMethodIds()) {
      const t = methodPageText(id);
      expect(t, id).not.toBeNull();
      expect(t?.description.length, id).toBeLessThanOrEqual(150);
    }
  });
});
