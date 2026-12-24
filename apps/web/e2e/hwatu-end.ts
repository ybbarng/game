import type { TestInfo } from "@playwright/test";

import { expect, type Page } from "./test";
import { brokenWords, tableSpills } from "./word-wrap";

/**
 * 가장 좁은 휴대폰(320px)에서 화투 판 끝 상자의 글(검증 결과 등)이 낱말 중간에서 갈리지 않고, 점수표가 칸을 넘지 않는지.
 * 검증 결과가 보인 뒤에 부른다. 끝나면 창 크기를 되돌린다
 */
export async function expectEndBoxFitsPhone(page: Page, info: TestInfo) {
  const before = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 640 });
  const end = page.locator("[data-hwatu-end]");
  await expect
    .poll(() => end.evaluate((el) => el.getBoundingClientRect().right))
    .toBeLessThanOrEqual(320);
  // 점수표 이름 칸의 약 이름(「초약」)도 갈리지 않는다
  const words = await brokenWords(end.locator("p, td > span"));
  expect(words.checked).toBeGreaterThan(0);
  expect(words.broken).toEqual([]);
  for (const table of await end.locator("table").all())
    expect(await tableSpills(table)).toEqual([]);
  await page.screenshot({ path: info.outputPath("hwatu-end-320.png") });
  if (before) await page.setViewportSize(before);
}
