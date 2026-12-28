import { goStep, goToStep, lowQuality } from "./cube";
import { openStep } from "./cube-step";
import { expect, type Page, test } from "./test";
import { brokenWords } from "./word-wrap";

/**
 * 3D 길 확인(2026-11-04, #1 느린 시험 줄이기와 함께). 다른 큐브 화면 시험은 시간을 아끼려고 「3D 끄기」(e2e/cube.ts
 * `no3d`)로 큐브 그림(SVG) 길을 탄다. 그러면 3D 그림이 깨져도 그 시험들은 모두 통과하므로, 3D를 띄우는 부품마다 하나씩
 * 3D를 켠 채로 장면이 만들어져 GPU가 첫 장을 다 그리는지(`data-cube-ready`·`data-cube-drawn`/`data-hero-shown`) 여기서
 * 본다. 장면 하나만 띄우고 끝낸다(GPU 없는 CI는 장면 하나에 몇 초 걸린다). 첫 장을 다 그리기 전에 끝내면 같은 작업자의
 * 다음 시험이 남은 GPU 일을 떠안아 화면이 몇 초 멈춘다(2026-11-29 cube-tiers). 친 수를 따라 그리는지는 cube-lab,
 * 손가락 밀기는 cube-home이 본다.
 *
 * | 부품 | 화면 |
 * |---|---|
 * | CubePlay(혼자·해 보기·훈련·대결·패턴 만들어 보기·십자 훈련) | /cube/solo |
 * | DemoCube(시연: 배우기·공식·패턴·핑거 트릭) | /cube/fingers |
 * | StillCube(배우기 글·찾기·문제 단계) | 흰 십자 단원 첫 단계 |
 * | PracticeCube(키 익히기·조작 훈련) | /cube/keys/learn |
 * | StateCube(큐브의 수학) | 방향과 홀짝 카드 |
 * | CubeHero(첫 화면 연출) | /cube |
 * | 거울 판(뒷면 보기, StillCube) | 조각과 만나기 「센터 블럭 세기」 |
 * | 강 안 거울 판(DemoCube 시연·곁 그림) | 333-tf-place 코너 위치 시연(노란 고리를 단 큐브), 3×3에서 2×2로 첫 쪽 |
 *
 * 거울 판이 있고 없음과 그에 맞춘 글만 보는 시험은 `lowQuality`로 돌린다. 보통 품질의 거울 판은 「뒷면 거울 판이 생기고…」가
 * 그린다. 첫 화면의 WebGL 문맥 잃음 시험도 생김새를 보지 않아 `lowQuality`다
 */

/** GPU 없는 CI는 첫 장면에 5초 넘게 걸린다(멈춘 시험을 잡는 상한) */
const SCENE = { timeout: 30_000 };

// 부품의 3D 길은 화면 크기와 상관없어 데스크톱 하나로 본다(e2e/projects.ts FILE_ONLY)
async function skipSplash(page: Page) {
  await page.addInitScript(() =>
    sessionStorage.setItem("mighty-splash-seen", "1"),
  );
}

test("3D: 혼자 맞추기 큐브(CubePlay)", async ({ page }) => {
  await skipSplash(page);
  await page.goto("/cube/solo");
  await expect(
    page.locator(
      "[data-cube-stage] [data-cube-canvas][data-cube-ready][data-cube-drawn]",
    ),
  ).toBeVisible(SCENE);
});

test("3D: 시연 큐브(DemoCube)", async ({ page }) => {
  await skipSplash(page);
  // 핑거 트릭은 첫 화면에 시연 큐브 하나만 띄운다. 배우기 단원으로 가면 정지 큐브 장면을 먼저 만들고 시연 단계로
  // 넘어가 장면을 둘 만들었다(CI 14초, 2026-11-04 game-85). 시연이 도는 것은 기다리지 않고 장면이 생겼는지만 본다
  await page.goto("/cube/fingers");
  await expect(
    page.locator(
      "[data-cube-demo] [data-cube-canvas][data-cube-ready][data-cube-drawn]",
    ),
  ).toBeVisible(SCENE);
});

// 강 안 거울 판 셋은 장면을 하나씩 띄워 따로 본다(셋을 한 시험에 이으면 GPU 없는 CI에서 40초 넘게 걸렸다)
test("3D: 강 안의 시연 큐브도 해 보기 큐브와 같은 거울 판을 단다(docs/47 16-37)", async ({
  page,
}) => {
  await skipSplash(page);
  await lowQuality(page);
  // 시연(DemoCube): 강 밖 시연(핑거 트릭 등)은 거울이 없고, 강 안은 기본 설정이라 판 셋이 뜬다
  // 쥐는 기준 조각에 노란 고리를 두른 쪽으로 열어, 고리를 단 큐브도 3D로 끝까지 그리는지 함께 본다
  await openStep(
    page,
    "333-tf-place",
    (s) => s.kind === "demo" && s.focus !== undefined,
  );
  await expect(
    page.locator(
      "[data-cube-demo] [data-cube-canvas][data-cube-ready][data-cube-drawn]",
    ),
  ).toHaveAttribute("data-cube-mirror", "on", SCENE);
});

