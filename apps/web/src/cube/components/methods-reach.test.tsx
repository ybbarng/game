// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { courseSizes, METHOD_COURSES } from "@/cube/learn/courses";
import type { MapMethodId } from "@/cube/learn/solve-map";
import { methodPath } from "@/cube/nav/learn-paths";

import { MethodsApp } from "./MethodsApp";

/**
 * 해법 배우기 첫 화면에서 모든 강의의 모든 강에 들어갈 수 있는지(크기 탭 → 카드 → 해법·강의 화면). 화면 부품을 그대로
 * 그려 카드마다 연 화면의 강을 모은다. 카드 주소가 실제로 열리는지와 눌러서 들어갔다 돌아오는 길은 화면 시험
 * `cube-solve-map.spec.ts`가 본다
 */

beforeEach(() => {
  localStorage.clear();
  // jsdom에는 스크롤이 없다(강의 화면을 열면 맨 위로 올린다)
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const values = (root: ParentNode, attr: string) =>
  [...root.querySelectorAll(`[${attr}]`)].map(
    (el) => el.getAttribute(attr) as string,
  );

const find = (selector: string): HTMLElement => {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) throw new Error(`${selector} 없음`);
  return el;
};

const SIZES = [...new Set(METHOD_COURSES.flatMap(courseSizes))].sort();

it("강의가 있는 크기마다 탭이 있다", () => {
  render(<MethodsApp />);
  expect(values(document, "data-size-tab").sort()).toEqual(SIZES.map(String));
});

it.each(SIZES)(
  "크기 %i 탭의 카드로 연 화면들에 그 크기 강의의 모든 강이 있다",
  (size) => {
    const seen = new Set<string>();
    render(<MethodsApp />);
    fireEvent.click(find(`[data-size-tab="${size}"]`));
    const list = find(`[data-course-size="${size}"]`);
    const methods = values(list, "data-card");
    for (const id of methods)
      expect(find(`[data-card="${id}"]`).getAttribute("href")).toBe(
        methodPath(id as MapMethodId),
      );
    // 지도 자료가 없는 강의는 같은 페이지 안에서 열린다
    for (const id of values(list, "data-card-course")) {
      fireEvent.click(find(`[data-card-course="${id}"]`));
      const screen = find(`[data-course-screen="${id}"]`);
      for (const lesson of values(screen, "data-lesson")) seen.add(lesson);
      fireEvent.click(find("[data-method-back]"));
      find(`[data-card-course="${id}"]`);
    }
    cleanup();
    for (const id of methods) {
      render(<MethodsApp method={id as MapMethodId} />);
      const screen = find("[data-method-screen]");
      for (const lesson of values(screen, "data-lesson")) seen.add(lesson);
      cleanup();
    }
    const lessons = METHOD_COURSES.filter((c) =>
      courseSizes(c).includes(size),
    ).flatMap((c) => c.lessons.map((l) => l.id));
    expect(lessons.filter((id) => !seen.has(id))).toEqual([]);
  },
);
