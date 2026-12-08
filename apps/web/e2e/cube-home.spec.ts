import { mkdirSync, writeFileSync } from "node:fs";

import { no3d, pickSize } from "./cube";
import { expect, type Page, SAVE_SCREENSHOTS, test } from "./test";

/** 켜고 끄는 공용 스위치(docs/standing-rules.md 3절): 이 이름(체크 상자 시절 글 그대로)의 스위치 하나가 누르면 켜짐·꺼짐이 바뀐다 */
async function expectSwitchFlips(page: Page, name: string | RegExp) {
  const sw = page.getByRole("switch", { name, exact: true });
  const was = await sw.isChecked();
  await sw.click();
  await expect(sw).toBeChecked({ checked: !was });
}

// 큐브 첫 화면 그림 요청을 page.route로 실패시킨다. 서비스 워커(sw.js)가 도중에 페이지를 맡으면(clients.claim)
// 그 뒤의 요청은 page.route가 받지 못할 수 있어(stardraw-admin.spec.ts에서 요청이 멈춘 일) 막는다
test.use({ serviceWorkers: "block" });

/**
 * 큐브 맞추기를 게임 목록에 올린 것(docs/47 12절 C8): 첫 화면 목록에서 /cube로 가고, 처음 오셨나요 안내로
 * 이어진다. 휴대폰은 큐브를 밀어서 돌린다(밀기 계산은 view/swipe.test.ts가 보고, 여기서는 화면에서 수가
 * 들어가는지만 본다).
 *
 * 사람이 보는 스크린샷을 찍지 않을 때(CI)는 3D를 끈다(`no3d`): 판정은 큐브 그림(3D 대신 그림) 칸과 링크로 하고,
 * 3D 첫 화면 연출은 스크린샷에만 쓴다. 밀기 시험은 3D 위를 미는 것이라 켠다.
 */

/** 스크린샷을 찍지 않으면 3D를 끈다(스크린샷은 3D 연출이 돈 뒤에 찍는다) */
async function no3dUnlessShots(page: Page) {
  if (!SAVE_SCREENSHOTS) await no3d(page);
}

async function shot(page: Page, name: string, project: string) {
  if (!SAVE_SCREENSHOTS) return;
  await page.screenshot({
    path: `test-results/screens/cube-${name}-${project}.png`,
    fullPage: true,
  });
}

/** 3D 연출이 떠서 나타나는 전환까지 끝났을 때(스크린샷용. GPU 없는 브라우저는 첫 그림이 느려 상한을 넉넉히) */
async function heroShown(page: Page) {
  const canvas = page.locator("[data-cube-hero][data-hero-ready] canvas");
  await expect(canvas).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(() => canvas.evaluate((el) => getComputedStyle(el).opacity))
    .toBe("1");
}

