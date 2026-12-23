import { expect, type Page } from "./test";

/**
 * 둘러앉은 판의 화면 크기를 바꾸고, 판이 새 크기로 놓일 때까지 기다린다. `main`은 바로 새 폭이 되지만 판은 다음
 * 그리기에서 놓여, `main`만 기다리면 앞 크기의 배치를 잴 수 있다. 위 막대는 자리 판·바닥과 한 번에 놓이므로 그 폭으로
 * 보고, 놓는 동안 가린 판(`useRelayoutFade`)이 다시 다 보일 때까지 기다린다
 */
export async function resizeTable(
  page: Page,
  width: number,
  height: number,
): Promise<void> {
  await page.setViewportSize({ width, height });
  // `computeLayout`의 바깥 여백
  const gutter = Math.min(24, Math.max(8, Math.min(width, height) * 0.02));
  const bar = page.locator("main header, [data-table-bar]").first();
  await expect
    .poll(
      () =>
        bar.evaluate((el) => {
          let shown = 1;
          for (let e: Element | null = el; e; e = e.parentElement)
            shown = Math.min(shown, Number(getComputedStyle(e).opacity));
          return [Math.round(el.getBoundingClientRect().width), shown];
        }),
      `${width}×${height} 위 막대 폭과 투명도`,
    )
    .toEqual([Math.round(width - 2 * gutter), 1]);
}
