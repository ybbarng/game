import { ONLY_PHONE_PORTRAIT } from "./projects";
import { expect, test } from "./test";
import { brokenWords, widenText } from "./word-wrap";

test("가장 좁은 휴대폰에서도 화면 글이 낱말 중간에서 갈리지 않는다", {
  tag: ONLY_PHONE_PORTRAIT,
}, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  // 따로 줄바꿈을 두지 않은 화면들: 게임 첫 화면(공용 틀), 큐브, 카드 그림 모음
  for (const path of [
    "/yut",
    "/baseball",
    "/omok",
    "/onecard",
    "/nyrongppong",
    "/cube/patterns",
    "/cube/keys",
    "/cards",
  ]) {
    await page.goto(path);
    await expect(page.locator("main h1, main p").first()).toBeVisible();
    const texts = "main :is(h1, h2, p, a, button, span):not(:has(*))";
    const { checked, broken } = await brokenWords(page.locator(texts));
    expect(checked, path).toBeGreaterThan(0);
    expect(broken, path).toEqual([]);
    // 글꼴이 더 넓은 기기에서도 같은지 넓혀서 다시 잰다. 키보드 그림의 칸은 글자 크기에 하한이 있어 더 넓으면 접히므로 뺀다
    await widenText(page.locator("main"));
    const wide = await brokenWords(page.locator(`${texts}:not([data-key] *)`));
    expect(wide.broken, `${path} 넓은 글꼴`).toEqual([]);
    // 낱말 단위로 바꾸면 긴 낱말이 상자를 밀 수 있다
    const [content, view] = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      document.documentElement.clientWidth,
    ]);
    expect(content, `${path} 가로 넘침`).toBeLessThanOrEqual(view as number);
  }
});

test("첫 화면: 게임 목록과 보안·기록으로 가는 길이 보이고 가로로 넘치지 않는다", async ({
  page,
}, info) => {
  await page.addInitScript(() =>
    sessionStorage.setItem("mighty-splash-seen", "1"),
  );
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "게임" })).toBeVisible();
  for (const [name, path] of [
    [/마이티/, "/mighty"],
    [/하트/, "/hearts"],
    // 따로 빌드한 웹판(nginx가 냄). 끝 빗금까지 그대로여야 자산 상대 주소가 맞는다
    [/무량 붕어빵/, "/bungeo/"],
    [/어떻게 지켜지나요/, "/security"],
    [/보안 배우기/, "/learn"],
    [/내 기록/, "/profile"],
  ] as const)
    await expect(page.getByRole("link", { name }).first()).toHaveAttribute(
      "href",
      path,
    );
  // 무량 붕어빵 카드는 하나뿐이고, 그림을 받아 그린다
  const bungeo = page.getByRole("link", { name: /무량 붕어빵/ });
  await expect(bungeo).toHaveCount(1);
  await expect
    .poll(() =>
      bungeo
        .locator("img")
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
  await page.screenshot({ path: info.outputPath("home.png"), fullPage: true });

  await page
    .getByRole("link", { name: /마이티/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/mighty$/);
  await page.getByRole("link", { name: /게임 목록/ }).click();
  await expect(page).toHaveURL(/\/$/);
});