test(
  "게임 목록의 큐브 맞추기에서 큐브 첫 화면과 안내로 간다",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    // 배치가 세로 휴대폰과 같다
    await no3dUnlessShots(page);
    await page.addInitScript(() =>
      sessionStorage.setItem("mighty-splash-seen", "1"),
    );
    await page.goto("/");
    const link = page.getByRole("link", { name: /큐브 맞추기/ });
    await expect(link).toHaveAttribute("href", "/cube");
    await shot(page, "center-home", info.project.name);

    await link.click();
    await expect(page).toHaveURL(/\/cube$/);
    await expect(
      page.getByRole("heading", { name: "큐브 맞추기" }),
    ).toBeVisible();
    // 메뉴는 맨 위 「다음에 할 것」 하나, 문 둘(배우기·맞추기·겨루기)과 더 보기(docs/47 16-2·16-26)
    const groups = page.locator("[data-cube-group]");
    await expect(groups).toHaveCount(3);
    expect(
      await groups.evaluateAll((els) =>
        els.map((e) => e.getAttribute("data-cube-group")),
      ),
    ).toEqual(["배우기", "맞추기·겨루기", "더 보기"]);
    // 처음 온 사람: 다음에 할 것은 사이트 쓰는 법(배우기 묶음의 같은 칸은 감춘다, 아래 시험). 키보드가 없는 휴대폰은
    // 사이트 쓰는 법이 키부터라 처음 맞추기 1강(2026-12-05 처음 온 사람 점검), 사이트 쓰는 법은 배우기 묶음에
    const phone = info.project.name !== "desktop";
    const nextCard = page.locator("[data-cube-next]");
    await expect(nextCard).toHaveAttribute(
      "data-cube-next",
      phone ? "first-solve" : "intro",
    );
    await expect(nextCard).toHaveAttribute(
      "href",
      phone ? "/cube/learn/333-start" : "/cube/intro",
    );
    const introLink = phone ? page.locator("[data-cube-intro-link]") : nextCard;
    // 배우는 곳은 「큐브의 기초」와 「해법 배우기」 두 칸이고, 해법·단원은 첫 화면에 펼치지 않는다(docs/47 16-26·16-27)
    await expect(page.locator("[data-cube-basics-link]")).toHaveAttribute(
      "href",
      "/cube/basics",
    );
    await expect(page.locator("[data-cube-learn-link]")).toHaveAttribute(
      "href",
      "/cube/methods",
    );
    await expect(
      page.locator("[data-cube-group] a[href^='/cube/learn']"),
    ).toHaveCount(0);
    await expect(page.locator("[data-cube-map-link]")).toHaveAttribute(
      "href",
      "/cube/map",
    );
    // 묶음마다 2열이 빈칸 없이 찬다(칸 너비 합이 줄 수 × 2)
    for (const cols of await groups.evaluateAll((els) =>
      els.map((g) =>
        [...g.querySelectorAll("a")].reduce(
          (n, a) => n + (a.classList.contains("col-span-2") ? 2 : 1),
          0,
        ),
      ),
    ))
      expect(cols % 2).toBe(0);
    await expect(
      page.locator("[data-cube-group='맞추기·겨루기'] a").nth(1),
    ).toHaveAttribute("href", "/cube/online");
    await expect(page.getByRole("link", { name: "설정" })).toHaveAttribute(
      "href",
      "/cube/settings",
    );
    // 위 그림: 시험은 움직임 줄이기라 연출 없이 대기 그림(3D 첫 장면을 찍은 이미지)만(3D를 띄우지도 기다리지도 않는다)
    const poster = page.locator(
      "[data-cube-hero] img[data-hero-poster='image'][data-hero-poster-ready]",
    );
    await expect(poster).toBeVisible();
    expect(
      await poster.evaluate((el) => (el as HTMLImageElement).naturalWidth),
    ).toBeGreaterThan(0);
    // 이미지가 뜨면 받는 동안 대신 보이던 SVG는 치운다
    await expect(
      page.locator("[data-cube-hero] [data-hero-poster='svg']"),
    ).toHaveCount(0);
    await expect(page.locator("[data-cube-hero] canvas")).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
    ).toBe(false);
    if (SAVE_SCREENSHOTS) {
      // 사람이 보는 스크린샷은 연출을 켜고 3D가 돌기 시작한 뒤에(GPU 없는 브라우저는 첫 그림이 느려 상한을 넉넉히)
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await heroShown(page);
      await expect(
        page.locator("[data-cube-hero][data-hero-ready]"),
      ).toBeVisible({ timeout: 30_000 });
      await expect(page.locator("[data-hero-label]")).not.toHaveAttribute(
        "data-hero-label",
        "",
      );
    }
    await shot(page, "cube-home", info.project.name);

    // 안내의 칸 누르기는 3D를 켠 로컬 스크린샷에서도 큐브 그림(3D 대신 그림) 칸을 누른다
    await no3d(page);
    await page.evaluate(() => {
      (window as { __cubeNo3d?: boolean }).__cubeNo3d = true;
    });
    await introLink.click();
    const intro = page.locator("[data-cube-intro]");
    await expect(intro).toHaveAttribute("data-cube-intro", "words");
    // 세 가지 말: 공식을 고르면 통과
    const next = page.locator("[data-intro-next]");
    await expect(next).toHaveText("건너뛰기");
    await page.locator("[data-intro-quiz] [data-choice='1']").click();
    await expect(next).toHaveText("다음");
    await next.click();
    // 면 여섯: R U F L D B 차례로 그 면의 스티커를 누른다(큐브 그림의 면 가운데)
    await expect(intro).toHaveAttribute("data-cube-intro", "faces");
    const ask = page.locator("[data-intro-face]");
    await page.locator('[data-sticker-cell="4"]').click();
    await expect(ask).toContainText("그건 위 면이에요");
    for (const [letter, cell] of [
      ["R", 13],
      ["U", 4],
      ["F", 22],
      ["L", 40],
      ["D", 31],
      ["B", 49],
    ] as const) {
      await expect(ask).toHaveAttribute("data-intro-face", letter);
      await page.locator(`[data-sticker-cell="${cell}"]`).click();
    }
    await expect(ask).toHaveAttribute("data-intro-face", "done");
    await shot(page, "intro-faces", info.project.name);

    // 키 배치: 「외우기 쉬운 표기」를 고르면 설정에 남고 그 규칙을 보인다
    await page
      .getByRole("navigation", { name: "안내 차례" })
      .getByText("키 배치")
      .click();
    await expect(intro).toHaveAttribute("data-cube-intro", "layout");
    await expect(page.locator('[data-layout-rule="twoHand"]')).toBeVisible();
    await page.locator('[data-layout-pick="notation"]').click();
    await expect(page.locator('[data-layout-rule="notation"]')).toBeVisible();
    expect(
      await page.evaluate(() => localStorage.getItem("cube.keymap.v1")),
    ).toContain('"notation"');
    await shot(page, "intro-layout", info.project.name);
    // 보는 법: 휴대폰과 컴퓨터를 나눠 맞는 말만(2026-12-05 처음 온 사람 점검: 「끌면 보는 각만」과 「밀면 층이」가 섞였다)
    await page
      .getByRole("navigation", { name: "안내 차례" })
      .getByText("보는 법")
      .click();
    await expect(intro).toHaveAttribute("data-cube-intro", "view");
    const device = page.locator("[data-intro-view-device]");
    await expect(device).toHaveAttribute(
      "data-intro-view-device",
      phone ? "touch" : "pointer",
    );
    await expect(device).toContainText(
      phone ? "스티커 위를 밀면 그 층이" : "마우스로 끌면 보는 각도만",
    );
    if (info.project.name === "desktop" && SAVE_SCREENSHOTS) {
      // 아이콘과 공유 그림(사람이 보는 용도). 그림 주소는 화면이 아니라(준비 표시가 없다) 파일로 받아 둔다
      for (const [url, file] of [
        ["/cube/icon/192.png", "cube-icon.png"],
        ["/cube/apple-icon/180.png", "cube-apple-icon.png"],
        ["/cube/opengraph-image/share.png", "cube-share.png"],
      ] as const) {
        const res = await page.request.get(url);
        expect(res.ok(), url).toBe(true);
        mkdirSync("test-results/screens", { recursive: true });
        writeFileSync(`test-results/screens/${file}`, await res.body());
      }
    }
  },
);

