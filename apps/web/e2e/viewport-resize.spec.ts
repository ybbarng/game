import { expect, test } from "./test";

/**
 * 시험 틀의 창 크기 바꾸기(`e2e/test.ts` `waitForFrameAfterResize`). `page.setViewportSize`가 끝나면 화면의
 * ResizeObserver가 이미 바뀐 폭을 받았어야 한다. 그래야 칸 폭을 재 다시 그리는 화면(티어 이력 그래프 등)을 보는 시험이
 * 브라우저가 언제 그리는지에 따라 갈리지 않는다(2026-11-28·12-01 실패, 3D 시험 뒤 GPU 프로세스가 밀려 그리는 차례가 늦었다)
 */
test("창 크기를 바꾸면 끝나기 전에 화면의 ResizeObserver가 새 폭을 받는다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  await page.setContent(
    `<style>body{margin:0}</style><div id="box" style="height:10px"></div>`,
  );
  await page.evaluate(
    () =>
      new Promise<void>((ready) => {
        const w = window as unknown as { seen: number[] };
        w.seen = [];
        const box = document.getElementById("box") as HTMLElement;
        new ResizeObserver((entries) => {
          for (const e of entries) w.seen.push(Math.round(e.contentRect.width));
          ready();
        }).observe(box);
      }),
  );
  for (const width of [360, 1000, 420]) {
    await page.setViewportSize({ width, height: 700 });
    // 기다리지 않고 바로 읽는다: 바꾸기가 끝났을 때 이미 받았어야 한다
    expect(
      await page.evaluate(() =>
        (window as unknown as { seen: number[] }).seen.at(-1),
      ),
    ).toBe(width);
  }
});