test("3D: 강 안의 곁 그림(작은 3×3)과 단계 큐브도 같은 거울 판을 단다(docs/47 16-37)", async ({
  page,
}) => {
  await skipSplash(page);
  await lowQuality(page);
  // 곁 그림(220px 칸이던 작은 3×3)과 단계 큐브 모두
  await page.goto("/cube/learn/222-from333-corners");
  const still = page.locator("[data-cube-still] [data-cube-canvas]");
  await expect(still).toHaveCount(2);
  for (const c of await still.all()) {
    await expect(c).toHaveAttribute("data-cube-mirror", "on", SCENE);
    await expect(c).toHaveAttribute("data-cube-drawn", "", SCENE);
  }
});

test("3D: 강 안의 문제 그림(MiniCube)도 같은 거울 판을 단다(docs/47 16-37)", async ({
  page,
}) => {
  await skipSplash(page);
  await lowQuality(page);
  // 휴대폰 폭에서도 한 칸이 거울 최소 폭을 넘는다. 문제 그림은 몇 장이든 두 칸씩 같은 크기로 놓이니, 그림마다 장면을
  // 하나씩 띄우는 시간을 아끼려고 그림이 가장 적은(둘) 문제로 본다
  await openStep(
    page,
    "333-piece-moves",
    (s) => s.quiz?.pictures !== undefined,
  );
  const grips = page.locator("[data-quiz-picture] [data-cube-canvas]");
  await expect(grips).toHaveCount(2);
  for (const c of await grips.all()) {
    await expect(c).toHaveAttribute("data-cube-mirror", "on", SCENE);
    await expect(c).toHaveAttribute("data-cube-drawn", "", SCENE);
  }
});

test("3D: 정지 큐브(StillCube)", async ({ page }) => {
  await skipSplash(page);
  await page.goto("/cube/learn/333-white-cross");
  await expect(
    page.locator("[data-cube-still] [data-cube-ready][data-cube-drawn]"),
  ).toHaveCount(1, SCENE);
});

test("3D: 연습 큐브(PracticeCube)", async ({ page }) => {
  await skipSplash(page);
  await page.goto("/cube/intro?part=keys");
  await expect(
    page.locator("[data-practice-cube] [data-cube-ready][data-cube-drawn]"),
  ).toHaveCount(1, SCENE);
});

test("3D: 수학 큐브(StateCube)", async ({ page }) => {
  await skipSplash(page);
  await page.goto("/cube/math#orient");
  await expect(page.locator("[data-cube-math='orient']")).toBeVisible();
  await expect(
    page.locator(
      "[data-cube-math='orient'] [data-cube-ready][data-cube-drawn]",
    ),
  ).toHaveCount(1, SCENE);
});

test("3D: 첫 화면 연출(CubeHero)", async ({ page }) => {
  await skipSplash(page);
  // 시험 기본은 움직임 줄이기라 연출을 끈다. 여기서만 켠다
  await page.emulateMedia({ reducedMotion: "no-preference" });
  // 3D가 준비된 순간에 대기 그림이 아직 있었는지(겹쳐 바꾸기) 적어 둔다
  await page.addInitScript(() => {
    const w = window as { __posterAtReady?: boolean };
    new MutationObserver(() => {
      if (w.__posterAtReady !== undefined) return;
      if (document.querySelector("[data-cube-hero][data-hero-ready]"))
        w.__posterAtReady =
          document.querySelector("[data-cube-hero] [data-hero-poster]") !==
          null;
    }).observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
    });
  });
  await page.goto("/cube");
  await expect(page.locator("[data-cube-hero][data-hero-ready]")).toBeVisible(
    SCENE,
  );
  // 3D가 다 나타나면 대기 그림을 치운다
  await expect(page.locator("[data-cube-hero][data-hero-shown]")).toBeVisible();
  await expect(page.locator("[data-cube-hero] [data-hero-poster]")).toHaveCount(
    0,
  );
  expect(
    await page.evaluate(
      () => (window as { __posterAtReady?: boolean }).__posterAtReady,
    ),
  ).toBe(true);
});

