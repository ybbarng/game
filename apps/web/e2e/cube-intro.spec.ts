import { inputReady, keysFor, no3d, useNotationKeys } from "./cube";
import { expect, type Page, test } from "./test";
import {
  brokenWords,
  closeBracketSplits,
  everyPixel,
  overflowingGlue,
  symbolSplits,
} from "./word-wrap";

/** 3D 코드를 받지 못한 기기처럼. 막은 요청 수를 돌려준다 */
async function no3dFile(page: Page): Promise<() => number> {
  let blocked = 0;
  await page.route("**/_next/static/**/*.js", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    if (!body.includes("THREE.WebGLRenderer"))
      return route.fulfill({ response, body });
    blocked++;
    return route.abort();
  });
  return () => blocked;
}

test.describe("3D가 없는 「보는 법」", () => {
  // `page.route`로 받는 파일을 막는다
  test.use({ serviceWorkers: "block" });
  for (const how of ["3D를 못 그리는 기기", "3D 코드를 받지 못한 기기"])
    test(`사이트 쓰는 법 「보는 법」: ${how}에서도 해 보기가 그대로 있고 끝까지 할 수 있다`, {
      tag: "@only-desktop",
    }, async ({ page }) => {
      await useNotationKeys(page);
      const blocked = how.includes("코드") ? await no3dFile(page) : null;
      if (!blocked) await no3d(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/cube/intro");
      await page
        .getByRole("navigation", { name: "안내 차례" })
        .getByText("보는 법")
        .click();
      const view = page.locator("[data-intro-step='view']");
      const look = view.locator("[data-act='look']");
      await expect(look).toBeVisible();
      // 해 보기에 표시를 달아, 큐브가 그림으로 바뀐 뒤에도 같은 상자인지 본다(거울 문제와 서로 바뀌면 새 상자가 된다)
      await look.evaluate((el) => el.setAttribute("data-same-look", ""));
      const same = view.locator("[data-same-look]");
      await expect(same.locator("[data-cube-no3d]")).toBeVisible();
      await expect(view.locator("[data-intro-mirror]")).toHaveCount(0);
      await expect(view).not.toContainText("거울에서");
      await inputReady(page);
      for (const key of keysFor("x")) await page.keyboard.press(key);
      await expect(same).toHaveAttribute("data-act-passed", "");
      await expect(view).toHaveAttribute("data-intro-done", "");
      if (blocked) expect(blocked()).toBeGreaterThan(0);
    });
});

test("사이트 쓰는 법 「키 배치」: 가장 좁은 휴대폰에서 손 이름과 손가락 설명이 낱말 중간에서 갈리지 않는다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  await no3d(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/cube/intro");
  await page
    .getByRole("navigation", { name: "안내 차례" })
    .getByText("키 배치")
    .click();
  const cells = page.locator("[data-layout-rule='twoHand'] li > span");
  const words = await brokenWords(cells);
  expect(words.checked).toBeGreaterThan(5);
  expect(words.broken).toEqual([]);
});

test(
  "사이트 쓰는 법 「화면 읽기」: 가장 좁은 휴대폰에서 「✓예요」의 ✓와 뒤 글이 갈리지 않는다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await no3d(page);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/cube/intro");
    await page
      .getByRole("navigation", { name: "안내 차례" })
      .getByText("화면 읽기")
      .click();
    const step = page.locator("[data-intro-step='screen']");
    // 보기는 화면에 놓인 차례와 상관없이 원래 번호로 고른다
    await step.locator("[data-choice='1']").click();
    const answer = step.locator("[data-live-box]");
    await expect(answer).toContainText("맞아요!");
    await page.screenshot({
      path: info.outputPath("cube-intro-screen-320.png"),
      fullPage: true,
    });
    // 키캡 칩이 든 줄은 칩 글자의 높이가 달라 줄이 바뀐 것으로 보인다
    const lines = await brokenWords(step.locator("li:not(:has(kbd)), p"));
    expect(lines.checked).toBeGreaterThan(4);
    expect(lines.broken).toEqual([]);

    // 기호 뒤에서만 갈리는 폭은 몇 px뿐이라 1px씩 바꿔 가며 잰다
    // (물음은 짧아서 상자가 훨씬 좁아야 ✓에서 줄이 바뀐다)
    const texts = [
      {
        text: step.locator("li", { hasText: "✓예요" }),
        widths: everyPixel(120, 280),
      },
      {
        text: step.locator("p", { hasText: "✓는 무엇일까요?" }),
        widths: everyPixel(60, 280),
      },
      // 답 풀이는 ✓가 글 앞쪽에 있어 아주 좁은 폭에서만 갈린다
      {
        text: answer,
        widths: everyPixel(40, 280),
      },
    ];
    for (const { text, widths } of texts) {
      const symbols = await symbolSplits(text, widths);
      expect(symbols.checked).toBeGreaterThanOrEqual(widths.length);
      expect(symbols.split).toEqual([]);
      expect((await closeBracketSplits(text, widths)).split).toEqual([]);
      expect((await overflowingGlue(text, widths)).over).toEqual([]);
    }

    // 묶음을 풀면 같은 폭에서 갈린다(위 확인이 갈림을 볼 수 있다)
    await page.addStyleTag({
      content: "[data-keep-josa] { white-space: normal !important; }",
    });
    for (const { text, widths } of texts)
      expect((await symbolSplits(text, widths)).split).not.toEqual([]);
  },
);
