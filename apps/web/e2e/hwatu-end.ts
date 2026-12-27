import type { TestInfo } from "@playwright/test";

import { atLeastOne } from "./at-least-one";
import { expect, type Page } from "./test";
import { brokenWords, tableSpills } from "./word-wrap";

/**
 * 가장 좁은 휴대폰(320px)에서 화투 판 끝 상자의 글(검증 결과 등)이 낱말 중간에서 갈리지 않고, 점수표가 칸을 넘지 않는지.
 * 검증 결과가 보인 뒤에 부른다. 끝나면 창 크기를 되돌린다. `scoreTable`은 그 게임의 상자에 점수표가 있는지다(고스톱은 없다)
 */
export async function expectEndBoxFitsPhone(
  page: Page,
  info: TestInfo,
  { scoreTable }: { scoreTable: boolean },
) {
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
  const tables = end.locator("table");
  if (scoreTable)
    for (const table of await atLeastOne(tables))
      expect(await tableSpills(table)).toEqual([]);
  else await expect(tables).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("hwatu-end-320.png") });
  if (before) await page.setViewportSize(before);
}
