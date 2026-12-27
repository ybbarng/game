// 화면 시험이 요소들을 하나씩 볼 때는 하나 이상 있는지부터 본다. `locator.all()`은 기다리지 않아서, 화면이 아직 뜨지 않았거나
// 고르는 글이 낡으면 빈 목록을 돌고 아무것도 보지 않은 채 통과한다. `e2e/at-least-one.ts`의 `atLeastOne`을 쓴다
import { describe, expect, it } from "vitest";

const FILES: Record<string, string> = import.meta.glob("../e2e/*.ts", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** 하나도 없는 것이 맞을 때가 있는 자리(파일마다 도는 것)와 까닭 */
const MAY_BE_EMPTY: Record<string, Record<string, string>> = {
  "hearts-review.spec.ts": {
    'page.locator("main table")':
      "표가 없는 쪽이 있다. 단원 전체에서 하나 이상 쟀는지는 끝에 본다",
  },
};

/** 개수를 보지 않고 도는 목록. 이름으로 부른 것은 그 이름을 `expect`로 확인했으면 된다 */
function unchecked(source: string): string[] {
  return [
    ...source.matchAll(
      / of \(?\s*await ((?:(?! of \(?\s*await )[^;]){1,300}?)\s*\.all\(\)/g,
    ),
  ]
    .map((m) => (m[1] as string).replace(/\s+(?=\.)/g, ""))
    .filter(
      (list) =>
        !(
          /^\w+$/.test(list) &&
          new RegExp(`expect\\(\\s*${list}\\b`).test(source)
        ),
    );
}

const found = Object.entries(FILES).map(
  ([path, source]) => [path.replace("../e2e/", ""), unchecked(source)] as const,
);

describe("화면 시험의 빈 목록", () => {
  it("요소들을 하나씩 보는 곳은 하나 이상인지 확인한다", () => {
    expect(
      found.flatMap(([file, lists]) =>
        lists
          .filter((list) => !(list in (MAY_BE_EMPTY[file] ?? {})))
          .map((list) => `${file}: ${list}`),
      ),
    ).toEqual([]);
  });

  it("까닭을 적은 자리는 지금도 있다", () => {
    const now = new Map(found);
    expect(
      Object.entries(MAY_BE_EMPTY).flatMap(([file, lists]) =>
        Object.keys(lists).filter((list) => !now.get(file)?.includes(list)),
      ),
    ).toEqual([]);
  });

  it("개수를 보지 않고 도는 꼴을 알아본다", () => {
    expect(
      unchecked('for (const p of await page.locator("main p").all())'),
    ).toEqual(['page.locator("main p")']);
    expect(
      unchecked(
        'for (const [i, p] of (await page.locator("main p").all()).entries())',
      ),
    ).toEqual(['page.locator("main p")']);
    expect(
      unchecked(
        'for (const b of await page.getByRole("button", { name }).all())',
      ),
    ).toEqual(['page.getByRole("button", { name })']);
    expect(
      unchecked(
        "for (const a of await atLeastOne(rows)) {\n  for (const b of await a.filter({ hasText: see }).all())",
      ),
    ).toEqual(["a.filter({ hasText: see })"]);
    expect(unchecked("for (const a of await cards.all())")).toEqual(["cards"]);
    expect(
      unchecked(
        "await expect(cards).toHaveCount(2);\nfor (const a of await cards.all())",
      ),
    ).toEqual([]);
  });
});
