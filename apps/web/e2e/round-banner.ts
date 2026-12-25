import type { Page } from "./test";

/** 한 번에 감는 시간(ms) */
const STEP = 300;
/** 띠가 이보다 오래(ms) 남아 있으면 사람이 결과를 보기까지 너무 오래 기다린다. 띠는 2.6초 뜬다(`ResultBanner`) */
const LONGEST = 5_000;

/**
 * 판 끝 결과 띠가 사라질 때까지 시계를 감고, 다시 흐르게 한다. 띠는 2.6초 떠 있어 실제로 기다리면 그만큼 느리다.
 * `endHeld` 뒤처럼 시계가 멈춰 있을 때, 띠가 보이는 것을 확인한 다음 부른다
 */
export async function bannerPassed(page: Page): Promise<void> {
  const banner = page.locator("[data-result-banner]");
  for (let wound = 0; (await banner.count()) > 0; wound += STEP) {
    if (wound >= LONGEST)
      throw new Error(`결과 띠가 ${LONGEST / 1000}초 넘게 사라지지 않는다`);
    await page.clock.fastForward(STEP);
  }
  await page.clock.resume();
}
