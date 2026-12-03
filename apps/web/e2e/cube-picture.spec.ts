import {
  goStep,
  installClock,
  no3d,
  pauseClock,
  pickSize,
  presetCurrentSize,
  shot,
  useNotationKeys,
} from "./cube";
import { NO_PHONE_LANDSCAPE } from "./projects";
import { expect, type Page, SAVE_SCREENSHOTS, test } from "./test";

/**
 * 그림 큐브(docs/55, docs/47 16-62): 지금 크기 옆 「종류」 칩, 그림 3×3 혼자 맞추기와 따로 쌓이는 기록, 해법 배우기의
 * 「센터 방향」 고리와 「센터 방향 맞추기」 강. 판정은 스크린샷이 아니라 화면 표시로 한다. 3D 그림은 보지 않으므로 끄고,
 * 무늬는 3D를 못 그릴 때의 큐브 그림(`data-picture-mark`)으로 본다. 맨 끝 시험만 사람이 볼 3D 스크린샷을 찍는다.
 */

const SCRAMBLE_TIMEOUT = 60_000;
const KIND = "[data-cube-kind]";

/** 종류(`cube.kind.v1`)를 미리 둔다 */
async function presetKind(page: Page, kind: "normal" | "picture") {
  await page.addInitScript((k) => {
    localStorage.setItem("cube.kind.v1", JSON.stringify({ v: 1, kind: k }));
  }, kind);
}

/** 섞기 글의 거꾸로를 「표기」 배치 키로 */
function inverseKeys(scramble: string): string[] {
  const keys: string[] = [];
  for (const token of scramble.trim().split(/\s+/).reverse()) {
    const code = `Key${token[0] as string}`;
    if (token.endsWith("2")) keys.push(code, code);
    else if (token.endsWith("'")) keys.push(code);
    else keys.push(`Shift+${code}`);
  }
  return keys;
}

