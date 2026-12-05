import { describe, expect, it } from "vitest";

import { allLessonIds } from "@/cube/learn/page-text";
import { GAMES } from "@/games/registry";
import { sitemapPaths } from "./sitemap-entries";

/** 페이지 파일이 있는 주소 꼴(`app/**\/page.tsx`, 대괄호 마디는 아무 마디) */
const PAGE_PATTERNS = Object.keys(import.meta.glob("../app/**/page.tsx")).map(
  (f) => {
    const route = f
      .replace(/^\.\.\/app/, "")
      .replace(/\/page\.tsx$/, "")
      .replace(/\[[^\]]+\]/g, "[^/]+");
    return new RegExp(`^${route || "/"}$`);
  },
);

describe("사이트맵", () => {
  const paths = sitemapPaths();

  it("첫 화면과 게임 목록의 모든 게임을 싣는다", () => {
    expect(paths[0]).toBe("/");
    for (const g of GAMES) expect(paths, g.id).toContain(g.path);
  });

  it("모든 강 주소를 싣는다", () => {
    for (const id of allLessonIds())
      expect(paths, id).toContain(`/cube/learn/${id}`);
  });

  it("해법 화면 주소를 싣는다", () => {
    expect(paths).toContain("/cube/methods/cfop");
    expect(paths).toContain("/cube/methods/beginner");
  });

  it("숨긴·비공개 화면과 옛 주소 페이지는 싣지 않는다", () => {
    const hidden = [
      "/lab",
      "/cubie",
      "/cube/lab",
      "/cube/mini",
      "/stardraw/demo",
      "/sounds",
      "/profile",
      "/review",
      "/cube/learn",
    ];
    for (const h of hidden) expect(paths, h).not.toContain(h);
    expect(paths.filter((p) => p.startsWith("/lab/"))).toEqual([]);
  });

  it("겹치는 주소가 없고, 모두 페이지 파일이 있는 주소다", () => {
    expect(new Set(paths).size).toBe(paths.length);
    const orphan = paths.filter((p) => !PAGE_PATTERNS.some((r) => r.test(p)));
    expect(orphan).toEqual([]);
  });
});
