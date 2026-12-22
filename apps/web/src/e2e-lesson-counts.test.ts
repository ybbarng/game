import { describe, expect, it } from "vitest";

declare global {
  interface ImportMeta {
    glob<T>(
      pattern: string | string[],
      options: { query: "?raw"; import: "default"; eager: true },
    ): Record<string, T>;
  }
}

/**
 * 화면 시험은 배우기 단원 수·문제 묶음의 문제 수를 숫자로 적지 않는다(「0/8」, 「한 수 외통 2/13」, 「0/19강」).
 * 단원이나 문제를 더할 때마다 관계없는 화면 시험이 깨진다. 전체 수는 단원 목록(`OMOK_LESSONS.length`)이나
 * 문제 묶음(`e2e/set-size.ts`)에서 읽는다. docs/standing-rules.md 4절
 */
const FILES = import.meta.glob<string>("../e2e/*.ts", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** 단원·문제 수가 아닌 「n/전체」(파일마다) */
const NOT_LESSON_COUNTS: Readonly<Record<string, readonly string[]>> = {
  // 예측 한 장에서 고른 별 수(규칙이 정한 여섯)
  "stardraw.spec.ts": ["6/6"],
  // 별자리 퀴즈를 아직 하나도 풀지 않은 점수
  "galaxy.spec.ts": ["0/0"],
};

/**
 * 화면 글을 찾거나 견주는 자리(`getByText`·`toHaveText`·`toContainText`·`name:`·`hasText:`)에 글자 그대로 적은 「n/전체」.
 * 앞에 묶음 이름이 붙은 것과 뒤에 「강」·「단원」이 붙은 것도 본다
 */
const COUNT_TEXT =
  /(?:(?:getByText|toHaveText|toContainText)\(|\b(?:name|hasText):)\s*(["'`])((?:[^"'`\n]*[가-힣A-Za-z)] )?\d+\/\d+(?:강| ?단원(?: 마침)?)?)\1/g;

/** 한 단원의 쪽 번호(「방법 1/9」·「설명 1/6」)는 그 쪽들을 하나씩 넘겨 보는 시험이라, 「오늘 복습」은 시험이 넣은 기록 수라 뺀다 */
const OTHER_COUNT = /(?:방법|설명|오늘 복습) \d+\/\d+$/;

function lessonCounts(source: string): string[] {
  return [...source.matchAll(COUNT_TEXT)]
    .map((m) => m[2] as string)
    .filter((text) => !OTHER_COUNT.test(text));
}

describe("화면 시험의 단원 수·문제 수", () => {
  it("e2e 파일은 단원 수·문제 수를 숫자로 적지 않는다", () => {
    const found = Object.entries(FILES).flatMap(([path, source]) => {
      const file = path.replace("../e2e/", "");
      return lessonCounts(source)
        .filter((text) => !NOT_LESSON_COUNTS[file]?.includes(text))
        .map((text) => `${file}: ${text}`);
    });
    expect(
      found,
      "전체 수는 단원 목록이나 문제 묶음의 길이에서 읽는다. 단원·문제 수가 아니면 NOT_LESSON_COUNTS에 까닭과 함께 적는다",
    ).toEqual([]);
  });

  it("e2e 파일을 실제로 읽는다(검사가 빈 목록을 보지 않는다)", () => {
    const names = Object.keys(FILES).map((p) => p.replace("../e2e/", ""));
    expect(names).toContain("omok.spec.ts");
    expect(names).toContain("set-size.ts");
  });

  it("숫자로 적은 꼴을 알아보고, 자료에서 읽은 꼴과 쪽 번호는 지나친다", () => {
    expect(
      lessonCounts(
        [
          'page.getByText("0/8")',
          'page.getByText(\n  "1/5 단원 마침",\n)',
          'page.getByText("0/14단원")',
          'page.getByText("한 수 외통 2/13")',
          'locator.toHaveText("0/19강")',
          'locator.toContainText("OLL 2/9")',
          'page.getByRole("heading", { name: "업적 4/9" })',
          'page.locator("a", { hasText: "3/7" })',
        ].join(";\n"),
      ),
    ).toEqual([
      "0/8",
      "1/5 단원 마침",
      "0/14단원",
      "한 수 외통 2/13",
      "0/19강",
      "OLL 2/9",
      "업적 4/9",
      "3/7",
    ]);
    expect(
      lessonCounts(
        [
          `page.getByText(\`0/\${OMOK_LESSONS.length}\`)`,
          'page.getByText("퀸으로 메이트 방법 1/9")',
          'page.getByText("오늘 복습 1/2")',
          'step.toHaveText("다시 보기 · 1판 · 0/97")',
          'count.toHaveAttribute("data-find-count", "0/6")',
        ].join(";\n"),
      ),
    ).toEqual([]);
  });
});