test.describe("그림 큐브", { tag: NO_PHONE_LANDSCAPE }, () => {
  test("첫 화면: 3×3이면 크기 옆에 종류 칩, 그림을 고르면 기억하고 다른 크기에서는 숨는다", async ({
    page,
  }, info) => {
    await no3d(page);
    await page.goto("/cube");
    const kind = page.locator(KIND);
    await expect(kind).toHaveAttribute("data-value", "normal");
    await kind.locator('[data-kind-option="picture"]').click();
    await expect(kind).toHaveAttribute("data-value", "picture");
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem("cube.kind.v1")))
      .toBe('{"v":1,"kind":"picture"}');
    // 첫 화면 연출 큐브도 무늬를 그린다(3D가 없으면 무늬를 그린 큐브 그림이 대기 그림, docs/47 16-64)
    const hero = page.locator("[data-cube-hero]");
    await expect(hero).toHaveAttribute("data-hero-picture", "arrow");
    await expect(
      hero.locator('[data-hero-poster="svg"] svg[data-picture-mark="arrow"]'),
    ).toBeVisible();
    await expect(hero.locator('[data-hero-poster="image"]')).toHaveCount(0);
    await shot(page, "picture-home", info.project.name);
    await pickSize(page, "[data-cube-home-size]", 4);
    await expect(kind).toHaveCount(0);
    await expect(hero).not.toHaveAttribute("data-hero-picture");
    await pickSize(page, "[data-cube-home-size]", 3);
    await expect(kind).toHaveAttribute("data-value", "picture");
  });

  test("혼자 맞추기: 그림 종류는 센터에 무늬가 있고, 섞어 거꾸로 맞추면 그림 기록에만 쌓인다", async ({
    page,
  }, info) => {
    await no3d(page);
    await useNotationKeys(page);
    await presetCurrentSize(page, 3);
    await presetKind(page, "picture");
    await installClock(page);
    await page.goto("/cube/solo");
    await pauseClock(page);
    await expect(page.locator(KIND)).toHaveAttribute("data-value", "picture");
    await expect(
      page.locator('[data-cube-no3d] svg[data-picture-mark="arrow"]').first(),
    ).toBeVisible();
    await expect(page.locator("[data-cube-records-title]")).toHaveText(
      "3×3 그림 큐브 기록",
    );
    await page.locator("[data-cube-scramble-button]").click();
    await expect(page.locator("main[data-cube-phase]")).toHaveAttribute(
      "data-cube-phase",
      "inspect",
      { timeout: SCRAMBLE_TIMEOUT },
    );
    const scramble =
      (await page
        .locator("[data-cube-scramble]")
        .getAttribute("data-cube-scramble")) ?? "";
    for (const [i, k] of inverseKeys(scramble).entries()) {
      if (i > 0) await page.clock.fastForward(300);
      await page.keyboard.press(k);
    }
    await expect(page.locator("main[data-cube-phase]")).toHaveAttribute(
      "data-cube-phase",
      "done",
    );
    const book = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("cube.records.v1") ?? "{}"),
    );
    expect(Object.keys(book)).toEqual(["solo-3-picture"]);
    expect(book["solo-3-picture"][0].kind).toBe("picture");
    await shot(page, "picture-solo-record", info.project.name);
    // 종류를 일반으로 바꾸면 일반 기록(비어 있음)을 보인다
    await page.locator(`${KIND} [data-kind-option="normal"]`).click();
    await expect(page.locator("[data-cube-records-title]")).toHaveText(
      "3×3 기록",
    );
    await expect(page.locator("svg[data-picture-mark]")).toHaveCount(0);
  });

  test("해법 배우기: 그림 종류면 해법 화면에 「센터 방향」 고리가 붙고, 누르면 「센터 방향 맞추기」 강이 그림 큐브로 열린다", async ({
    page,
  }) => {
    await no3d(page);
    await presetCurrentSize(page, 3);
    await page.goto("/cube/methods");
    await page.locator(`${KIND} [data-kind-option="normal"]`).click();
    await page.goto("/cube/methods?method=beginner");
    await expect(page.locator("[data-method-screen]")).toBeVisible();
    await expect(page.locator('[data-parity-loop="centers"]')).toHaveCount(0);
    await page.goto("/cube/methods");
    await page.locator(`${KIND} [data-kind-option="picture"]`).click();
    // 카드 띠: 「센터 방향」은 「다 맞음」 칸 바로 앞
    const card = page.locator("[data-card-strip]").first();
    await expect(card.locator('[data-parity-loop="centers"]')).toBeVisible();
    expect(
      await card.evaluate((el) => {
        const loop = el.querySelector('[data-parity-loop="centers"]');
        const solved = el.querySelector('[data-strip-node="solved"]');
        return (
          !!loop &&
          !!solved &&
          (loop.compareDocumentPosition(solved) &
            Node.DOCUMENT_POSITION_FOLLOWING) !==
            0
        );
      }),
    ).toBe(true);
    await page.goto("/cube/methods?method=beginner");
    const loop = page.locator('[data-parity-loop="centers"]').first();
    // 해법 화면: 마지막 걸음(코너 방향)의 강 목록 다음
    expect(
      await page.locator("[data-method-steps]").evaluate((el) => {
        const loop = el.querySelector('[data-parity-loop="centers"]');
        const rows = el.querySelectorAll("[data-lessons-step]");
        const last = rows[rows.length - 1];
        return (
          !!loop &&
          !!last &&
          (last.compareDocumentPosition(loop) &
            Node.DOCUMENT_POSITION_FOLLOWING) !==
            0
        );
      }),
    ).toBe(true);
    await expect(loop).toContainText("센터 방향");
    await loop.click();
    await expect(page).toHaveURL(/\/cube\/learn\?lesson=333-picture-centers/);
    // 이동 경로: 그림 큐브 강의 › 1강 센터 방향 맞추기(docs/47 16-62)
    await expect(
      page.locator("[data-lesson-crumbs] [data-lesson-back]"),
    ).toHaveText("그림 큐브 강의");
    await expect(page.locator("[data-lesson-title]")).toHaveText(
      "1강 센터 방향 맞추기",
    );
    await expect(
      page.locator('svg[data-picture-mark="arrow"]').first(),
    ).toBeVisible();
  });

  // 사람이 보는 3D 스크린샷(E2E_SCREENSHOTS=1일 때만, 판정 없음)
  test("스크린샷: 3D 그림 큐브(혼자 맞추기·강·해법 화면·지도)", async ({
    page,
  }, info) => {
    test.skip(!SAVE_SCREENSHOTS, "사람이 볼 스크린샷만 찍는 시험");
    const p = info.project.name;
    const drawn = (scope: string) =>
      expect(
        page
          .locator(
            `${scope} [data-cube-canvas][data-cube-ready][data-cube-drawn]`,
          )
          .first(),
      ).toBeVisible({ timeout: 30_000 });
    await presetCurrentSize(page, 3);
    await presetKind(page, "picture");
    await page.goto("/cube/solo");
    await drawn("[data-cube-stage]");
    await page.locator("[data-cube-scramble-button]").click();
    await expect(page.locator("main[data-cube-phase]")).not.toHaveAttribute(
      "data-cube-phase",
      "free",
      { timeout: SCRAMBLE_TIMEOUT },
    );
    await expect(page.locator("main")).not.toHaveAttribute(
      "data-scramble-show",
      "on",
      { timeout: 30_000 },
    );
    await shot(page, "picture-solo-scrambled", p);
    await page.goto("/cube/learn?lesson=333-picture-centers");
    for (const step of [0, 2, 4, 6, 8, 10]) {
      await goStep(page, step);
      await drawn("main");
      await shot(page, `picture-lesson-${step + 1}`, p);
    }
    await page.goto("/cube/methods?method=beginner");
    await expect(
      page.locator('[data-parity-loop="centers"]').first(),
    ).toBeVisible();
    await shot(page, "picture-method", p);
    await page.goto("/cube/methods");
    await shot(page, "picture-cards", p);
    // 지도는 「다 맞음」까지 보이게 화면을 길게
    await page.setViewportSize({
      width: page.viewportSize()?.width ?? 1280,
      height: 2400,
    });
    await page.goto("/cube/methods?view=map");
    await expect(
      page.locator('[data-parity-loop="centers"]').first(),
    ).toBeVisible();
    await shot(page, "picture-map", p);
  });
});