/** 배우기 묶음 칸의 [이름, 주소, 한 줄을 채우는지] */
async function learnCells(page: Page) {
  return page
    .locator("[data-cube-group='배우기'] a")
    .evaluateAll((els) =>
      els.map((a) => [
        a.querySelector("span:last-child")?.textContent,
        a.getAttribute("href"),
        a.classList.contains("col-span-2"),
      ]),
    );
}

test(
  "기록이 없으면 사이트 쓰는 법은 다음에 할 것에만 있고, 배우기 묶음은 큐브의 기초·해법 배우기 한 줄",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    // 배치가 세로 휴대폰과 같다
    await no3dUnlessShots(page);
    await page.goto("/cube");
    const next = page.locator("[data-cube-next]");
    // 다음 걸음이 정해진 뒤의 자리(읽기 전 자리는 사라졌다)
    if (info.project.name === "desktop") {
      await expect(next).toHaveAttribute("data-cube-next", "intro");
      await expect(next).toHaveText(/사이트 쓰는 법$/);
      await expect(page.locator("[data-cube-group-pending]")).toHaveCount(0);
      expect(await learnCells(page)).toEqual([
        ["큐브의 기초", "/cube/basics", false],
        ["해법 배우기", "/cube/methods", false],
      ]);
      await expect(page.locator("[data-cube-intro-link]")).toHaveCount(0);
    } else {
      // 키보드가 없는 휴대폰: 처음 맞추기 1강을 권하고 사이트 쓰는 법은 배우기 묶음에(2026-12-05 처음 온 사람 점검)
      await expect(next).toHaveAttribute("data-cube-next", "first-solve");
      await expect(next).toHaveText(/처음 맞추기$/);
      await expect(page.locator("[data-cube-group-pending]")).toHaveCount(0);
      expect(await learnCells(page)).toEqual([
        ["사이트 쓰는 법", "/cube/intro", false],
        ["큐브의 기초", "/cube/basics", false],
        ["해법 배우기", "/cube/methods", true],
      ]);
    }
    if (SAVE_SCREENSHOTS) {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await heroShown(page);
    }
    await shot(page, "home-no-records", info.project.name);
  },
);

