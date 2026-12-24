import type { Locator, Page } from "./test";

/** 대기실 「시작하기」가 창 아래에 붙는 상태인지(낮은 창과 누를 수 없을 때는 붙지 않는다) */
export const startSticks = (start: Locator) =>
  start.evaluate((button) => getComputedStyle(button).position === "sticky");

/** 이 탭을 두고 다른 탭을 보는 것처럼 만든다. 화면은 그대로 그려진다 */
export const lookAway = (page: Page) =>
  page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { value: "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });

/** Tab으로 대기실을 처음부터 끝까지 옮겨 다니며, 초점이 「시작하기」 뒤에 가린 것의 이름을 모은다 */
export async function hiddenBehindStart(
  page: Page,
  start: Locator,
): Promise<{ visited: string[]; hidden: string[] }> {
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    scrollTo(0, 0);
  });
  const visited: string[] = [];
  const hidden: string[] = [];
  const button = await start.elementHandle();
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press("Tab");
    const at = await page.evaluate((startButton) => {
      const focused = document.activeElement;
      if (!focused || focused === document.body || !startButton) return null;
      const a = focused.getBoundingClientRect();
      const b = startButton.getBoundingClientRect();
      return {
        name:
          focused.getAttribute("aria-label") ??
          focused.getAttribute("placeholder") ??
          focused.textContent?.trim() ??
          "",
        isStart: focused === startButton,
        covered:
          focused !== startButton && a.bottom > b.top && a.top < b.bottom,
      };
    }, button);
    if (!at) break;
    visited.push(at.name);
    if (at.covered) hidden.push(at.name);
    if (at.isStart) break;
  }
  return { visited, hidden };
}