test("3D: 첫 화면 연출이 숨었다 돌아와 WebGL 문맥을 잃었으면 대기 그림을 보이고 새로 띄운다", async ({
  page,
}) => {
  await skipSplash(page);
  await lowQuality(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/cube");
  const hero = page.locator("[data-cube-hero]");
  await expect(page.locator("[data-cube-hero][data-hero-shown]")).toBeVisible(
    SCENE,
  );
  // 창 최소화를 흉내: 탭을 숨기고, 숨은 사이에 브라우저가 WebGL 문맥을 버린다
  const setHidden = (hidden: boolean) =>
    page.evaluate((h) => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        get: () => h,
      });
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => (h ? "hidden" : "visible"),
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await setHidden(true);
  await page.evaluate(() => {
    const canvas = document.querySelector(
      "[data-cube-hero] canvas",
    ) as HTMLCanvasElement | null;
    const gl = canvas?.getContext("webgl2") ?? canvas?.getContext("webgl");
    const ext = gl?.getExtension("WEBGL_lose_context");
    if (!ext) throw new Error("문맥을 버릴 수 없다");
    ext.loseContext();
  });
  // 큐브가 사라진 채 꼬리표만 넘어가지 않게 연출을 치우고 대기 그림(맞춘 큐브)을 다시 보인다.
  // 받는 중인 이미지는 투명하게 두어 깨진 이미지 표시가 보이지 않는다
  await expect(hero).not.toHaveAttribute("data-hero-ready");
  await expect(hero.locator("[data-hero-poster]").first()).toBeVisible();
  for (const opacity of await hero
    .locator("img[data-hero-poster]:not([data-hero-poster-ready])")
    .evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity)))
    expect(opacity).toBe("0");
  await expect(hero.locator("[data-hero-label]")).toHaveText("");
  // 돌아오면 새 캔버스로 다시 띄우고 섞기부터 이어 간다
  await setHidden(false);
  await expect(page.locator("[data-cube-hero][data-hero-shown]")).toBeVisible(
    SCENE,
  );
  await expect(hero.locator("[data-hero-poster]")).toHaveCount(0);
  await expect(hero.locator("[data-hero-label]")).not.toHaveText("");
});

/** 강 본문에 `word`가 한 번이라도 나온 글을 모은다. 페이지를 열기 전에 부른다 */
async function watchBody(page: Page, word: string): Promise<void> {
  await page.addInitScript((w) => {
    const seen: string[] = [];
    (window as { __bodyTexts?: string[] }).__bodyTexts = seen;
    new MutationObserver(() => {
      const text = document.querySelector("[data-step-body]")?.textContent;
      if (text?.includes(w)) seen.push(text);
    }).observe(document, {
      subtree: true,
      childList: true,
      characterData: true,
    });
  }, word);
}
const bodyTexts = (page: Page) =>
  page.evaluate(() => (window as { __bodyTexts?: string[] }).__bodyTexts);

test("3D: 거울 판이 있는 폭에서는 처음 연 찾기 쪽이 처음부터 거울을 말한다", async ({
  page,
}) => {
  await skipSplash(page);
  await lowQuality(page);
  await watchBody(page, "(뒤쪽은 끌어서 둘러보고)");
  await page.setViewportSize({ width: 390, height: 640 });
  await openStep(page, "444-centers", (s) => s.kind === "find");
  await expect(
    page.locator("[data-cube-still] [data-cube-canvas][data-cube-drawn]"),
  ).toHaveAttribute("data-cube-mirror", "on", SCENE);
  await expect(page.locator("[data-step-body]")).toContainText(
    "(뒤쪽은 거울에서)",
  );
  expect(await bodyTexts(page)).toEqual([]);
});

test("3D: 거울 판이 없는 가장 좁은 휴대폰에서는 글도 거울 대신 끌어 둘러보라고 한다", async ({
  page,
}) => {
  await skipSplash(page);
  await lowQuality(page);
  // 찾기 쪽을 처음 열 때부터, 다른 쪽에 갔다 올 때까지 「거울에서」로 바뀌었다 돌아오지 않는다
  await watchBody(page, "거울에서");
  await page.setViewportSize({ width: 320, height: 640 });
  await openStep(page, "444-centers", (s) => s.kind === "find");
  const canvas = page.locator(
    "[data-cube-still] [data-cube-canvas][data-cube-ready][data-cube-drawn]",
  );
  const body = page.locator("[data-step-body]");
  await expect(canvas).toBeVisible(SCENE);
  await expect(canvas).not.toHaveAttribute("data-cube-mirror", "on");
  await expect(body).toContainText("(뒤쪽은 끌어서 둘러보고)");
  await goStep(page, 1);
  await expect(body).not.toContainText("뒤쪽은");
  await goToStep(page, "find");
  await expect(canvas).toBeVisible(SCENE);
  await expect(body).toContainText("(뒤쪽은 끌어서 둘러보고)");
  expect(await bodyTexts(page)).toEqual([]);
  // 폭이 넓어져 거울 판이 나오면 글도 거울을 말한다
  await page.setViewportSize({ width: 390, height: 640 });
  await expect(canvas).toHaveAttribute("data-cube-mirror", "on", SCENE);
  await expect(body).toContainText("(뒤쪽은 거울에서)");
});