test("기록이 있으면 다음에 할 것은 다른 걸음이고, 배우기 묶음에 사이트 쓰는 법이 돌아온다", {
  tag: "@no-phone-landscape",
}, async ({ page }) => {
  // 배치가 세로 휴대폰과 같다
  await no3d(page);
  // 처음 맞추기 첫 단원을 끝낸 기기
  await page.addInitScript(() =>
    localStorage.setItem(
      "cube.learn.v1",
      JSON.stringify({ lessons: { "333-start": { passed: [], done: true } } }),
    ),
  );
  await page.goto("/cube");
  const next = page.locator("[data-cube-next]");
  await expect(next).toHaveAttribute("data-cube-next", "first-solve");
  await expect(page.locator("[data-cube-group-pending]")).toHaveCount(0);
  // 칸이 셋이면 마지막 칸(해법 배우기)이 한 줄을 채운다
  expect(await learnCells(page)).toEqual([
    ["사이트 쓰는 법", "/cube/intro", false],
    ["큐브의 기초", "/cube/basics", false],
    ["해법 배우기", "/cube/methods", true],
  ]);
  await expect(page.locator("[data-cube-intro-link]")).toHaveAttribute(
    "href",
    "/cube/intro",
  );
});

test(
  "다음 걸음을 읽기 전 배우기 묶음은 칸 없이 같은 높이의 자리만 둔다(칸이 떴다 사라지지 않는다)",
  {
    tag: "@no-phone-landscape",
  },
  async (
    { browser, page, baseURL, viewport, isMobile, hasTouch, deviceScaleFactor },
    info,
  ) => {
    // 배치가 세로 휴대폰과 같다
    const box = (p: Page, sel: string) =>
      p.locator(sel).evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { top: Math.round(r.top), height: Math.round(r.height) };
      });
    // 스크립트를 끈 페이지 = 정적 HTML 그대로(다음 걸음을 읽기 전 첫 그리기)
    const ctx = await browser.newContext({
      ...(baseURL ? { baseURL } : {}),
      ...(deviceScaleFactor ? { deviceScaleFactor } : {}),
      viewport,
      isMobile,
      hasTouch,
      reducedMotion: "reduce",
      javaScriptEnabled: false,
    });
    // 키보드가 없는 휴대폰은 처음 온 사람의 배우기 묶음이 두 줄(사이트 쓰는 법이 묶음에 남는다)이라 자리도 두 줄
    const phone = info.project.name !== "desktop";
    const before = await ctx.newPage();
    await before.goto("/cube");
    await expect(before.locator("[data-cube-group='배우기'] a")).toHaveCount(0);
    const pending = await box(
      before,
      `[data-cube-group-pending="${phone ? 2 : 1}"]`,
    );
    const groupBefore = await box(before, "[data-cube-group='맞추기·겨루기']");
    await ctx.close();

    await no3d(page);
    await page.goto("/cube");
    await expect(page.locator("[data-cube-next]")).toHaveAttribute(
      "data-cube-next",
      phone ? "first-solve" : "intro",
    );
    const cell = await box(page, "[data-cube-learn-link]");
    // 자리와 칸이 같은 높이·같은 줄이라 아래 묶음이 밀리지 않는다
    expect(cell).toEqual(pending);
    expect(await box(page, "[data-cube-group='맞추기·겨루기']")).toEqual(
      groupBefore,
    );
  },
);

