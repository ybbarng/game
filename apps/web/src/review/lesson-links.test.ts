import { describe, expect, it } from "vitest";

import { HEARTS_LESSONS } from "@/hearts/tutorial";
import { minhwatuLessons } from "@/minhwatu/tutorial";
import { LESSONS as MIGHTY_LESSONS } from "@/tutorial/lessons";

import { REVIEW_LESSON_LINKS, REVIEW_PAGE_LINK } from "./lesson-links";

const LESSONS = {
  mighty: MIGHTY_LESSONS,
  hearts: HEARTS_LESSONS,
  minhwatu: minhwatuLessons(),
};

describe("지난 게임 화면과 복기 단원을 잇는 단추", () => {
  it("단추가 있는 게임은 마이티와 하트와 민화투다", () => {
    expect(Object.keys(REVIEW_LESSON_LINKS)).toEqual(Object.keys(LESSONS));
  });

  it.each(Object.entries(LESSONS))(
    "%s: 단추가 여는 단원이 있고, 그 단원은 지난 게임 화면으로 돌아간다",
    (game, lessons) => {
      const url = new URL(REVIEW_LESSON_LINKS[game]?.href ?? "", "http://x");
      expect(url.pathname).toBe(`/${game}`);
      const id = url.searchParams.get("lesson");
      expect(lessons.find((l) => l.id === id)?.after).toBe(REVIEW_PAGE_LINK);
    },
  );
});
