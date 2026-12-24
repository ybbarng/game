import { fastForwardUntil, type Page } from "./test";

/**
 * 판 끝 결과 띠가 사라질 때까지 시계를 감고, 다시 흐르게 한다. 띠는 2.6초 떠 있어 실제로 기다리면 그만큼 느리다.
 * `endHeld` 뒤처럼 시계가 멈춰 있을 때, 띠가 보이는 것을 확인한 다음 부른다
 */
export async function bannerPassed(page: Page): Promise<void> {
  const banner = page.locator("[data-result-banner]");
  await fastForwardUntil(page, async () => (await banner.count()) === 0);
  await page.clock.resume();
}