test(
  "다음에 할 것: 이 기기의 진도와 기록으로 권하는 칸이 바뀐다",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    // 배치가 세로 휴대폰과 같다
    await no3d(page);
    const next = page.locator("[data-cube-next]");
    // 키 익히기를 조금 했으면 처음 맞추기 첫 단원
    await page.addInitScript(() => {
      if (sessionStorage.getItem("next-step-case") === "solo") return;
      localStorage.setItem(
        "cube.keylearn.v1",
        JSON.stringify({ done: ["home"] }),
      );
    });
    await page.goto("/cube");
    await expect(next).toHaveAttribute("data-cube-next", "first-solve");
    await expect(next).toHaveText(/처음 맞추기$/);
    await expect(next).toHaveAttribute("href", "/cube/learn/333-start");
    await shot(page, "home-next-first-solve", info.project.name);

    // 혼자 맞추기 완성 기록이 있으면(맞출 줄 아는 사람) 기록 재기
    await page.evaluate(() => {
      sessionStorage.setItem("next-step-case", "solo");
      localStorage.clear();
      const at = Date.UTC(2026, 10, 10);
      localStorage.setItem(
        "cube.records.v1",
        JSON.stringify({
          "solo-3": [
            {
              at,
              n: 3,
              mode: "solo",
              ms: 61_230,
              penalty: 0,
              moves: 92,
              scramble: "R U R' U' F2 D L2",
            },
          ],
        }),
      );
    });
    await page.reload();
    await expect(next).toHaveAttribute("data-cube-next", "solo");
    await expect(next).toHaveAttribute("href", "/cube/solo");
    await shot(page, "home-next-solo", info.project.name);
  },
);

test(
  "기능 지도: 큐브의 모든 화면을 묶음마다 설명과 주소로",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    // 배치가 세로 휴대폰과 같다
    await page.goto("/cube/map");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "큐브 기능 지도",
    );
    expect(
      await page
        .locator("[data-map-section]")
        .evaluateAll((els) =>
          els.map((e) => e.getAttribute("data-map-section")),
        ),
    ).toEqual(["배우기", "맞추기·겨루기", "더 보기"]);
    await expect(page.locator('[data-map-item="/cube/daily"]')).toContainText(
      "오늘의 섞기",
    );
    await expect(page.locator('[data-map-item="/cube/basics"]')).toContainText(
      "큐브의 기초",
    );
    await expect(page.locator('[data-map-item="/cube/methods"]')).toContainText(
      "해법 배우기",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
    ).toBe(false);
    await shot(page, "map", info.project.name);
  },
);

test(
  "첫 화면 큐브: 대기 이미지를 못 받으면 깨진 이미지 대신 같은 각도의 SVG를 보인다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 데스크톱에서만
    await no3d(page);
    // 창을 최소화했다 돌아와 다시 불러올 때 연결이 끊겨 있던 것처럼 이미지 받기를 실패시킨다
    // (화면 코드가 붙기 전에 실패해 onError를 놓치는 길도 함께 탄다)
    await page.route("**/cube/hero/*.webp", (route) => route.abort("failed"));
    await page.goto("/cube");
    await expect(
      page.locator("[data-cube-hero] [data-hero-poster='svg'] svg"),
    ).toBeVisible();
    await expect(
      page.locator("[data-cube-hero] img[data-hero-poster]"),
    ).toHaveCount(0);
    await shot(page, "hero-poster-failed", info.project.name);
  },
);