test("3D: 가장 좁은 휴대폰에서 사이트 쓰는 법은 없는 거울 판을 설명하거나 누르게 하지 않는다", async ({
  page,
}) => {
  await skipSplash(page);
  await lowQuality(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/cube/intro");
  await page
    .getByRole("navigation", { name: "안내 차례" })
    .getByText("보는 법")
    .click();
  const view = page.locator("[data-intro-step='view']");
  await expect(view).toContainText("초록 면이 위로 오게");
  await expect(view.locator("[data-intro-mirror]")).toHaveCount(0);
  await expect(view).not.toContainText("거울에서");
  await expect(
    view.locator("[data-cube-canvas][data-cube-ready][data-cube-drawn]"),
  ).toBeVisible(SCENE);
  // 큐브 위 안내 한 줄도 낱말 중간에서 갈리지 않는다(「돌 / 려 보세요」)
  const words = await brokenWords(view.getByRole("status"));
  expect(words.checked).toBe(1);
  expect(words.broken).toEqual([]);
  // 휴대폰을 눕혀 거울 판이 나오면 거울 설명과 뒤 면 찾기가 돌아오고, 세우면 다시 없어진다
  await page.setViewportSize({ width: 640, height: 320 });
  await expect(view.locator("[data-intro-mirror]")).toBeVisible();
  await expect(view).toContainText("거울에서 뒤 면의 스티커를 눌러 보세요.");
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(view.locator("[data-intro-mirror]")).toHaveCount(0);
  await expect(view).toContainText("초록 면이 위로 오게");
});

test("3D: 뒷면 거울 판이 생기고, 판 칸을 눌러 뒤쪽 조각을 찾는다", async ({
  page,
}) => {
  await skipSplash(page);
  // 화면 시험만: 캔버스에서 장면을 찾아 판 칸의 화면 자리를 묻는다(cube-view `__cubeTestHooks`)
  await page.addInitScript(() => {
    (window as { __cubeTestHooks?: boolean }).__cubeTestHooks = true;
  });
  // 조각과 만나기의 「센터 블럭 세기」: 기본 설정(뒷면 보기 = 거울)이라 판 셋이 뜬다
  await openStep(page, "333-start", (s) => s.kind === "find");
  // 첫 장을 GPU가 다 그린 뒤에 누른다(`data-cube-drawn`, cube-mini.spec `sceneDrawn`과 같은 까닭)
  const canvas = page.locator(
    "[data-cube-still] [data-cube-canvas][data-cube-ready][data-cube-drawn]",
  );
  await expect(canvas).toHaveAttribute("data-cube-mirror", "on", SCENE);
  await expect(
    page.locator("[data-cube-still] [data-cube-posters]"),
  ).toHaveCount(0);
  await expect(page.locator("[data-step-body]")).toContainText("거울 판에서");
  // 뒤·왼쪽·아래 판의 가운데 칸 = 안 보이는 세 면의 센터 블럭
  const count = page.locator("[data-find-count]");
  const viewport = page.viewportSize() as { width: number; height: number };
  for (const [i, panel] of ["-z", "-x", "-y"].entries()) {
    // 판 칸의 화면 자리는 스크롤에 따라 바뀐다: 큐브를 화면 가운데로 옮긴 뒤에 잰다. 쪽 글이 길면(CI 리눅스 글꼴은 더
    // 넓다) 아래 판이 첫 화면 밖으로 밀려 누르기가 빗나갔다(2026-12-05)
    await canvas.evaluate((el) =>
      el.scrollIntoView({ block: "center", inline: "center" }),
    );
    const at = await canvas.evaluate(
      (el, p) =>
        (
          el as unknown as {
            __cubeView: {
              mirrorCellClient(
                p: string,
                u: number,
                v: number,
              ): { x: number; y: number } | null;
            };
          }
        ).__cubeView.mirrorCellClient(p, 0, 0),
      panel,
    );
    expect(at).not.toBeNull();
    // 누를 칸이 화면 안에 있다
    expect(at?.y ?? -1).toBeGreaterThan(0);
    expect(at?.y ?? viewport.height).toBeLessThan(viewport.height);
    await page.mouse.click(at?.x ?? 0, at?.y ?? 0);
    await expect(count).toHaveAttribute("data-find-count", `${i + 1}/6`);
  }
});
