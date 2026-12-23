import { expect, type Page } from "./test";

/**
 * 둘러앉은 판의 화면 크기를 바꾸고, 판이 새 크기로 놓일 때까지 기다린다. 무대는 바로 새 크기가 되지만 판은 다음
 * 그리기에서 놓여, 무대만 기다리면 앞 크기의 배치를 잴 수 있다. 판을 놓은 크기(`useStageSize`의 `data-stage-size`)가
 * 무대의 지금 크기와 같고, 놓는 동안 가린 판(`useRelayoutFade`)이 다시 다 보일 때까지 기다린다. 높이만 바뀐 때도
 * 기다린다
 */
export async function resizeTable(
  page: Page,
  width: number,
  height: number,
): Promise<void> {
  await page.setViewportSize({ width, height });
  const stage = page.locator("[data-stage-size]").first();
  const bar = page.locator("main header, [data-table-bar]").first();
  await expect
    .poll(async () => {
      const placed = await stage.evaluate((el) => {
        const style = getComputedStyle(el);
        const px = (v: string) => Number.parseFloat(v);
        const w =
          el.clientWidth - px(style.paddingLeft) - px(style.paddingRight);
        const h =
          el.clientHeight - px(style.paddingTop) - px(style.paddingBottom);
        const [pw = 0, ph = 0] = ((el as HTMLElement).dataset.stageSize ?? "")
          .split("x")
          .map(Number);
        return Math.abs(pw - w) < 1 && Math.abs(ph - h) < 1
          ? [window.innerWidth, window.innerHeight]
          : null;
      });
      const shown = await bar.evaluate((el) => {
        let least = 1;
        for (let e: Element | null = el; e; e = e.parentElement)
          least = Math.min(least, Number(getComputedStyle(e).opacity));
        return least;
      });
      return { placed, shown };
    }, `${width}×${height}로 놓은 판`)
    .toEqual({ placed: [width, height], shown: 1 });
}