test(
  "첫 화면 큐브: 크기는 첫 화면의 지금 크기를 따르고, 설정은 그 크기의 해법만 고른다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 데스크톱에서만
    await no3dUnlessShots(page);
    await page.goto("/cube/settings");
    const hero = page.locator("[data-settings-hero]");
    // 설정에는 첫 화면 큐브 크기 칸이 없다(2026-11-26 없앰). 해법은 지금 크기(처음 3×3)의 것
    await expect(page.locator("[data-hero-size]")).toHaveCount(0);
    await hero.locator("[data-hero-method='3-cfop']").click();
    await expect(hero.locator("[data-hero-method='3-cfop']")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    // 첫 화면에서 4×4로 바꾸면 연출도 4×4
    await page.goto("/cube");
    await pickSize(page, "[data-cube-home-size]", 4);
    await expect(page.locator("[data-cube-hero]")).toHaveAttribute(
      "data-hero-n",
      "4",
    );
    // 설정: 3×3 해법은 없어지고 「번갈아」로
    await page.goto("/cube/settings");
    await expect(hero.locator("[data-hero-method='3-cfop']")).toHaveCount(0);
    await expect(
      hero.locator("[data-hero-method='alternate']"),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(hero.locator("[data-hero-method='4-cfop']")).toBeVisible();
    // 4×4에는 야우도 있다(4×4만)
    await expect(hero.locator("[data-hero-method='4-yau']")).toHaveText(
      "야우 해법",
    );
    // 6×6·7×7도(Cubie 홈 시연과 같은 해법 표)
    await page.goto("/cube");
    await pickSize(page, "[data-cube-home-size]", 7);
    await page.goto("/cube/settings");
    await expect(hero.locator("[data-hero-method='7-beginner']")).toBeVisible();
    await expect(hero.locator("[data-hero-method='7-cfop']")).toBeVisible();
    await expect(hero.locator("[data-hero-method='4-yau']")).toHaveCount(0);
    // 3×3으로 돌아오면 고른 프리드리히가 다시 쓰인다
    await page.goto("/cube");
    await pickSize(page, "[data-cube-home-size]", 3);
    await page.goto("/cube/settings");
    await expect(hero.locator("[data-hero-method='3-cfop']")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.goto("/cube");
    await pickSize(page, "[data-cube-home-size]", 4);
    await page.goto("/cube/settings");
    // 조각 강조: 기본은 「잠깐」, 고르면 남는다
    await expect(hero.locator("[data-hero-highlight='brief']")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await hero.locator("[data-hero-highlight='keep']").click();
    await expect(hero.locator("[data-hero-highlight='keep']")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.reload();
    await expect(
      page.locator("[data-settings-hero] [data-hero-highlight='keep']"),
    ).toHaveAttribute("aria-pressed", "true");
    await shot(page, "settings-hero", info.project.name);

    if (SAVE_SCREENSHOTS) {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.goto("/cube");
      await heroShown(page);
      await expect(
        page.locator("[data-cube-hero][data-hero-ready]"),
      ).toBeVisible({ timeout: 30_000 });
      // 축소법 단계까지 보이게(풀이 계산을 기다린다)
      await expect(page.locator("[data-hero-label]")).toHaveAttribute(
        "data-hero-label",
        / · /,
        { timeout: 60_000 },
      );
      await shot(page, "cube-home-4x4", info.project.name);
    }
  },
);

// 사람이 보는 스크린샷만(연출을 실제 시간으로 돌린다): 크기마다 해법 하나를 골라 연출 중 한 장씩.
// 초보자는 흰 십자를 위에서, 프리드리히는 십자가 가장 싼 색으로 맞춘다(docs/47 0절 2026-11-10)
test(
  "첫 화면 큐브: 크기마다 연출 중 모습(스크린샷)",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 데스크톱 스크린샷에서만
    test.skip(!SAVE_SCREENSHOTS, "스크린샷을 찍을 때만");
    test.setTimeout(600_000);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const cases = [
      { size: 3, method: "3-beginner", label: /처음 맞추기 해법 · 흰 십자/ },
      {
        size: 4,
        method: "4-cfop",
        label: /축소법\(CFOP\) 해법 · \S+ 십자/,
      },
      { size: 4, method: "4-yau", label: /야우 해법 · \S+ 십자 셋/ },
      {
        size: 5,
        method: "5-beginner",
        label: /축소법\(처음 맞추기\) 해법 · 흰 십자/,
      },
      {
        size: 7,
        method: "7-beginner",
        label: /축소법\(처음 맞추기\) 해법 · 나머지 센터/,
      },
    ];
    for (const c of cases) {
      await page.goto("/cube");
      await pickSize(page, "[data-cube-home-size]", c.size);
      await page.goto("/cube/settings");
      const hero = page.locator("[data-settings-hero]");
      await hero.locator(`[data-hero-method='${c.method}']`).click();
      await page.goto("/cube");
      await heroShown(page);
      await expect(page.locator("[data-hero-label]")).toHaveAttribute(
        "data-hero-label",
        c.label,
        { timeout: 240_000 },
      );
      // 그 단계가 조금 진행된 모습
      await page.waitForTimeout(2500);
      await page.locator("[data-cube-hero]").screenshot({
        path: `test-results/screens/cube-hero-${c.method}-${info.project.name}.png`,
      });
    }
  },
);

test(
  "휴대폰: 스티커 위를 밀면 그 층이 돈다",
  { tag: "@only-phone-portrait" },
  async ({ page }, info) => {
    // 휴대폰 세로에서만
    // 큐브 전체 돌리기는 장면이 끝낸 회전 수(`__cubeView.done`)로 본다(화면 시험만 여는 고리)
    await page.addInitScript(() => {
      (window as { __cubeTestHooks?: boolean }).__cubeTestHooks = true;
    });
    await page.goto("/cube/solo");
    const main = page.locator("main[data-cube-phase]");
    await expect(main).toHaveAttribute("data-cube-phase", "free");
    await expect(
      page.locator("[data-cube-stage][data-input-ready]"),
    ).toBeVisible();
    // 밀기는 3D 그림이 있어야 한다. CI의 GPU 없는 브라우저는 첫 그림에 5초 넘게 걸려 기본 상한을 넘었다
    // (멈춘 시험을 잡는 안전장치로 30초)
    const canvas = page.locator("[data-cube-canvas][data-cube-ready]");
    await expect(canvas).toBeVisible({ timeout: 30_000 });
    const moves = page.locator("[data-cube-moves]");
    await expect(moves).toHaveText("0");

    // 손가락 밀기 한 번: 앞면 가운데쯤에서 위로
    await canvas.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const x = r.left + r.width * 0.4;
      const y = r.top + r.height * 0.62;
      const fire = (type: string, dy: number) =>
        el.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 7,
            pointerType: "touch",
            isPrimary: true,
            button: type === "pointermove" ? -1 : 0,
            clientX: x,
            clientY: y + dy,
            bubbles: true,
          }),
        );
      fire("pointerdown", 0);
      fire("pointermove", -30);
      fire("pointermove", -60);
      fire("pointerup", -60);
    });
    await expect(moves).toHaveText("1");

    // 빈 곳(모서리)을 밀면 큐브 전체를 돌린다: 장면은 한 번 더 돌지만 수로 세지 않는다
    const turned = () =>
      canvas.evaluate(
        (el) =>
          (el as unknown as { __cubeView: { done: number } }).__cubeView.done,
      );
    await expect.poll(turned, { intervals: [50] }).toBe(1);
    await canvas.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const x = r.left + r.width * 0.03;
      const y = r.top + r.height * 0.03;
      const fire = (type: string, dx: number) =>
        el.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 8,
            pointerType: "touch",
            isPrimary: true,
            button: type === "pointermove" ? -1 : 0,
            clientX: x + dx,
            clientY: y,
            bubbles: true,
          }),
        );
      fire("pointerdown", 0);
      fire("pointermove", 60);
      fire("pointerup", 60);
    });
    await expect.poll(turned, { intervals: [50] }).toBe(2);
    await expect(moves).toHaveText("1");
    await shot(page, "solo-swiped", info.project.name);
  },
);

