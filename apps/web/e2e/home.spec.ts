import { expect, test } from "./test";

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
    [/붕어빵 톡톡/, "/bungeo/"],
    [/어떻게 지켜지나요/, "/security"],
    [/보안 배우기/, "/learn"],
    [/내 기록/, "/profile"],
  ] as const)
    await expect(page.getByRole("link", { name }).first()).toHaveAttribute(
      "href",
      path,
    );
  // 붕어빵 톡톡 카드는 하나뿐이고, 그림을 받아 그린다
  const bungeo = page.getByRole("link", { name: /붕어빵 톡톡/ });
  await expect(bungeo).toHaveCount(1);
  await expect
    .poll(() =>
      bungeo
        .locator("img")
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  // 카드 그림과 웹판의 라이선스 전문은 첫 화면 꼬리말에서 연다
  await expect(
    page.getByRole("link", { name: "MIT 라이선스 전문" }),
  ).toHaveAttribute("href", "/licenses/bungeo-toktok.txt");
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