test("설정: 켜고 끄는 설정과 「마우스로 끌어 돌리기」가 스위치(이름은 체크 상자 시절 글 그대로)", async ({
  page,
}, info) => {
  await no3d(page);
  await page.goto("/cube/settings");
  for (const name of [
    "스티커 없는 모양",
    "큐브 소리",
    "혼자 맞추기 15초 살펴보기",
    "혼자 맞추기 상황 알림(내 목록)",
    "키 그림에 면 색",
    "키 그림의 손가락 자리를 모든 화면에서도 보이기(키 익히기·단축키 표는 늘 보임)",
    "휴대폰에서 단추 대신 키보드 그림을 눌러 치기",
  ])
    await expectSwitchFlips(page, name);
  await shot(page, "toggle-switch-settings", info.project.name);
  await page
    .locator("[data-settings-keymap] button", { hasText: "사용자" })
    .click();
  await expect(page.locator("[data-keymap-editor]")).toBeVisible();
  await expectSwitchFlips(page, "마우스로 끌어 큐브 전체 돌리기(x·y·z)");
  if (SAVE_SCREENSHOTS)
    await page.locator("[data-keymap-editor]").screenshot({
      path: `test-results/screens/cube-toggle-switch-keymap-${info.project.name}.png`,
    });
});
