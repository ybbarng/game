import { mkdirSync, writeFileSync } from "node:fs";

import {
  cubeDrawn,
  cubeDrawnPaused,
  installClock,
  lowQuality,
  no3d,
  pauseClock,
  shot,
  useNotationKeys,
} from "./cube";
import {
  expect,
  fastForwardUntil,
  type Locator,
  type Page,
  SCENE_LIMIT,
  test,
} from "./test";
import {
  clippedLines,
  everyPixel,
  nameBreaks,
  renderedLines,
} from "./word-wrap";

/**
 * 큐브 미니 모드(/cube/mini, 맥 앱 Cubie의 화면, docs/47 15절). 3D 그림은 보지 않으므로 끈다(`no3d`).
 * 앱은 `window.dispatchEvent(new CustomEvent("cubie", …))`로 포커스·섞기·거울·크기·기록을 알린다. 시험은 같은 이벤트로
 * 앱을 흉내 낸다. 브라우저에서 연 화면은 구석 메뉴(⋯)로 같은 것을 고른다.
 */

const SCRAMBLE_TIMEOUT = 60_000;

test.beforeEach(async ({ page }, info) => {
  // 태그 @3d인 시험만 3D 장면을 띄운다(거울 페이드·누르는 자리는 장면에서만 보인다)
  if (!info.tags.includes("@3d")) await no3d(page);
  await useNotationKeys(page);
});

/** GPU 없는 CI는 첫 장면에 5초 넘게 걸린다(멈춘 시험을 잡는 상한) */
const SCENE = { timeout: SCENE_LIMIT };

/**
 * 장면을 만들고(`data-cube-ready`) 보이는 첫 장이 화면에 나올 때까지(`data-cube-drawn`) 기다린다. 가짜 시계를 건
 * 시험은 시계를 멈추기 전에 부르고, 멈춘 뒤 새로 띄운 장면은 `cubeDrawnPaused`로 기다린다(그리기 확인은 타이머·
 * 프레임으로 해서 멈춘 가짜 시계에서는 붙지 않는다). GPU 없는 CI는 첫 장에 몇 초 걸리고, 다 그리기 전에 판을 진행하면
 * 뒤의 짧은 기다림 도중 화면이 몇 초 멈춘다(2026-11-29 CI, 거울 숨기기 확인이 5초를 넘김, docs/38 22절)
 */
async function sceneDrawn(canvas: Locator) {
  await expect(canvas).toHaveAttribute("data-cube-ready", "", SCENE);
  await cubeDrawn(canvas);
}

/** 앱 다리 흉내: 웹이 앱에 보내는 것을 `__toApp`에 모은다 */
async function fakeApp(page: Page) {
  await page.addInitScript(() => {
    const sent: unknown[] = [];
    (window as unknown as { __toApp: unknown[] }).__toApp = sent;
    (
      window as unknown as {
        webkit: { messageHandlers: Record<string, unknown> };
      }
    ).webkit = {
      messageHandlers: { cubie: { postMessage: (m: unknown) => sent.push(m) } },
    };
  });
}

/** 앱이 보내는 것 흉내 */
async function fromApp(page: Page, detail: Record<string, unknown>) {
  await page.evaluate(
    (d) => window.dispatchEvent(new CustomEvent("cubie", { detail: d })),
    detail,
  );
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

test(
  "섞고 맞추면 기록에 남고, 포커스가 없던 시간은 재지 않는다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 키보드 조작은 데스크톱만
    await page.setViewportSize({ width: 320, height: 380 });
    await installClock(page);
    await page.goto("/cube/mini");
    const main = page.locator("main[data-mini]");
    await expect(main).toHaveAttribute("data-input-ready", "", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    await pauseClock(page);
    await fromApp(page, { type: "focus", focused: true });
    // 화면에는 큐브만: 시간·글이 없다
    await expect(main).not.toContainText(/초|수/);
    await shot(page, "mini-solved", info.project.name);

    // 섞기 키(배치의 「다시 섞기」, Enter)
    await page.keyboard.press("Enter");
    await expect(main).toHaveAttribute("data-mini-phase", "ready", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    const text = (await main.getAttribute("data-mini-scramble")) ?? "";
    const keys = inverseKeys(text);
    await page.clock.fastForward(5000); // 첫 수 전에 살펴본 시간은 재지 않는다
    await page.keyboard.press(keys[0] as string);
    await expect(main).toHaveAttribute("data-mini-phase", "solving");
    await page.clock.fastForward(2000);
    // 다른 앱으로 갔다가(포커스 잃음) 돌아온다
    await fromApp(page, { type: "focus", focused: false });
    await page.clock.fastForward(60_000);
    await fromApp(page, { type: "focus", focused: true });
    await page.clock.fastForward(1000);
    // Esc(배치의 「맞춘 상태로」)는 미니 모드에서 쓰지 않는다: 진행이 남는다
    await page.keyboard.press("Escape");
    await expect(main).toHaveAttribute("data-mini-phase", "solving");
    await shot(page, "mini-scrambled", info.project.name);
    for (const k of keys.slice(1)) await page.keyboard.press(k);
    await expect(main).toHaveAttribute("data-mini-phase", "done");
    await expect(main).toHaveAttribute("data-mini-solved", "");

    // 다 맞추면 짧은 축하: 이번 시간 숫자만 잠깐(첫 판이라 최고 기록 표시는 없다), 시간이 지나면 사라진다
    const cheer = page.locator("[data-mini-cheer]");
    await expect(cheer).toHaveAttribute("data-mini-cheer", "");
    await expect(cheer.locator("[data-mini-cheer-time]")).toHaveText("3.00");
    // 시험은 「동작 줄이기」라 큐브가 튀지 않는다(빛과 숫자만)
    await expect(page.locator("main[data-mini] .mini-cheer-pop")).toHaveCount(
      0,
    );
    await page.clock.fastForward(2500);
    await expect(cheer).toHaveCount(0);

    // 기록(앱 메뉴 「기록」): 시간은 포커스가 있던 3초만
    await fromApp(page, { type: "records", open: true });
    const panel = page.locator("[data-mini-records='3']");
    await expect(panel).toBeVisible();
    await expect(panel.locator("[data-mini-record]")).toHaveCount(1);
    await expect(panel.locator("[data-mini-record]").first()).toContainText(
      "3.00",
    );
    await expect(panel.locator("[data-mini-record]").first()).toContainText(
      `${keys.length}수`,
    );
    await expect(panel.locator("[data-mini-best]")).toHaveText("3.00");
    await shot(page, "mini-records", info.project.name);
    // 다른 크기 기록은 따로
    await panel.locator("[data-mini-records-size='2']").click();
    await expect(page.locator("[data-mini-records='2']")).toContainText(
      "아직 기록이 없어요",
    );
    await fromApp(page, { type: "records", open: false });
    await expect(page.locator("[data-mini-records]")).toHaveCount(0);
  },
);

/** 사람이 보는 스크린샷용: 모든 CSS 연출을 `ms` 순간에 세운다 */
async function freezeAnimations(page: Page, ms: number) {
  if (!process.env.E2E_SCREENSHOTS) return;
  await page.evaluate((t) => {
    for (const a of document.getAnimations()) {
      a.currentTime = t;
      a.pause();
    }
  }, ms);
}

test(
  "다 맞추면 큐브가 통 튀고 빛 고리가 퍼졌다 사라진다(작은 창에서도)",
  { tag: ["@3d", "@only-desktop"] },
  async ({ page }, info) => {
    // 키보드 조작은 데스크톱만
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.setViewportSize({ width: 96, height: 96 });
    await installClock(page);
    await fakeApp(page);
    await page.goto("/cube/mini");
    const main = page.locator("main[data-mini]");
    // 시계를 멈추기 전에 보이는 첫 장까지(멈춘 뒤에는 첫 장 확인이 돌지 않는다)
    await sceneDrawn(page.locator("[data-cube-canvas]"));
    await expect(main).toHaveAttribute("data-input-ready", "", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    await pauseClock(page);
    await fromApp(page, { type: "focus", focused: true });
    await page.keyboard.press("Enter");
    await expect(main).toHaveAttribute("data-mini-phase", "ready", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    const keys = inverseKeys(
      (await main.getAttribute("data-mini-scramble")) ?? "",
    );
    for (const k of keys) await page.keyboard.press(k);
    await expect(main).toHaveAttribute("data-mini-phase", "done");
    const cheer = page.locator("[data-mini-cheer]");
    await expect(cheer).toBeVisible();
    await expect(page.locator("main[data-mini] .mini-cheer-pop")).toHaveCount(
      1,
    );
    // 빛 고리는 큐브 둘레(큐브 사각형을 받아 그 가운데에 둔다)
    const glow = await cheer
      .locator(".mini-cheer-glow")
      .evaluate((el) => (el as HTMLElement).style.width);
    expect(glow).toMatch(/px$/);
    // 숫자가 창 안에 다 들어온다
    const box = await cheer.locator("[data-mini-cheer-time]").boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(96);
      expect(box.y + box.height).toBeLessThanOrEqual(96);
    }
    await freezeAnimations(page, 800);
    await shot(page, "mini-cheer-small", info.project.name);
    await page.clock.fastForward(2500);
    await expect(cheer).toHaveCount(0);
    await expect(page.locator("main[data-mini] .mini-cheer-pop")).toHaveCount(
      0,
    );
  },
);

test(
  "거울 끄기·크기 고르기를 기억하고, 작은 창에서는 거울을 접는다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 창 크기는 데스크톱에서
    await page.setViewportSize({ width: 320, height: 380 });
    await page.goto("/cube/mini");
    const main = page.locator("main[data-mini]");
    await expect(main).toHaveAttribute("data-input-ready", "");
    await expect(main).toHaveAttribute("data-mini-mirror", "on");

    // 앱 메뉴 흉내
    await fromApp(page, { type: "mirror" });
    await expect(main).toHaveAttribute("data-mini-mirror", "off");
    await fromApp(page, { type: "size", n: 4 });
    await expect(main).toHaveAttribute("data-mini-n", "4");
    // 브라우저 구석 메뉴
    await page.locator("[data-mini-menu]").click();
    await page.locator("[data-mini-item='mirror']").click();
    await expect(main).toHaveAttribute("data-mini-mirror", "on");
    await page.locator("[data-mini-size='2']").click();
    await expect(main).toHaveAttribute("data-mini-n", "2");

    await page.reload();
    await expect(main).toHaveAttribute("data-mini-n", "2");
    await expect(main).toHaveAttribute("data-mini-mirror", "on");

    // 가장 작은 창(48px): 2×2·3×3은 거울이 남는다. 7×7은 거울 칸이 너무 작아 접고 큐브만(문턱 10 × n px)
    await page.setViewportSize({ width: 48, height: 48 });
    await expect(main).toHaveAttribute("data-mini-mirror", "on");
    await shot(page, "mini-tiny", info.project.name);
    await fromApp(page, { type: "size", n: 7 });
    await expect(main).toHaveAttribute("data-mini-mirror", "folded");
    await page.setViewportSize({ width: 70, height: 80 });
    await expect(main).toHaveAttribute("data-mini-mirror", "on");
  },
);

test("그림 큐브(docs/47 16-64): 3×3에서 종류 칩으로 고르고 기억하며, 그림 섞기를 거꾸로 맞추면 「3-picture」 기록에만 남는다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 380 });
  await installClock(page);
  await page.goto("/cube/mini");
  const main = page.locator("main[data-mini]");
  await expect(main).toHaveAttribute("data-input-ready", "", {
    timeout: SCRAMBLE_TIMEOUT,
  });
  await pauseClock(page);
  await fromApp(page, { type: "focus", focused: true });
  await expect(main).toHaveAttribute("data-mini-kind", "normal");
  // 구석 메뉴: 크기 단추 아래 칩 둘(여럿 중 하나 고르기)
  await page.locator("[data-mini-menu]").click();
  const picture = page.locator("[data-mini-kind-option='picture']");
  await expect(page.locator("[data-mini-kinds] button")).toHaveText([
    "일반",
    "그림",
  ]);
  await picture.click();
  await expect(main).toHaveAttribute("data-mini-kind", "picture");
  await expect(picture).toHaveAttribute("aria-pressed", "true");

  // 그림 섞기(씨앗 42)를 거꾸로 두면 센터까지 맞아 끝난다
  await fromApp(page, { type: "scramble", seed: 42 });
  await expect(main).toHaveAttribute("data-mini-phase", "ready", {
    timeout: SCRAMBLE_TIMEOUT,
  });
  const text = (await main.getAttribute("data-mini-scramble")) ?? "";
  // 그림 섞기는 센터 공식이 붙어 일반 3×3 섞기(21수 이하)보다 길다
  expect(text.split(" ").length).toBeGreaterThan(25);
  for (const k of inverseKeys(text)) await page.keyboard.press(k);
  await expect(main).toHaveAttribute("data-mini-phase", "done");
  const book = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("cube.mini.v1") ?? "{}"),
  );
  expect(book.kind).toBe("picture");
  expect(book.records["3-picture"]).toHaveLength(1);
  expect(book.records["3-picture"][0].kind).toBe("picture");
  expect(book.records["3"]).toBeUndefined();
  expect(book.best5).toEqual({});

  // 기록 칸: 3×3이면 종류 칩, 처음은 큐브가 기억한 그림. 그림은 「3-picture」 한 판, 최고 5판 평균 줄이 없다
  await fromApp(page, { type: "records", open: true });
  const panel = page.locator("[data-mini-records='3']");
  await expect(panel).toHaveAttribute("data-mini-records-kind", "picture");
  await expect(panel.locator("[data-mini-records-kinds] button")).toHaveText([
    "일반",
    "그림",
  ]);
  await expect(panel.locator("[data-mini-record]")).toHaveCount(1);
  await expect(panel.locator("[data-mini-best5]")).toHaveCount(0);
  await panel.locator("[data-mini-records-kind-option='normal']").click();
  await expect(panel).toHaveAttribute("data-mini-records-kind", "normal");
  await expect(panel.locator("[data-mini-record]")).toHaveCount(0);
  await expect(panel.locator("[data-mini-best5]")).toHaveCount(1);
  await fromApp(page, { type: "records", open: false });

  // 다른 크기는 일반으로 열고 칩이 없다. 3×3으로 돌아오면 다시 그림(기억한 값은 그대로)
  await page.locator("[data-mini-size='4']").click();
  await expect(main).toHaveAttribute("data-mini-kind", "normal");
  await expect(page.locator("[data-mini-kinds]")).toHaveCount(0);
  await page.reload();
  await expect(main).toHaveAttribute("data-input-ready", "", {
    timeout: SCRAMBLE_TIMEOUT,
  });
  await expect(main).toHaveAttribute("data-mini-n", "4");
  await fromApp(page, { type: "size", n: 3 });
  await expect(main).toHaveAttribute("data-mini-kind", "picture");
});

/**
 * 거울은 직접 맞출 때만(docs/47 15-14): 맞춘 큐브에는 없고, 섞으면 나타나고, 포커스를 잃거나 다 맞추면 숨는다.
 * 숨으면 앱에 알리는 누르는 자리(`hit`)도 큐브 하나로 줄어 그 밖의 누르기가 아래 앱으로 간다. 시계는 진짜 시간
 * (페이드는 그림 프레임이 돌아야 끝난다)이고 기다림은 모두 조건으로 한다. 떠 있을 때 움직임은 1분 뒤라 끼지 않는다
 */
test(
  "거울은 직접 맞출 때만 보이고, 숨으면 누르는 자리도 줄어든다",
  {
    tag: ["@3d", "@only-desktop"],
  },
  async ({ page }, info) => {
    // 키보드 조작은 데스크톱만
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.setViewportSize({ width: 320, height: 380 });
    await fakeApp(page);
    await lowQuality(page);
    // 거울은 크기를 가리지 않는다. 2×2는 조각이 적고 섞기가 짧아 GPU 없는 CI에서 빨리 맞춘다
    await page.addInitScript(() =>
      localStorage.setItem(
        "cube.mini.v1",
        JSON.stringify({ version: 1, n: 2, mirror: true, records: {} }),
      ),
    );
    await page.goto("/cube/mini");
    const main = page.locator("main[data-mini]");
    const canvas = page.locator("[data-cube-canvas]");
    await sceneDrawn(canvas);
    await expect(main).toHaveAttribute("data-input-ready", "", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    // 앱 안에서는 마우스 둘러보기를 끈다(큐브 끌기는 앱이 창 옮기기로 받는다). 끌기를 받는 장면은 touch-action을 none으로 둔다
    expect(
      await canvas.evaluate((c) => (c as HTMLCanvasElement).style.touchAction),
    ).toBe("");
    /** 마지막으로 알린 누르는 자리 수(큐브 하나 + 보이는 거울 판 셋) */
    const hitCount = () =>
      page.evaluate(() => {
        const sent = (
          window as unknown as {
            __toApp: { type: string; rects?: unknown[] }[];
          }
        ).__toApp;
        return sent.filter((m) => m.type === "hit").at(-1)?.rects?.length ?? 0;
      });
    const hidden = async () => {
      await expect(main).not.toHaveAttribute("data-mini-mirror-shown");
      await expect(canvas).not.toHaveAttribute("data-cube-mirror", "on");
      await expect.poll(hitCount).toBe(1);
    };
    const shown = async () => {
      await expect(main).toHaveAttribute("data-mini-mirror-shown", "");
      await expect(canvas).toHaveAttribute("data-cube-mirror", "on");
      await expect.poll(hitCount).toBe(4);
    };

    // 맞춘 큐브: 포커스가 있어도 없다(메뉴 설정은 켜짐 그대로)
    await fromApp(page, { type: "focus", focused: true });
    await expect(main).toHaveAttribute("data-mini-mirror", "on");
    await hidden();
    await shot(page, "mini-mirror-solved", info.project.name);

    // 섞으면 나타난다
    await page.keyboard.press("Enter");
    await expect(main).toHaveAttribute("data-mini-phase", "ready", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    // 섞기 연출(docs/47 3-1)이 도는 동안은 거울이 나타나지 않고, 끝난 뒤에 나타난다(상한은 멈춘 시험을 잡는 안전장치)
    await expect(main).not.toHaveAttribute("data-scramble-show", /on/, {
      timeout: SCRAMBLE_TIMEOUT,
    });
    await shown();
    await shot(page, "mini-mirror-solving", info.project.name);
    const keys = inverseKeys(
      (await main.getAttribute("data-mini-scramble")) ?? "",
    );

    // 다른 앱으로 가면(떠 있음) 숨고, 돌아오면 다시
    await fromApp(page, { type: "focus", focused: false });
    await hidden();
    await shot(page, "mini-mirror-floating", info.project.name);
    await fromApp(page, { type: "focus", focused: true });
    await shown();

    // 다 맞추면 사라진다
    for (const k of keys) await page.keyboard.press(k);
    await expect(main).toHaveAttribute("data-mini-phase", "done");
    await hidden();
  },
);

/** 스크린샷용 바탕화면 넷(검은·어두운·밝은·사진 흉내). 윤곽이 어느 바탕에서도 큐브 테두리를 갈라 주는지 사람이 견준다 */
const DESKS = {
  black: "#000",
  dark: "#2a2b30",
  light: "#ffffff",
  photo: [
    "radial-gradient(circle at 70% 30%, rgb(255 236 180 / 0.9) 0 6%, transparent 18%)",
    "repeating-linear-gradient(115deg, rgb(0 0 0 / 0.12) 0 3px, transparent 3px 9px)",
    "linear-gradient(#5d8fc4 0%, #b9d3ea 42%, #e7cf97 49%, #6a7f3c 53%, #34461f 75%, #1d2612 100%)",
  ].join(", "),
} as const;

/**
 * 큐브 윤곽(docs/47 15-23): 앱의 투명 창에서 큐브·거울 판 실루엣을 따라 도는 흐림 없는 밝은 선(상하좌우로 민 흰 그림자 네 겹)과 어두운 그림자.
 * 둥근 받침(원반)은 큐브와 따로 놀아 두지 않는다. 브라우저 미니 모드는 이미 어두운 바탕이 있어 윤곽을 두지 않는다
 */
test(
  "앱 창에서 큐브 윤곽을 따라 테두리를 두르고, 둥근 받침은 없다",
  {
    tag: ["@3d", "@only-desktop"],
  },
  async ({ page }, info) => {
    // 키보드 조작은 데스크톱만
    // 거울 페이드 없이 바로 자리 잡게
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 96, height: 96 });
    await fakeApp(page);
    // 예전 앱 웹 큐브 창이 넣던 투명 바탕(git 태그 cubie-web-fallback-last의 CubeWindow.swift)을 흉내 내고, 그 아래 바탕화면은 `--desk`로 바꿔 끼운다
    await page.addInitScript(() => {
      const put = () => {
        const s = document.createElement("style");
        s.textContent =
          "body,main[data-mini]{background:transparent!important}html{background:var(--desk,transparent)!important}";
        document.head.append(s);
      };
      if (document.head) put();
      else document.addEventListener("DOMContentLoaded", put);
    });
    await page.goto("/cube/mini");
    const main = page.locator("main[data-mini]");
    const canvas = page.locator("[data-cube-canvas]");
    await sceneDrawn(canvas);
    await expect(main).toHaveAttribute("data-input-ready", "", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    const lastHit = () =>
      page.evaluate(() => {
        const sent = (
          window as unknown as {
            __toApp: { type: string; rects?: number[][] }[];
          }
        ).__toApp;
        return sent.filter((m) => m.type === "hit").at(-1)?.rects ?? [];
      });
    const filter = () => canvas.evaluate((c) => getComputedStyle(c).filter);
    /** 윤곽: 흐림 없는 흰 선 네 겹 뒤 검은 그림자 한 겹 */
    const outlined = async () => {
      const reds = [...(await filter()).matchAll(/rgba\((\d+),/g)].map(
        (m) => m[1],
      );
      expect(reds).toEqual(["255", "255", "255", "255", "0"]);
    };

    // 맞춘 큐브(거울 없음)
    await fromApp(page, { type: "focus", focused: true });
    await expect.poll(async () => (await lastHit()).length).toBe(1);
    await outlined();
    // 둥근 받침(원반)은 없다
    await expect(page.locator("[data-mini-backdrop]")).toHaveCount(0);
    // 윤곽은 누르기를 바꾸지 않는다: 큐브 가운데를 누르면 장면(캔버스)이 받는다
    const [cube] = await lastHit();
    expect(
      await page.evaluate(
        ([x = 0, y = 0, w = 0, h = 0]) =>
          document
            .elementFromPoint(x + w / 2, y + h / 2)
            ?.hasAttribute("data-cube-canvas") ?? false,
        cube ?? [],
      ),
    ).toBe(true);

    // 섞으면 거울이 나타난다(거울 판도 같은 캔버스라 판마다 제 윤곽을 받는다)
    await page.keyboard.press("Enter");
    await expect(main).toHaveAttribute("data-mini-phase", "ready", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    await expect(main).toHaveAttribute("data-mini-mirror-shown", "");
    await expect.poll(async () => (await lastHit()).length).toBe(4);
    await outlined();
    for (const [name, desk] of Object.entries(DESKS)) {
      await page.evaluate(
        (d) => document.documentElement.style.setProperty("--desk", d),
        desk,
      );
      await shot(page, `mini-outline-${name}`, info.project.name);
    }

    // 떠 있으면 거울이 숨고 큐브가 창을 거의 채운다. 그래도 윤곽은 그대로
    await fromApp(page, { type: "focus", focused: false });
    await expect(main).not.toHaveAttribute("data-mini-mirror-shown");
    await expect.poll(async () => (await lastHit()).length).toBe(1);
    await outlined();
    for (const [name, desk] of Object.entries(DESKS)) {
      await page.evaluate(
        (d) => document.documentElement.style.setProperty("--desk", d),
        desk,
      );
      await shot(page, `mini-outline-${name}-floating`, info.project.name);
    }

    // 가장 큰 창에서도 같은 비율(윤곽 폭이 창 크기에 비례한다)
    const blur = async () =>
      Number(/([\d.]+)px\)\s*$/.exec(await filter())?.[1] ?? Number.NaN);
    const smallBlur = await blur();
    await page.setViewportSize({ width: 480, height: 480 });
    await expect.poll(async () => (await blur()) / smallBlur).toBeCloseTo(5, 0);
  },
);

test("브라우저 미니 모드는 바탕이 있어 윤곽을 두지 않는다", {
  tag: ["@3d", "@only-desktop"],
}, async ({ page }) => {
  // 창 크기는 데스크톱에서
  await page.setViewportSize({ width: 320, height: 380 });
  await page.goto("/cube/mini");
  const canvas = page.locator("[data-cube-canvas]");
  await sceneDrawn(canvas);
  await expect(page.locator("main[data-mini]")).toHaveAttribute(
    "data-input-ready",
    "",
  );
  expect(await canvas.evaluate((c) => getComputedStyle(c).filter)).toBe("none");
});

test("떠 있을 때: 섞인 큐브를 조금 돌렸다 되돌리고, 포커스를 받으면 바로 멈춘다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  // 키보드 조작은 데스크톱만
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await installClock(page);
  await page.goto("/cube/mini");
  const main = page.locator("main[data-mini]");
  await expect(main).toHaveAttribute("data-input-ready", "", {
    timeout: SCRAMBLE_TIMEOUT,
  });
  await pauseClock(page);
  await fromApp(page, { type: "focus", focused: true });
  await page.keyboard.press("Enter");
  await expect(main).toHaveAttribute("data-mini-phase", "ready", {
    timeout: SCRAMBLE_TIMEOUT,
  });
  await page.keyboard.press("KeyR");
  await expect(main).toHaveAttribute("data-mini-moves", "1");
  const scramble = await main.getAttribute("data-mini-scramble");

  await fromApp(page, { type: "focus", focused: false });
  await expect(main).toHaveAttribute("data-mini-idle", "");
  await expect(main).toHaveAttribute("data-mini-idle-armed", "");
  await page.clock.fastForward(60_000);
  await expect(main).toHaveAttribute("data-mini-idle", "jiggle");
  // 조금 섞기가 끝나면(4수 + 되돌리기 4수, 한 수 0.5초) 쉬고, 진행은 그대로
  await fastForwardUntil(
    page,
    async () => (await main.getAttribute("data-mini-idle")) === "",
    { step: 250 },
  );
  await expect(main).toHaveAttribute("data-mini-moves", "1");
  await expect(main).toHaveAttribute("data-mini-scramble", scramble ?? "");
  await expect(main).toHaveAttribute("data-mini-phase", "solving");

  // 다음 조금 섞기 도중에 포커스를 받으면 바로 멈춘다
  await page.clock.fastForward(2 * 60_000);
  await expect(main).toHaveAttribute("data-mini-idle", "jiggle");
  await fromApp(page, { type: "focus", focused: true });
  await expect(main).toHaveAttribute("data-mini-idle", "");
  await expect(main).toHaveAttribute("data-mini-moves", "1");
});

/**
 * 다시 보기(docs/47 15-13): 맞춘 판은 혼자 맞추기와 같은 다시 보기 재료를 남긴다. 맞춘 큐브로 떠 있으면 홈 시연 대신
 * 그 판을 다시 보고(섞기를 빠르게, 맞춘 과정은 그때 시각대로), 포커스를 받으면 바로 멈춘다. 기록 창에서 판을 고르면
 * 맞추던 속도로 다시 돌린다(멈추기·처음부터)
 */
test(
  "다시 보기: 떠 있을 때 내 판을 돌리고, 기록 창에서 판을 고르면 다시 본다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 키보드 조작은 데스크톱만
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.setViewportSize({ width: 320, height: 380 });
    await installClock(page);
    await page.goto("/cube/mini");
    const main = page.locator("main[data-mini]");
    await expect(main).toHaveAttribute("data-input-ready", "", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    await pauseClock(page);
    await fromApp(page, { type: "focus", focused: true });
    await page.keyboard.press("Enter");
    await expect(main).toHaveAttribute("data-mini-phase", "ready", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    const keys = inverseKeys(
      (await main.getAttribute("data-mini-scramble")) ?? "",
    );
    // 한 수에 0.4초씩
    for (const k of keys) {
      await page.keyboard.press(k);
      await page.clock.fastForward(400);
    }
    await expect(main).toHaveAttribute("data-mini-phase", "done");
    const saved = await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("cube.mini.v1") ?? "{}").records[
          "3"
        ][0],
    );
    // 혼자 맞추기와 같은 꼴: 섞기 글·씨앗, 수@시각(첫 수 0ms), 단계별 시각
    expect(typeof saved.seed).toBe("number");
    expect(saved.replay.split(" ")).toHaveLength(keys.length);
    expect(saved.replay).toMatch(/^\S+@0 /);
    expect(saved.splits).toMatch(/@\d+/);

    // 떠 있을 때: 1분 뒤 홈 시연 대신 내 판(1번)
    await fromApp(page, { type: "focus", focused: false });
    // 쉬기 타이머가 걸린 뒤에 시계를 감는다(포커스 알림 뒤 effect가 돌기 전에 감으면 타이머가 감은 뒤에 걸린다)
    await expect(main).toHaveAttribute("data-mini-idle-armed", "");
    await page.clock.fastForward(60_000);
    await expect(main).toHaveAttribute("data-mini-idle", "replay");
    await expect(main).toHaveAttribute("data-mini-idle-no", "1");
    await page.clock.fastForward(300);
    await shot(page, "mini-idle-replay", info.project.name);
    // 끝까지 돌면 맞춘 상태로 쉰다
    await fastForwardUntil(
      page,
      async () => (await main.getAttribute("data-mini-idle")) === "",
      { step: 500 },
    );
    await expect(main).toHaveAttribute("data-mini-solved", "");
    // 다음 차례(6분 뒤) 도중에 포커스를 받으면 바로 멈추고 맞춘 상태로, 입력을 받는다
    await page.clock.fastForward(6 * 60_000);
    await expect(main).toHaveAttribute("data-mini-idle", "replay");
    await page.clock.fastForward(500);
    await fromApp(page, { type: "focus", focused: true });
    await expect(main).toHaveAttribute("data-mini-idle", "");
    await expect(main).toHaveAttribute("data-mini-solved", "");
    await page.keyboard.press("KeyR");
    await expect(main).toHaveAttribute(
      "data-mini-moves",
      String(keys.length + 1),
    );

    // 기록 창(앱이 따로 여는 창, 380×600)에서 판을 고른다
    await page.setViewportSize({ width: 380, height: 600 });
    await page.goto("/cube/mini?view=records");
    const panel = page.locator("[data-mini-records='3']");
    await panel.locator("[data-mini-replay-open='1']").click();
    const box = panel.locator("[data-mini-replay]");
    await expect(box).toHaveAttribute("data-mini-replay", "playing");
    await expect(box).toHaveAttribute(
      "data-mini-replay-total",
      String(keys.length),
    );
    // 3D를 끈 이 시험에서는 본 화면과 같은 그림 대신(큐브 그림, 3D 모양은 아래 @3d 시험)
    await expect(box.locator("[data-cube-no3d]")).toHaveCount(1);
    await page.clock.fastForward(450);
    await shot(page, "mini-records-replay", info.project.name);
    // 멈추면 서 있고, 이어 보면 끝까지
    await box.locator("[data-mini-replay-toggle]").click();
    await expect(box).toHaveAttribute("data-mini-replay", "paused");
    const stopped = await box.getAttribute("data-mini-replay-played");
    await page.clock.fastForward(5000);
    await expect(box).toHaveAttribute("data-mini-replay-played", stopped ?? "");
    await box.locator("[data-mini-replay-toggle]").click();
    await fastForwardUntil(
      page,
      async () => (await box.getAttribute("data-mini-replay")) === "done",
    );
    await expect(box).toHaveAttribute(
      "data-mini-replay-played",
      String(keys.length),
    );
    // 처음부터
    await box.locator("[data-mini-replay-restart]").click();
    await expect(box).toHaveAttribute("data-mini-replay", "playing");
    await box.locator("[data-mini-replay-close]").click();
    await expect(panel.locator("[data-mini-replay]")).toHaveCount(0);
  },
);

/**
 * 기록 창 다시 보기의 모양(docs/47 15-13): 본 화면과 같은 3D 큐브 하나와 거울 셋. 거울은 「맞출 때만」 규칙과 달리
 * 다시 보는 동안 늘 보이고, 메뉴에서 거울을 껐으면 큐브만. 큐브·거울은 칸 안에 들어간다. 시계는 진짜 시간이고
 * (페이드는 그림 프레임이 돌아야 끝난다) 기다림은 모두 조건으로 한다
 */
test(
  "기록 창 다시 보기: 큐브 하나와 거울 셋, 메뉴에서 끈 거울은 끈 채로",
  { tag: ["@3d", "@only-desktop"] },
  async ({ page }, info) => {
    // 앱 창은 데스크톱에서
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await lowQuality(page);
    await page.addInitScript(() => {
      (window as { __cubeTestHooks?: boolean }).__cubeTestHooks = true;
      if (localStorage.getItem("cube.mini.v1")) return;
      localStorage.setItem(
        "cube.mini.v1",
        JSON.stringify({
          version: 1,
          n: 3,
          mirror: true,
          records: {
            "3": [
              {
                at: Date.UTC(2026, 10, 9, 3),
                n: 3,
                mode: "solo",
                ms: 1600,
                penalty: 0,
                moves: 5,
                scramble: "R U F' D2 L",
                replay: "L'@0 D2@400 F@800 U'@1200 R'@1600",
                no: 1,
              },
            ],
          },
        }),
      );
    });
    await page.setViewportSize({ width: 380, height: 600 });
    await page.goto("/cube/mini?view=records");
    const panel = page.locator("[data-mini-records='3']");
    await panel.locator("[data-mini-replay-open='1']").click();
    const box = panel.locator("[data-mini-replay]");
    const canvas = box.locator("[data-cube-canvas]");
    // SVG 큐브 그림 둘이 아니라 3D 장면 하나
    await expect(canvas).toHaveCount(1);
    await expect(box.locator("svg")).toHaveCount(0);
    await sceneDrawn(canvas);
    await expect(box).toHaveAttribute("data-mini-replay-mirror", "on");
    await expect(canvas).toHaveAttribute("data-cube-mirror", "on");
    // Cubie 기록 창의 다시 보기도 마우스 둘러보기가 없다
    expect(
      await canvas.evaluate((c) => (c as HTMLCanvasElement).style.touchAction),
    ).toBe("");
    // 거울 판 칸이 장면 안에 그려진다(잘리지 않는다)
    const inside = await canvas.evaluate((c) => {
      const v = (
        c as unknown as {
          __cubeView?: {
            mirrorCellClient(
              p: string,
              u: number,
              v: number,
            ): { x: number; y: number } | null;
          };
        }
      ).__cubeView;
      const r = c.getBoundingClientRect();
      if (!v) return null;
      return ["-z", "-x", "-y"].flatMap((p) =>
        // 판 가운데에서 칸 단위: 3×3 판의 양 끝 모서리 칸
        [
          [-1, -1],
          [1, 1],
          [-1, 1],
          [1, -1],
        ].map(([u, w]) => {
          const at = v.mirrorCellClient(p, u as number, w as number);
          return (
            !!at &&
            at.x > r.left &&
            at.x < r.right &&
            at.y > r.top &&
            at.y < r.bottom
          );
        }),
      );
    });
    expect(inside).toHaveLength(12);
    expect(inside?.every(Boolean)).toBe(true);
    await shot(page, "mini-records-replay-3d", info.project.name);
    // 끝까지 돌면 맞춘 큐브, 거울은 그대로
    await expect(box).toHaveAttribute("data-mini-replay", "done", {
      timeout: 15_000,
    });
    await expect(box).toHaveAttribute("data-mini-replay-played", "5");
    await expect(canvas).toHaveAttribute("data-cube-mirror", "on");

    // 메뉴에서 거울을 끄면(떠 있는 창이 저장한다) 창이 다시 앞에 올 때 큐브만
    await page.evaluate(() => {
      const d = JSON.parse(localStorage.getItem("cube.mini.v1") ?? "{}");
      localStorage.setItem(
        "cube.mini.v1",
        JSON.stringify({ ...d, mirror: false }),
      );
      window.dispatchEvent(new Event("focus"));
    });
    await expect(box).toHaveAttribute("data-mini-replay-mirror", "off");
    await expect(canvas).toHaveAttribute("data-cube-mirror", "off");
    await box.locator("[data-mini-replay-close]").click();
    await expect(canvas).toHaveCount(0);
  },
);

test(
  "앱이 따로 여는 창: 기록과 단축키(지금 크기·배치)",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 앱 창은 데스크톱에서
    await page.addInitScript(() => {
      localStorage.setItem(
        "cube.mini.v1",
        JSON.stringify({
          version: 1,
          n: 4,
          mirror: true,
          // 4×4 다섯 판(Ao5 = 가운데 셋 평균 1:02.00), 2×2 한 판(Ao5 없음)
          records: {
            "4": [61_230, 62_000, 60_500, 63_000, 62_770].map((ms, i) => ({
              at: Date.UTC(2026, 10, 9, 3, i),
              n: 4,
              mode: "solo",
              ms,
              penalty: 0,
              moves: 88,
              scramble: "R",
              no: 5 - i,
            })),
            "2": [
              {
                at: Date.UTC(2026, 10, 9, 3),
                n: 2,
                mode: "solo",
                ms: 5000,
                penalty: 0,
                moves: 9,
                scramble: "R",
                no: 1,
              },
            ],
          },
        }),
      );
    });
    await page.goto("/cube/mini?view=records");
    const records = page.locator("[data-mini-records='4']");
    await expect(records.locator("[data-mini-record]")).toHaveCount(5);
    await expect(records.locator("[data-mini-best]")).toHaveText("1:00.50");
    await expect(records.locator("[data-mini-records-close]")).toHaveCount(0);
    // 크기별 티어(Cubie 기록으로 매긴다, 위에 넣은 Cubie 기록의 값이 보이는지로 확인): 4×4는 Ao5 1:02.00의 티어, 2×2는 5판이
    // 안 돼 없음. 어느 기록인지 밝히는 덧붙임 글은 두지 않는다(고정 규칙 3절, 2026-11-20)
    const tiers = page.locator("[data-mini-tiers]");
    await expect(tiers).toContainText("최고 5판 평균(Ao5)");
    await expect(tiers).not.toContainText("기록 기준");
    const four = tiers.locator("[data-mini-tier-size='4']");
    await expect(four).toContainText("1:02.00");
    await expect(four.locator("[data-cube-tier]")).toHaveCount(1);
    // 티어 이름 옆에 사이트와 같은 엠블럼(티어가 없는 크기는 없다)
    await expect(four.locator("[data-cube-emblem]")).toHaveCount(1);
    await expect(tiers.locator("[data-mini-tier-size='2']")).toContainText(
      "5판 뒤에",
    );
    await expect(
      tiers.locator("[data-mini-tier-size='2'] [data-cube-emblem]"),
    ).toHaveCount(0);
    await shot(page, "mini-records-tiers", info.project.name);

    await page.goto("/cube/mini?view=keys");
    const keys = page.locator("[data-mini-keys='4']");
    await expect(keys).toContainText("⌃⌥⌘C");
    await expect(keys).toContainText("큐브 끌기");
    await expect(keys).toContainText("핀치, ⌘ + 스크롤");
    await expect(keys).toContainText("Enter");
    await expect(keys).toContainText("배치 「표기」");
    await shot(page, "mini-keys", info.project.name);
  },
);

/** 앱의 큐브 옆 단축키 표 크기(`apps/cubie/Sources/Cubie/Config.swift` `keysPanelSize`와 같아야 한다) */
const KEYS_PANEL = { width: 560, height: 300 };

test(
  "큐브 옆 단축키 표(F1): 앱 패널 크기에 스크롤 없이 들어가고, 앱이 넘긴 키를 잠깐 빛내며 큐브 크기를 따른다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 앱 창은 데스크톱에서
    await page.setViewportSize(KEYS_PANEL);
    await page.goto("/cube/mini?view=keys&panel=1&n=4");
    const panel = page.locator("[data-mini-keys-panel='4']");
    await expect(panel).toContainText("Enter");
    await expect(panel).toContainText("섞기");
    await expect(panel).toContainText("\\");
    await expect(panel).toContainText("힌트");
    await expect(panel).toContainText("F1, Esc");
    // 패널은 키도 마우스도 받지 않으니 넘치면 볼 수 없다
    const fits = await page.evaluate(() => {
      const d = document.documentElement;
      const last = document.querySelector("[data-mini-keys-panel] > p");
      return {
        scroll:
          d.scrollHeight <= window.innerHeight &&
          d.scrollWidth <= window.innerWidth,
        bottom:
          (last?.getBoundingClientRect().bottom ?? Infinity) <=
          window.innerHeight,
      };
    });
    expect(fits).toEqual({ scroll: true, bottom: true });
    await expect.poll(() => overflowingKeyText(page)).toEqual([]);
    // Cubie가 쓰지 않는 자리(Esc 처음으로·Space 살펴보기)는 표에 없고, 맞춘 상태로는 Shift+Enter 자리에만 있다(docs/47 16-24)
    await expect(panel.getByText("처음으로")).toHaveCount(1);
    await expect(panel.locator("[data-key='Enter']")).toContainText("처음으로");
    await expect(panel).not.toContainText("살펴보기");
    await shot(page, "mini-keys-panel", info.project.name);

    // 큐브 창에서 누른 키(앱이 `pressed`로 넘긴다)는 그 칸이 잠깐 빛나고 사라진다
    await fromApp(page, { type: "pressed", code: "KeyI" });
    const key = page.locator("[data-mini-keys-panel] [data-key='KeyI']");
    await expect(key).toHaveAttribute("data-key-state", "pressed");
    await expect(key).not.toHaveAttribute("data-key-state");
    // 큐브 크기가 바뀌면 그 크기의 키
    await fromApp(page, { type: "size", n: 3 });
    await expect(page.locator("[data-mini-keys-panel='3']")).toBeVisible();
    await expect.poll(() => overflowingKeyText(page)).toEqual([]);
  },
);

test("큐브 옆 단축키 표(F1) 기본 배치 「두 손」: 숫자 칸 「n번째 층」·「바깥 n층」이 잘리지 않고, 크기보다 깊은 숫자는 빈 칸이다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  // 앱 창은 데스크톱에서
  // 기본 배치로(이 파일의 다른 시험은 「표기」 배치를 쓴다)
  await page.addInitScript(() => localStorage.removeItem("cube.keymap.v1"));
  await page.setViewportSize(KEYS_PANEL);
  await page.goto("/cube/mini?view=keys&panel=1&n=4");
  const panel = page.locator("[data-mini-keys-panel='4']");
  await expect(panel).toContainText("배치 「두 손」");
  // 4×4: 숫자는 몇 번째 층(그냥), 바깥 몇 층(Shift와 함께). 7×7 예로 바깥 n층 = 숫자 n을 알린다
  await expect(page.locator("[data-key='Digit3']")).toContainText("3번째 층");
  await expect(page.locator("[data-key='Digit3']")).toContainText("바깥 3층");
  await expect(panel).toContainText("7×7 바깥 세 층은 3 → Shift+I");
  // T·B는 가운데 층, Y는 x
  await expect(page.locator("[data-key='KeyY']")).toContainText("x");
  await expect.poll(() => overflowingKeyText(page)).toEqual([]);
  // 3×3: 숫자 2·3만 쓰고 4~7은 빈 칸, 1·8·9·0은 비었다. T·B = M'·M
  await fromApp(page, { type: "size", n: 3 });
  await expect(page.locator("[data-mini-keys-panel='3']")).toBeVisible();
  await expect(page.locator("[data-key='Digit2']")).toContainText("2번째 층");
  for (const code of ["Digit1", "Digit4", "Digit7", "Digit8", "Digit0"])
    await expect(
      page.locator(`[data-key='${code}'] [data-layer-line]`),
    ).toHaveCount(0);
  await expect(page.locator("[data-key='KeyT']")).toContainText("M'");
  await expect(page.locator("[data-key='KeyB']")).toContainText("M");
  await expect.poll(() => overflowingKeyText(page)).toEqual([]);
});

/** 키보드 그림에서 칸을 넘쳐 잘리는 글(「…」)이 있는 칸의 키 이름 */
function overflowingKeyText(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("[data-layer-line]")]
      .filter((el) => el.scrollWidth > el.clientWidth + 0.5)
      .map(
        (el) =>
          `${el.closest("[data-key]")?.getAttribute("data-key")}: ${el.textContent}`,
      ),
  );
}

test("앱 안: 단축키 표가 떠 있는 동안만 누른 키를 앱에 알리고, 그 키로 큐브는 그대로 돈다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  // 키보드 조작은 데스크톱만
  await fakeApp(page);
  await page.goto("/cube/mini");
  const main = page.locator("main[data-mini]");
  await expect(main).toHaveAttribute("data-input-ready", "", {
    timeout: SCRAMBLE_TIMEOUT,
  });
  await fromApp(page, { type: "focus", focused: true });
  const pressed = () =>
    page.evaluate(() =>
      (
        window as unknown as { __toApp: { type: string; code?: string }[] }
      ).__toApp
        .filter((m) => m.type === "pressed")
        .map((m) => m.code),
    );
  await page.keyboard.press("Enter");
  await expect(main).toHaveAttribute("data-mini-phase", "ready", {
    timeout: SCRAMBLE_TIMEOUT,
  });

  // 표가 없으면 보내지 않는다(시험의 배치는 「표기」: R 키가 R, U 키가 U)
  await page.keyboard.press("KeyR");
  await expect(main).toHaveAttribute("data-mini-moves", "1");
  expect(await pressed()).toEqual([]);
  // 표가 떠 있으면 누른 키를 보내고, 큐브도 돈다
  await fromApp(page, { type: "keysPanel", open: true });
  await page.keyboard.press("KeyU");
  await expect(main).toHaveAttribute("data-mini-moves", "2");
  await expect.poll(pressed).toEqual(["KeyU"]);
  // 닫으면 다시 보내지 않는다
  await fromApp(page, { type: "keysPanel", open: false });
  await page.keyboard.press("KeyR");
  await expect(main).toHaveAttribute("data-mini-moves", "3");
  expect(await pressed()).toEqual(["KeyU"]);
});

test("앱 안: 화면 빌드 커밋을 data-mini-build와 「준비됨」에 싣고, 배포 판 파일(/version.json)과 같다", async ({
  page,
}) => {
  // 앱(0.1.10부터)은 「준비됨」의 build를 /version.json과 견줘 옛 HTML이 남았으면 다시 불러온다(docs/47 15-26)
  await fakeApp(page);
  await page.goto("/cube/mini");
  const main = page.locator("main[data-mini]");
  await expect(main).toHaveAttribute("data-mini-build", /.+/);
  const deployed = (await (await page.request.get("/version.json")).json()) as {
    commit: string;
  };
  expect(deployed.commit).toMatch(/^[0-9a-f]{40}$/);
  await expect(main).toHaveAttribute("data-mini-build", deployed.commit);
  const ready = () =>
    page.evaluate(() =>
      (
        window as unknown as { __toApp: { type: string; build?: string }[] }
      ).__toApp
        .filter((m) => m.type === "ready")
        .map((m) => m.build),
    );
  await expect.poll(ready).toEqual([deployed.commit]);
});

/** 앱이 받은 마지막 `profile` 메시지 */
async function lastProfile(page: Page) {
  return page.evaluate(() => {
    const sent = (window as unknown as { __toApp: { type: string }[] }).__toApp;
    return [...sent].reverse().find((m) => m.type === "profile") as
      | {
          name: string;
          photo: string | null;
          signedIn: boolean;
          n: number;
          tier: string | null;
          tierText: string;
          emblem: string | null;
        }
      | undefined;
  });
}

test(
  "앱 메뉴 프로필 칸: 익명 이름은 한 번 정해 남고, 지금 크기의 티어와 엠블럼 그림을 보낸다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 앱 화면은 데스크톱에서
    await fakeApp(page);
    await page.addInitScript(() => {
      if (localStorage.getItem("cube.mini.v1")) return;
      localStorage.setItem(
        "cube.mini.v1",
        JSON.stringify({
          version: 1,
          n: 4,
          mirror: true,
          records: {
            "4": [61_230, 62_000, 60_500, 63_000, 62_770].map((ms, i) => ({
              at: Date.UTC(2026, 10, 9, 3, i),
              n: 4,
              mode: "solo",
              ms,
              penalty: 0,
              moves: 88,
              scramble: "R",
              no: 5 - i,
            })),
          },
        }),
      );
    });
    await page.goto("/cube/mini");
    await expect
      .poll(async () => (await lastProfile(page))?.emblem ?? null, SCENE)
      .toMatch(/^data:image\/png;base64,/);
    const first = await lastProfile(page);
    expect(first?.name).toMatch(/^익명 큐버 #\d{4}$/);
    expect(first).toMatchObject({
      photo: null,
      signedIn: false,
      n: 4,
      tier: expect.any(String),
    });
    expect(first?.tierText).toMatch(/^4×4 \S/);
    // 그림이 비지 않았다(엠블럼 너비 32pt의 2배 화소)
    const size = await page.evaluate(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext("2d") as CanvasRenderingContext2D;
      ctx.drawImage(img, 0, 0);
      const px = ctx.getImageData(0, 0, c.width, c.height).data;
      let opaque = 0;
      for (let i = 3; i < px.length; i += 4)
        if ((px[i] as number) > 0) opaque++;
      return { w: img.width, opaque };
    }, first?.emblem as string);
    expect(size.w).toBe(64);
    expect(size.opaque).toBeGreaterThan(500);
    // 사람이 보는 용도: 앱에 넘긴 그림 그대로
    if (process.env.E2E_SCREENSHOTS) {
      mkdirSync("test-results/screens", { recursive: true });
      writeFileSync(
        `test-results/screens/cube-mini-profile-emblem-${info.project.name}.png`,
        Buffer.from(String(first?.emblem).split(",")[1] as string, "base64"),
      );
    }

    // 다시 열어도 같은 이름, 티어가 없는 크기는 엠블럼 없이 「5판 뒤에」
    await page.goto("/cube/mini");
    await expect
      .poll(async () => (await lastProfile(page))?.name)
      .toBe(first?.name);
    await fromApp(page, { type: "size", n: 2 });
    await expect
      .poll(async () => (await lastProfile(page))?.tierText)
      .toBe("2×2 5판 뒤에");
    expect((await lastProfile(page))?.emblem).toBeNull();
  },
);

/**
 * 앱 안(다리 흉내): 앱은 키마다 바로 앞에 출처(`key`)를 보낸다. 한 수라도 다른 프로그램이 넣은 키면 그 판 기록에
 * 「다른 프로그램 입력」이 붙고, 모두 실제 키보드면 붙지 않는다. 앱 안에서는 바탕이 투명하고, 큐브 자리(`hit`)를 앱에 알린다
 */
test("앱 안: 다른 프로그램이 넣은 키가 섞인 판은 기록에 표시한다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  // 키보드 조작은 데스크톱만
  await fakeApp(page);
  await installClock(page);
  await page.goto("/cube/mini");
  const main = page.locator("main[data-mini]");
  await expect(main).toHaveAttribute("data-input-ready", "", {
    timeout: SCRAMBLE_TIMEOUT,
  });
  await pauseClock(page);
  // 앱 안에서는 바탕을 그리지 않고, 브라우저 구석 메뉴도 없다
  await expect(main).not.toHaveClass(/bg-neutral-950/);
  await expect(page.locator("[data-mini-menu]")).toHaveCount(0);
  const sent = () =>
    page.evaluate(
      () => (window as unknown as { __toApp: { type: string }[] }).__toApp,
    );
  expect((await sent()).some((m) => m.type === "ready")).toBe(true);
  // 메뉴 「섞기」 옆에 보일 키: 기본 배치는 Enter
  expect((await sent()).filter((m) => m.type === "state").at(-1)).toMatchObject(
    { scrambleKeys: [{ code: "Enter" }] },
  );
  await fromApp(page, { type: "focus", focused: true });

  /** 섞고 거꾸로 쳐서 맞춘다. `fake`번째 수만 다른 프로그램이 넣은 키로 알린다 */
  async function solveOnce(fake: number | null) {
    await fromApp(page, { type: "key", source: "keyboard" });
    await page.keyboard.press("Enter");
    await expect(main).toHaveAttribute("data-mini-phase", "ready", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    const keys = inverseKeys(
      (await main.getAttribute("data-mini-scramble")) ?? "",
    );
    for (const [i, k] of keys.entries()) {
      await fromApp(page, {
        type: "key",
        source: i === fake ? "synthetic" : "keyboard",
      });
      await page.keyboard.press(k);
    }
    await expect(main).toHaveAttribute("data-mini-phase", "done");
  }
  await solveOnce(null);
  await solveOnce(3);

  await fromApp(page, { type: "records", open: true });
  const rows = page.locator("[data-mini-records='3'] [data-mini-record]");
  await expect(rows).toHaveCount(2);
  // 새것이 앞: 둘째 판만 표시
  await expect(rows.nth(0).locator("[data-mini-source]")).toHaveAttribute(
    "data-mini-source",
    "synthetic",
  );
  await expect(rows.nth(1).locator("[data-mini-source]")).toHaveCount(0);
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("cube.mini.v1") ?? "{}"),
  );
  // 혼자 맞추기와 같은 입력 방식 칸(inputs)과, 앱이 알린 키 출처 칸(keyOrigin)
  expect(
    saved.records["3"].map((r: { keyOrigin: string; inputs: string[] }) => [
      r.keyOrigin,
      r.inputs,
    ]),
  ).toEqual([
    ["synthetic", ["keyboard"]],
    ["hardware", ["keyboard"]],
  ]);
});

// ── 공식 보기(docs/47 15-15) ───────────────────────────────

/** 섞기 씨앗을 고정한다(섞기 글이 판마다 같다) */
async function fixSeed(page: Page, seed: number) {
  await page.addInitScript((s) => {
    const real = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = <T extends ArrayBufferView | null>(a: T): T => {
      if (a instanceof Uint32Array && a.length === 1) {
        a[0] = s;
        return a;
      }
      return real(a as never) as T;
    };
  }, seed);
}

const AMOUNT: Record<string, number> = { "": 1, "2": 2, "'": 3 };

/** 수 목록을 「표기」 배치 키로. 같은 면이 이어지면 합친다(합쳐 0이면 둘 다 없앤다) */
function notationKeys(tokens: string[]): string[] {
  const merged: { face: string; q: number }[] = [];
  for (const t of tokens) {
    const face = t[0] as string;
    const q = AMOUNT[t.slice(1)] as number;
    const last = merged.at(-1);
    if (last && last.face === face) {
      last.q = (last.q + q) % 4;
      if (last.q === 0) merged.pop();
    } else merged.push({ face, q });
  }
  return merged.flatMap(({ face, q }) => {
    const code = `Key${face}`;
    return q === 2 ? [code, code] : q === 3 ? [`Shift+${code}`] : [code];
  });
}

const invert = (t: string) =>
  t.endsWith("2") ? t : t.endsWith("'") ? t.slice(0, -1) : `${t}'`;

/**
 * OLL 1단계 「가로줄」 상황을 만드는 수(흰 면 위로 쥔 채). 흰 면을 아래로 쥐고(z2) `F R U R' U' F'`를 거꾸로 한 것과
 * 같은 상황을, 첫 수가 그 면인 꼴로(큐브를 y로 돌려 본 넷, 앞에 윗면 돌리기 D를 더한 하나). 섞기를 되돌리는 마지막 수와
 * 합쳐, 도중에 맞춘 큐브를 지나가지 않게 한다
 */
const LINE_SETUP: Record<string, string> = {
  F: "F D L D' L' F'",
  R: "R D F D' F' R'",
  B: "B D R D' R' B'",
  L: "L D B D' B' L'",
  D: "D F D L D' L' F'",
};

test(
  "공식 보기: 맞추는 동안 지금 상황의 공식 하나, 잠깐 보이고 횟수·시간 제한, 기록에 힌트 횟수",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 키보드 조작은 데스크톱만
    await fixSeed(page, 20261109);
    await page.setViewportSize({ width: 320, height: 380 });
    await installClock(page);
    await page.goto("/cube/mini");
    const main = page.locator("main[data-mini]");
    const card = page.locator("[data-mini-hint-card]");
    await expect(main).toHaveAttribute("data-input-ready", "", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    await pauseClock(page);
    await fromApp(page, { type: "focus", focused: true });

    // 섞기 전에는 볼 것이 없다
    await page.keyboard.press("Backslash");
    await expect(main).toHaveAttribute("data-mini-hint-msg", /섞은 뒤/);
    await page.clock.fastForward(2000);
    await expect(main).not.toHaveAttribute("data-mini-hint-msg");

    await page.keyboard.press("Enter");
    await expect(main).toHaveAttribute("data-mini-phase", "ready", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    const scramble = ((await main.getAttribute("data-mini-scramble")) ?? "")
      .trim()
      .split(/\s+/);
    const undo = [...scramble].reverse().map(invert);
    // 섞기를 되돌리는 마지막 수와 가로줄 상황의 첫 수를 같은 면으로 맞춰 합친다. 마지막 수가 윗면(흰 면)이면 D 꼴을 쓰고,
    // U와 D는 서로 바꿔 둬도 같아 D를 그 앞에 둔다(어느 쪽이든 맞춘 큐브를 지나가지 않는다)
    const last = undo.at(-1) as string;
    const lastFace = last[0] === "U" ? "D" : (last[0] as string);
    const setup = (LINE_SETUP[lastFace] as string).split(" ");
    const toCase =
      last[0] === "U"
        ? [...undo.slice(0, -1), "D", last, ...setup.slice(1)]
        : [...undo, ...setup];

    // 1번째: 섞인 큐브에는 십자 수(창이 넉넉해 창 안에 단계·공식·키캡)
    await page.keyboard.press("Backslash");
    await expect(main).toHaveAttribute("data-mini-hint", /\S/);
    await expect(main).toHaveAttribute("data-mini-hint-where", "inline");
    await expect(card).toHaveAttribute("data-mini-hint-card", "full");
    await expect(card).toContainText("십자");
    await expect(main).toHaveAttribute("data-mini-hints-used", "1");
    await shot(page, "mini-hint-cross", info.project.name);
    // 5초 뒤 사라진다
    await page.clock.fastForward(5000);
    await expect(main).toHaveAttribute("data-mini-hint", "");
    // 20초 안에는 다시 못 본다(남은 초)
    await page.keyboard.press("Backslash");
    await expect(main).toHaveAttribute(
      "data-mini-hint-msg",
      "15초 뒤에 다시 볼 수 있어요",
    );
    await page.clock.fastForward(15_000);

    // 2번째: 공식을 보다가 수를 두면 바로 사라진다
    const keys = notationKeys(toCase);
    await page.keyboard.press("Backslash");
    await expect(main).toHaveAttribute("data-mini-hint", /\S/);
    await page.keyboard.press(keys[0] as string);
    await expect(main).toHaveAttribute("data-mini-hint", "");
    // 섞기를 되돌리다 가로줄 상황으로(맞춘 큐브를 지나가지 않는다)
    for (const k of keys.slice(1)) await page.keyboard.press(k);
    await expect(main).toHaveAttribute("data-mini-phase", "solving");

    // 3번째: 가로줄 상황의 공식과 쥐는 법(흰 면이 위라 돌리기부터)
    await page.clock.fastForward(20_000);
    await page.keyboard.press("Backslash");
    await expect(main).toHaveAttribute("data-mini-hint", "F R U R' U' F'");
    await expect(main).toHaveAttribute("data-mini-hint-before", /^[xz]/);
    await expect(card).toContainText("OLL 1단계(노란 십자)");
    await expect(card).toContainText("엣지: 가로줄");
    await expect(main).toHaveAttribute("data-mini-hints-used", "3");
    await shot(page, "mini-hint-oll", info.project.name);
    // 한 판에 세 번까지
    await page.clock.fastForward(20_000);
    await page.keyboard.press("Backslash");
    await expect(main).toHaveAttribute(
      "data-mini-hint-msg",
      "이번 판 3번 다 봤어요",
    );

    // 상황을 되돌려 맞추면 기록에 힌트 3번
    for (const k of notationKeys([...setup].reverse().map(invert)))
      await page.keyboard.press(k);
    await expect(main).toHaveAttribute("data-mini-phase", "done");
    await fromApp(page, { type: "records", open: true });
    await expect(
      page
        .locator("[data-mini-record]")
        .first()
        .locator("[data-mini-record-hints]"),
    ).toHaveText("힌트 3번");
    // 새로 섞으면 횟수는 처음으로
    await fromApp(page, { type: "records", open: false });
    await page.keyboard.press("Enter");
    await expect(main).toHaveAttribute("data-mini-phase", "ready", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    await expect(main).toHaveAttribute("data-mini-hints-used", "0");
  },
);

test(
  "공식 보기: 작은 앱 창은 앱 말풍선으로 보내고, 말풍선이 없는 옛 앱은 창 안에 작게",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 키보드 조작은 데스크톱만
    await fakeApp(page);
    await page.setViewportSize({ width: 96, height: 96 });
    await installClock(page);
    await page.goto("/cube/mini");
    const main = page.locator("main[data-mini]");
    await expect(main).toHaveAttribute("data-input-ready", "", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    await pauseClock(page);
    await fromApp(page, { type: "focus", focused: true });
    await fromApp(page, { type: "scramble" });
    await expect(main).toHaveAttribute("data-mini-phase", "ready", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    type Sent = {
      type: string;
      lines?: { text: string; style: string }[] | null;
    };
    const lastHint = () =>
      page.evaluate(() =>
        (window as unknown as { __toApp: Sent[] }).__toApp
          .filter((m) => m.type === "hint")
          .at(-1),
      );

    // 옛 앱(말풍선 없음): 96px 창 안에 공식만 작게. 앱 메뉴 「공식 보기」
    await fromApp(page, { type: "hint" });
    await expect(main).toHaveAttribute("data-mini-hint-where", "inline");
    await expect(page.locator("[data-mini-hint-card]")).toHaveAttribute(
      "data-mini-hint-card",
      "small",
    );
    await shot(page, "mini-hint-small", info.project.name);
    await page.clock.fastForward(20_000);

    // 0.1.3 앱: 말풍선으로 줄을 보내고, 수를 두면 숨기기(null)
    await fromApp(page, { type: "caps", hintBubble: true });
    await page.keyboard.press("Backslash");
    await expect(main).toHaveAttribute("data-mini-hint-where", "bubble");
    await expect(page.locator("[data-mini-hint-card]")).toHaveCount(0);
    await expect
      .poll(async () => (await lastHint())?.lines?.[0]?.style)
      .toBe("title");
    const styles = ((await lastHint())?.lines ?? []).map((l) => l.style);
    expect(styles).toContain("alg");
    expect(styles).toContain("keys");
    await page.keyboard.press("KeyR");
    await expect.poll(async () => (await lastHint())?.lines).toBeNull();

    // 큰 크기는 판정이 없다(말풍선에 그 알림)
    await fromApp(page, { type: "size", n: 5 });
    await expect(main).toHaveAttribute("data-mini-n", "5");
    await fromApp(page, { type: "scramble" });
    await expect(main).toHaveAttribute("data-mini-phase", "ready", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    await page.keyboard.press("Backslash");
    await expect
      .poll(async () => (await lastHint())?.lines?.[0]?.text)
      .toBe("이 크기는 힌트 없음");
  },
);

// ── 공식 연습(상황 반복 연습, docs/47 16-52) ─────────────────────

type PracticeSent = {
  type: string;
  lines?:
    | {
        text: string;
        style: string;
        spans?: { text: string; style: string }[];
      }[]
    | null;
  practice?: string | null;
  practiceCase?: string;
  practiceStages?: { id: string; title: string; group: string }[];
};

const sentLast = (page: Page, type: string) =>
  page.evaluate(
    (t) =>
      (window as unknown as { __toApp: PracticeSent[] }).__toApp
        .filter((m) => m.type === t)
        .at(-1),
    type,
  );

/**
 * 고른 공식(앞 돌리기 포함, `data-mini-practice-follow-tokens`)을 「표기」 배치 키로 한 수씩, 통과할 때까지 친다
 * (PLL처럼 끝 윗면 돌리기 전에 통과할 수 있다)
 */
async function playFollowUntilPass(page: Page) {
  const main = page.locator("main[data-mini]");
  const tokens = (
    (await main.getAttribute("data-mini-practice-follow-tokens")) as string
  ).split(" ");
  for (const t of tokens) {
    for (const k of tokenKeys(t)) await page.keyboard.press(k);
    if ((await main.getAttribute("data-mini-practice-phase")) === "passed")
      return;
  }
  await expect(main).toHaveAttribute("data-mini-practice-phase", "passed");
}

/** 첫 낱말과 다른 면의 키(틀린 수) */
const wrongKey = (first: string) => (first.startsWith("D") ? "KeyB" : "KeyD");

test(
  "공식 연습(상황 반복): 작은 앱 창은 말풍선에 「단계 · 상황」, F2 공식 목록에서 고른 공식을 친 데까지 표시, 통과 알림, 섞기는 같은 상황, Esc는 목록 → 연습 끝내기",
  { tag: "@only-desktop" },
  async ({ page }, _info) => {
    await fakeApp(page);
    await fixSeed(page, 20261110);
    await page.setViewportSize({ width: 96, height: 96 });
    await installClock(page);
    await page.goto("/cube/mini");
    const main = page.locator("main[data-mini]");
    await expect(main).toHaveAttribute("data-input-ready", "", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    await pauseClock(page);
    await fromApp(page, { type: "focus", focused: true });
    await fromApp(page, { type: "caps", hintBubble: true });

    // 메뉴에 보일 단계를 앱에 알린다(사이트 연습 단계 13개 + 나머지 해법 단계 27개, 코너 먼저 둘·ZZ(COLL·EPLL) COLL 포함)
    await expect
      .poll(async () => (await sentLast(page, "state"))?.practiceStages?.length)
      .toBe(40);
    expect((await sentLast(page, "state"))?.practice).toBeNull();

    // 메뉴 「공식 연습 ▸ CFOP ▸ PLL ▸ T 퍼뮤」(상황 하나)
    await fromApp(page, { type: "practice", stage: "pll", case: "pll-t" });
    await expect(main).toHaveAttribute("data-mini-practice", "pll");
    await expect(main).toHaveAttribute("data-mini-practice-pick", "pll-t");
    await expect(main).toHaveAttribute("data-mini-practice-where", "bubble");
    await expect
      .poll(async () => {
        const s = await sentLast(page, "state");
        return [s?.practice, s?.practiceCase];
      })
      .toEqual(["pll", "pll-t"]);
    // 말풍선 첫 줄은 「단계 · 상황」, 공식을 고르기 전에는 공식 줄이 없다
    await expect
      .poll(async () => (await sentLast(page, "hint"))?.lines?.[0]?.text)
      .toBe("PLL\xa0· T 퍼뮤");
    const lines = (await sentLast(page, "hint"))?.lines ?? [];
    expect(lines.map((l) => l.style)).toEqual(["title"]);
    await expect(page.locator("[data-mini-practice-card]")).toHaveCount(0);

    // F2: 공식 목록. 줄을 누르면 그 공식을 고르고, 말풍선에 공식이 다음 수 밑줄(now)부터
    await page.keyboard.press("F2");
    await expect(main).toHaveAttribute("data-mini-practice-algs", "open");
    // 96pt 창: 목록 머리(상황 이름)는 자르지 않는다. 머리와 목록이 한 칸에서 함께 굴러간다(docs/47 16-88)
    expect(await clippedLines(page.locator("[data-mini-algs] h2"))).toBe(false);
    await page.locator('[data-mini-alg="0"]').click();
    await expect(main).toHaveAttribute("data-mini-practice-follow", "0");
    await expect(main).toHaveAttribute("data-mini-practice-progress", "0:on");
    await expect
      .poll(
        async () =>
          (await sentLast(page, "hint"))?.lines?.find((l) => l.style === "alg")
            ?.spans?.[0]?.style,
      )
      .toBe("now");
    const tokens = (await main.getAttribute(
      "data-mini-practice-follow-tokens",
    )) as string;
    const first = tokens.split(" ")[0] as string;

    // 틀린 수도 막지 않고 큐브에 넣는다. 그 수는 빨강(wrong), 되돌리기(Backspace)로 다시 제 길
    await page.keyboard.press(wrongKey(first));
    await expect(main).toHaveAttribute("data-mini-practice-progress", "0:off");
    await expect
      .poll(
        async () =>
          (await sentLast(page, "hint"))?.lines?.find((l) => l.style === "alg")
            ?.spans?.[0]?.style,
      )
      .toBe("wrong");
    await page.keyboard.press("Backspace");
    await expect(main).toHaveAttribute("data-mini-practice-progress", "0:on");

    // 공식대로 치면 통과: 말풍선 「통과 · 시간 · 수」
    await page.clock.fastForward(300);
    await playFollowUntilPass(page);
    await expect(main).toHaveAttribute("data-mini-practice-passes", "1");
    await expect
      .poll(
        async () =>
          (await sentLast(page, "hint"))?.lines?.find((l) => l.style === "ok")
            ?.text,
      )
      .toMatch(/^통과 · \d+\.\d\d초 · \d+수$/);

    // 연습은 맞추기 기록에 남지 않는다
    expect(
      (await page.evaluate(() => localStorage.getItem("cube.mini.v1"))) ?? "",
    ).not.toContain('"ms"');

    // 섞기 키(Enter): 같은 상황을 새로 만든다. 고른 공식은 남는다
    await page.keyboard.press("Enter");
    await expect(main).toHaveAttribute("data-mini-practice-phase", "play");
    await expect(main).toHaveAttribute("data-mini-practice-case", "pll-t");
    await expect(main).toHaveAttribute("data-mini-practice-follow", "0");
    await expect(main).toHaveAttribute("data-mini-practice-progress", "0:on");

    // 맞추기 키(Shift+Enter): 그 상황을 맞춘 모양으로(통과로 치지 않는다)
    await page.keyboard.press("Shift+Enter");
    await expect(main).toHaveAttribute("data-mini-practice-phase", "shown");
    await expect(main).toHaveAttribute("data-mini-practice-passes", "1");

    // 포커스를 잃으면 말풍선을 숨긴다(다른 앱을 쓰는 동안 화면에 남지 않게)
    await fromApp(page, { type: "focus", focused: false });
    await expect
      .poll(async () => (await sentLast(page, "hint"))?.lines)
      .toBeNull();
    await fromApp(page, { type: "focus", focused: true });

    // Esc는 공식 목록을 먼저 닫고, 다시 누르면 연습 끝내기
    await page.keyboard.press("Escape");
    await expect(main).not.toHaveAttribute("data-mini-practice-algs", /.+/);
    await expect(main).toHaveAttribute("data-mini-practice", "pll");
    await page.keyboard.press("Escape");
    await expect(main).not.toHaveAttribute("data-mini-practice", /.+/);
    await expect
      .poll(async () => (await sentLast(page, "hint"))?.lines)
      .toBeNull();
    await expect
      .poll(async () => (await sentLast(page, "state"))?.practice)
      .toBeNull();
  },
);

test("공식 연습: 메뉴는 지금 큐브 크기의 단계만, 연습 큐브도 그 크기(2×2 윗면), 크기를 바꾸면 연습이 끝나고 메뉴가 바뀐다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  await fakeApp(page);
  await fixSeed(page, 20261201);
  await page.setViewportSize({ width: 96, height: 96 });
  await installClock(page);
  await page.goto("/cube/mini");
  const main = page.locator("main[data-mini]");
  await expect(main).toHaveAttribute("data-input-ready", "", {
    timeout: SCRAMBLE_TIMEOUT,
  });
  await pauseClock(page);
  await fromApp(page, { type: "focus", focused: true });
  await fromApp(page, { type: "caps", hintBubble: true });
  const menuIds = async () =>
    (await sentLast(page, "state"))?.practiceStages?.map((s) => s.id);

  await fromApp(page, { type: "size", n: 2 });
  await expect(main).toHaveAttribute("data-mini-n", "2");
  await expect
    .poll(menuIds)
    .toEqual([
      "222-top-face",
      "222-top-layer",
      "222-from333-place",
      "222-from333-twist",
      "ortega-oll",
      "ortega-pbl",
    ]);

  await fromApp(page, { type: "practice", stage: "222-top-face" });
  await expect(main).toHaveAttribute("data-mini-practice", "222-top-face");
  await expect(main).toHaveAttribute("data-mini-cube-n", "2");
  // 「모든 상황 섞어서」: 그 단계 상황 하나를 2×2로 만들고, 고른 공식을 치면 통과
  await expect(main).toHaveAttribute("data-mini-practice-pick", "mixed");
  await expect
    .poll(async () => (await sentLast(page, "hint"))?.lines?.[0]?.text)
    .toMatch(/^윗면\xa0· \S/);
  await page.keyboard.press("F2");
  await page.locator('[data-mini-alg="0"]').click();
  await expect(main).toHaveAttribute("data-mini-practice-follow", "0");
  await playFollowUntilPass(page);
  await expect(main).toHaveAttribute("data-mini-practice-passes", "1");

  // 고르기 창을 열어 둔 채 크기를 바꾸면 그 크기의 단계로 새로 그린다(옛 크기 단계가 남지 않는다)
  await page.keyboard.press("F3");
  const options = page.locator("[data-mini-picker-select] option");
  await expect(options.first()).toHaveAttribute("value", "222-top-face");
  await fromApp(page, { type: "size", n: 4 });
  await expect(options.first()).toHaveAttribute("value", "444-edge-pairs");
  await expect(
    page.locator('[data-mini-picker-grid="444-edge-pairs"]'),
  ).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-mini-picker]")).toHaveCount(0);
  await fromApp(page, { type: "size", n: 2 });
  await expect(main).toHaveAttribute("data-mini-n", "2");

  await fromApp(page, { type: "size", n: 4 });
  await expect(main).toHaveAttribute("data-mini-n", "4");
  await expect(main).not.toHaveAttribute("data-mini-practice", /.+/);
  await expect(main).toHaveAttribute("data-mini-cube-n", "4");
  await expect
    .poll(menuIds)
    .toEqual([
      "444-edge-pairs",
      "parity-4x4",
      "yau-cross3",
      "yau-side",
      "yau-last",
    ]);
});

test(
  "공식 연습(상황 반복): 큰 창은 창 안에, 구석 메뉴 「공식 연습 ▸ 연습할 상황 고르기…」로 단계와 상황 카드를 고르고, 섞어서는 다음 상황이 앞과 다르고, 공식 목록·통과·맞춘 모양·연습 끝내기",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await fixSeed(page, 20261110);
    await page.setViewportSize({ width: 360, height: 360 });
    await installClock(page);
    await page.goto("/cube/mini");
    const main = page.locator("main[data-mini]");
    await expect(main).toHaveAttribute("data-input-ready", "", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    await pauseClock(page);
    const menu = page.locator("[data-mini-menu]");
    await menu.click();
    await page.locator('[data-mini-item="practice"]').click();
    // 연습 밖에서는 공식 목록·연습 끝내기를 누를 수 없다
    await expect(page.locator("[data-mini-practice-algs-item]")).toBeDisabled();
    await expect(page.locator("[data-mini-practice-stop]")).toBeDisabled();
    // 「공식 연습」 아래는 고르기 창을 여는 항목 하나와 공식 목록·연습 끝내기뿐(단계·상황 하위 메뉴가 없다)
    await expect(page.locator("[data-mini-practice-menu] button")).toHaveCount(
      3,
    );
    await page.locator("[data-mini-practice-picker-item]").click();
    // 고르기 창: 왼쪽 단계를 누르면 오른쪽에 「모든 상황 섞어서」와 그 단계 상황 카드
    const picker = page.locator("[data-mini-picker]");
    await expect(picker.locator("h1")).toHaveText("연습할 상황 고르기");
    await picker.locator('[data-mini-picker-stage="beginner-second"]').click();
    const cases = picker.locator(
      '[data-mini-picker-grid="beginner-second"] [data-mini-picker-card]',
    );
    await expect(cases.first()).toHaveText("모든 상황 섞어서");
    const caseCount = await page.evaluate(
      () =>
        document.querySelectorAll(
          '[data-mini-picker-grid="beginner-second"] [data-mini-picker-picture]',
        ).length,
    );
    // 카드마다 그림(섞어서 카드는 앞 상황 넷까지, 2층은 상황이 셋)
    expect(await cases.count()).toBe(4);
    expect(caseCount).toBe(3 + 3);
    await shot(page, "mini-drill-menu", info.project.name);
    await cases.first().click();
    await expect(picker).toHaveCount(0);
    await expect(main).toHaveAttribute("data-mini-practice", "beginner-second");
    await expect(main).toHaveAttribute("data-mini-practice-pick", "mixed");
    await expect(main).toHaveAttribute("data-mini-practice-where", "inline");
    const card = page.locator("[data-mini-practice-card]");
    await expect(card).toHaveAttribute("data-mini-practice-card", "full");
    await expect(card.locator("[data-mini-practice-name]")).toHaveText(
      /^2층\xa0· \S/,
    );
    await expect(card.locator("[data-mini-practice-tokens]")).toHaveCount(0);
    await shot(page, "mini-drill-start", info.project.name);

    // 섞어서: 수를 둔 뒤 섞기 키를 누르면 앞 상황과 다른 상황
    for (let i = 0; i < 3; i++) {
      const before = (await main.getAttribute(
        "data-mini-practice-case",
      )) as string;
      await page.keyboard.press("KeyR");
      await page.keyboard.press("Enter");
      await expect(main).not.toHaveAttribute("data-mini-practice-case", before);
    }

    // 메뉴 「공식 목록」: 줄마다 공식과 수 개수, 고르면 노란 막대(aria-pressed)와 창 안에 공식
    await menu.click();
    await page.locator("[data-mini-practice-algs-item]").click();
    await expect(main).toHaveAttribute("data-mini-practice-algs", "open");
    const rows = page.locator("[data-mini-alg]");
    await expect(rows.first()).toContainText(/\d+수$/);
    await rows.first().click();
    await expect(rows.first()).toHaveAttribute("aria-pressed", "true");
    await expect(card.locator('[data-token-state="now"]')).toHaveCount(1);
    await shot(page, "mini-drill-algs", info.project.name);

    // 틀린 수: 그 수는 빨강(막지 않는다)
    const first = (
      (await main.getAttribute("data-mini-practice-follow-tokens")) as string
    ).split(" ")[0] as string;
    await page.keyboard.press(wrongKey(first));
    await expect(card.locator('[data-token-state="wrong"]')).toHaveCount(1);
    await shot(page, "mini-drill-wrong", info.project.name);
    await page.keyboard.press("Backspace");
    await expect(card.locator('[data-token-state="now"]')).toHaveCount(1);

    // 통과: 창 안에 「통과 · 시간 · 수」, 공식 낱말은 모두 초록
    await page.clock.fastForward(1200);
    await playFollowUntilPass(page);
    await expect(card.locator("[data-mini-practice-pass]")).toHaveText(
      /^통과 · \d+\.\d\d초 · \d+수$/,
    );
    await expect(card.locator('[data-token-state="next"]')).toHaveCount(0);
    await shot(page, "mini-drill-passed", info.project.name);

    // 같은 줄을 다시 누르면 고른 공식을 끈다
    await rows.first().click();
    await expect(main).not.toHaveAttribute("data-mini-practice-follow", /.+/);
    // F2로 목록을 닫는다
    await page.keyboard.press("F2");
    await expect(main).not.toHaveAttribute("data-mini-practice-algs", /.+/);

    // 메뉴 「맞춘 상태로」: 그 상황을 맞춘 모양으로(연습은 그대로)
    await page.keyboard.press("Enter");
    await menu.click();
    await page.locator('[data-mini-item="reset"]').click();
    await expect(main).toHaveAttribute("data-mini-practice-phase", "shown");
    await expect(main).toHaveAttribute("data-mini-practice", "beginner-second");

    // 상황 하나 고르기: F3으로 고르기 창(지금 단계·「섞어서」가 골라져 있다), 화살표로 옮겨 Enter. 섞기 키를 눌러도 같은 상황
    await page.keyboard.press("F3");
    await expect(cases.first()).toHaveAttribute("aria-current", "true");
    await expect(cases.first()).toBeFocused();
    const caseId = (await cases
      .nth(1)
      .getAttribute("data-mini-picker-card")) as string;
    await page.keyboard.press("ArrowRight");
    await expect(cases.nth(1)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(picker).toHaveCount(0);
    await expect(main).toHaveAttribute("data-mini-practice-pick", caseId);
    await page.keyboard.press("Enter");
    await expect(main).toHaveAttribute("data-mini-practice-case", caseId);
    await expect(main).toHaveAttribute("data-mini-practice-phase", "play");

    // 고르기 창 아래 띠 「시작 위치를 무작위로」(docs/47 16-84): 처음엔 꺼짐, 누르면 켜지고 기억한다(Cubie와 같은 칸)
    await page.keyboard.press("F3");
    const random = picker.locator("[data-mini-picker-random]");
    await expect(random).toHaveAttribute("role", "switch");
    await expect(random).toHaveAttribute("aria-checked", "false");
    await random.click();
    await expect(random).toHaveAttribute("aria-checked", "true");
    // 마우스로 누르면 초점은 고른 상황 카드로 돌아간다(Esc·화살표·Enter가 고르기 창에 닿게)
    await expect(
      picker.locator('[data-mini-picker-card][aria-current="true"]'),
    ).toBeFocused();
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("cube.mini.v1") ?? "{}").drillRandom,
      ),
    ).toBe(true);
    await shot(page, "mini-picker-random", info.project.name);
    await page.keyboard.press("Escape");
    await expect(picker).toHaveCount(0);
    await page.keyboard.press("F3");
    await expect(random).toHaveAttribute("aria-checked", "true");
    // 키보드: Tab으로 스위치에 가서 Space로 누르면 초점이 스위치에 남아 다시 누를 수 있다(마우스로 누를 때만 카드로)
    await page.keyboard.press("Tab");
    await expect(random).toBeFocused();
    await page.keyboard.press("Space");
    await expect(random).toHaveAttribute("aria-checked", "false");
    await expect(random).toBeFocused();
    await page.keyboard.press("Space");
    await expect(random).toHaveAttribute("aria-checked", "true");
    await expect(random).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(picker).toHaveCount(0);

    // 메뉴 「연습 끝내기」: 맞추던 판으로, 기록은 없다
    await menu.click();
    await page.locator("[data-mini-practice-stop]").click();
    await expect(main).not.toHaveAttribute("data-mini-practice", /.+/);
    await expect(card).toHaveCount(0);
    expect(
      (await page.evaluate(() => localStorage.getItem("cube.mini.v1"))) ?? "",
    ).not.toContain('"ms"');
  },
);

test(
  "연습할 상황 고르기: 96pt 창에서는 단계 고르기 상자와 한 줄 카드로, 머리·카드가 잘리거나 겹치지 않고 세로로 굴러가며, 카드를 누르면 그 상황 연습, Esc는 닫기",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await page.setViewportSize({ width: 96, height: 96 });
    await installClock(page);
    await page.goto("/cube/mini");
    const main = page.locator("main[data-mini]");
    await expect(main).toHaveAttribute("data-input-ready", "", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    await pauseClock(page);
    await page.keyboard.press("F3");
    const picker = page.locator("[data-mini-picker]");
    await expect(picker).toBeVisible();
    // 좁은 창: 단계 목록 대신 고르기 상자
    await expect(picker.locator("[data-mini-picker-stages]")).toBeHidden();
    const select = picker.locator("[data-mini-picker-select]");
    await expect(select).toBeVisible();
    await select.selectOption("oll");
    const cards = picker.locator('[data-mini-picker-grid="oll"] > li');
    // 「모든 상황 섞어서」 + OLL 57
    await expect(cards).toHaveCount(58);
    await shot(page, "mini-picker-96", info.project.name);

    const box = async (sel: string) =>
      (await picker.locator(sel).first().boundingBox()) as {
        x: number;
        y: number;
        width: number;
        height: number;
      };
    // 머리: 제목은 한 줄, 제목과 닫기 단추가 창 안에서 겹치지 않는다
    const title = await box("h1");
    const close = await box("[data-mini-picker-close]");
    expect(title.x).toBeGreaterThanOrEqual(0);
    expect(close.x + close.width).toBeLessThanOrEqual(96);
    expect(title.x + title.width).toBeLessThanOrEqual(close.x);
    expect(title.height).toBeLessThanOrEqual(16);
    // 첫 카드 그림은 굴리지 않은 처음 화면 안에 다 보인다
    const firstPicture = await box(
      '[data-mini-picker-grid="oll"] [data-index="0"] > span:first-child',
    );
    expect(firstPicture.y).toBeGreaterThanOrEqual(title.y + title.height);
    expect(firstPicture.y + firstPicture.height).toBeLessThanOrEqual(96);
    expect(firstPicture.height).toBeGreaterThanOrEqual(36);
    // 겹창 바탕은 불투명하다(뒤 큐브가 비치지 않는다)
    expect(
      await picker.evaluate((el) => getComputedStyle(el).backgroundColor),
    ).toMatch(/^(rgb\([^)]*\)|oklch\([^/)]*\)|lab\([^/)]*\))$/);
    // 카드: 한 열, 위아래로 겹치지 않고 창 폭 안, 그림과 이름이 카드 안에
    const rects = await cards.evaluateAll((els) =>
      els.slice(0, 6).map((el) => {
        const r = (el.firstElementChild as HTMLElement).getBoundingClientRect();
        const pic = (
          el.querySelector("button > span:first-child") as HTMLElement
        ).getBoundingClientRect();
        const name = (
          el.querySelector("button > span:last-child") as HTMLElement
        ).getBoundingClientRect();
        return { r, pic, name };
      }),
    );
    for (const [i, { r, pic, name }] of rects.entries()) {
      expect(r.left).toBeGreaterThanOrEqual(0);
      expect(r.right).toBeLessThanOrEqual(96);
      expect(pic.top).toBeGreaterThanOrEqual(r.top);
      expect(name.top).toBeGreaterThanOrEqual(pic.bottom - 0.5);
      expect(name.bottom).toBeLessThanOrEqual(r.bottom + 0.5);
      const next = rects[i + 1];
      if (next) {
        expect(next.r.left).toBe(r.left);
        expect(next.r.top).toBeGreaterThanOrEqual(r.bottom);
      }
    }
    // 세로로 굴러간다: 마지막 카드까지 내려 누르면 그 상황 연습을 시작하고 닫는다
    const last = picker.locator(
      '[data-mini-picker-grid="oll"] [data-mini-picker-card]',
    );
    const lastId = (await last
      .last()
      .getAttribute("data-mini-picker-card")) as string;
    await last.last().scrollIntoViewIfNeeded();
    await shot(page, "mini-picker-96-scrolled", info.project.name);
    await last.last().click();
    await expect(picker).toHaveCount(0);
    await expect(main).toHaveAttribute("data-mini-practice", "oll");
    await expect(main).toHaveAttribute("data-mini-practice-pick", lastId);
    // 다시 열면 지금 단계·상황이 골라져 있고, Esc는 연습을 끝내지 않고 창만 닫는다
    await page.keyboard.press("F3");
    await expect(
      picker.locator(`[data-mini-picker-card="${lastId}"]`),
    ).toHaveAttribute("aria-current", "true");
    await expect(select).toHaveValue("oll");
    await page.keyboard.press("Escape");
    await expect(picker).toHaveCount(0);
    await expect(main).toHaveAttribute("data-mini-practice", "oll");
  },
);

test(
  "연습할 상황 고르기: 큰 창은 왼쪽 단계 목록 · 오른쪽 카드 여러 열, OLL은 윗면 평면도·F2L은 입체 그림",
  {
    tag: "@only-desktop",
  },
  async ({ page }, info) => {
    await page.setViewportSize({ width: 360, height: 360 });
    await installClock(page);
    await page.goto("/cube/mini");
    const main = page.locator("main[data-mini]");
    await expect(main).toHaveAttribute("data-input-ready", "", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    await pauseClock(page);
    await page.keyboard.press("F3");
    const picker = page.locator("[data-mini-picker]");
    await expect(picker.locator("[data-mini-picker-stages]")).toBeVisible();
    await expect(picker.locator("[data-mini-picker-select]")).toBeHidden();
    // 3×3 해법 단계가 모두 왼쪽에(사이트 메뉴 단계와 같은 수)
    await expect(picker.locator("[data-mini-picker-stage]")).toHaveCount(
      await page.evaluate(
        () =>
          document.querySelectorAll("[data-mini-picker-select] option").length,
      ),
    );
    await picker.locator('[data-mini-picker-stage="oll"]').click();
    const oll = picker.locator('[data-mini-picker-grid="oll"]');
    await expect(oll.locator("[data-mini-picker-card]")).toHaveCount(58);
    await expect(
      oll.locator(
        '[data-mini-picker-card="oll-21"] [data-mini-picker-picture]',
      ),
    ).toHaveAttribute("data-mini-picker-picture", "top");
    // 여러 열: 첫 카드 둘이 같은 줄
    const [a, b] = await oll
      .locator("li")
      .evaluateAll((els) =>
        els.slice(0, 2).map((el) => el.getBoundingClientRect().top),
      );
    expect(a).toBe(b);
    await shot(page, "mini-picker-oll", info.project.name);
    await picker.locator('[data-mini-picker-stage="f2l"]').click();
    await expect(
      picker
        .locator('[data-mini-picker-grid="f2l"] [data-mini-picker-picture]')
        .last(),
    ).toHaveAttribute("data-mini-picker-picture", "cube");
    // F2L 이름의 자리 이름(「위-오른쪽」)은 좁은 카드에서도 붙임표 앞뒤로 갈리지 않고, 「·」는 줄 첫머리에 오지 않는다
    // (고정 규칙 3절, docs/47 16-88)
    const f2lNames = picker.locator(
      '[data-mini-picker-grid="f2l"] [data-mini-picker-card] > span:last-child',
    );
    await expect(f2lNames).toHaveCount(42);
    const badSplit: string[] = [];
    for (const name of await f2lNames.all()) {
      const lines = await renderedLines(name);
      if (
        lines.some(
          (l) => l.endsWith("-") || l.startsWith("-") || l.startsWith("·"),
        )
      )
        badSplit.push(lines.join(" / "));
    }
    expect(badSplit).toEqual([]);
    await shot(page, "mini-picker-f2l", info.project.name);
    // ZZ(COLL·EPLL) COLL: 42경우와 섞어서 카드, 코너 블럭만 보이는 가리기라 윗면 평면도(docs/47 16-60)
    await picker.locator('[data-mini-picker-stage="zzc-coll"]').click();
    const coll = picker.locator('[data-mini-picker-grid="zzc-coll"]');
    await expect(coll.locator("[data-mini-picker-card]")).toHaveCount(43);
    await expect(
      coll.locator(
        '[data-mini-picker-card="coll-s1"] [data-mini-picker-picture]',
      ),
    ).toHaveAttribute("data-mini-picker-picture", "top");
    await shot(page, "mini-picker-coll", info.project.name);
  },
);

test(
  "공식 연습 이름 카드와 공식 목록 머리: F2L 이름은 어느 폭에서도 「위- / 뒤」로 갈리거나 「·」로 줄을 시작하지 않는다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await page.setViewportSize({ width: 360, height: 360 });
    await installClock(page);
    await page.goto("/cube/mini");
    const main = page.locator("main[data-mini]");
    await expect(main).toHaveAttribute("data-input-ready", "", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    await pauseClock(page);
    // 붙임표 셋(「위-뒤」·「위-오른쪽」)과 긴 이름(「코너 블럭이 자리에, …」)
    for (const id of ["f2l-4", "f2l-1", "f2l-30"]) {
      await page.keyboard.press("F3");
      const picker = page.locator("[data-mini-picker]");
      await picker.locator('[data-mini-picker-stage="f2l"]').click();
      await picker.locator(`[data-mini-picker-card="${id}"]`).click();
      await expect(picker).toHaveCount(0);
      await expect(main).toHaveAttribute("data-mini-practice-case", id);
      const name = page.locator("[data-mini-practice-name]");
      await expect(name).toContainText("F2L");
      // 상황 이름이 「F2L 35 …」라 단계 이름을 앞에 다시 붙이지 않는다(「F2L · F2L 35 …」 아님)
      expect(((await name.textContent()) ?? "").split("F2L").length - 1).toBe(
        1,
      );
      expect(await nameBreaks(name, everyPixel(120, 320))).toEqual([]);
      // 공식 목록(F2) 머리도 같은 이름
      await page.keyboard.press("F2");
      const head = page.locator("[data-mini-algs] h2");
      await expect(head).toContainText("F2L");
      expect(((await head.textContent()) ?? "").split("F2L").length - 1).toBe(
        1,
      );
      expect(await nameBreaks(head, everyPixel(120, 320))).toEqual([]);
      // 이름 칸에 잘린 줄이 없다(경우 이름 칸은 자르지 않는다, docs/47 16-88)
      expect(await clippedLines(name)).toBe(false);
      expect(await clippedLines(head)).toBe(false);
      if (id === "f2l-30")
        await shot(page, "mini-drill-f2l-name", info.project.name);
      await page.keyboard.press("F2");
      await expect(page.locator("[data-mini-algs]")).toHaveCount(0);
    }
    // 가장 작은 창(96pt)에서도 공식 목록 머리의 긴 이름을 자르지 않고, 머리와 목록이 함께 굴러간다
    await page.setViewportSize({ width: 96, height: 96 });
    await page.keyboard.press("F2");
    const head = page.locator("[data-mini-algs] h2");
    await expect(head).toContainText("F2L 35");
    expect(await clippedLines(head)).toBe(false);
    expect(await clippedLines(page.locator("[data-mini-practice-name]"))).toBe(
      false,
    );
    const scroll = page.locator("[data-mini-algs-scroll]");
    expect(
      await scroll.evaluate((el) => el.scrollHeight > el.clientHeight),
    ).toBe(true);
    await shot(page, "mini-algs-96-f2l", info.project.name);
    await scroll.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await shot(page, "mini-algs-96-f2l-scrolled", info.project.name);
  },
);

/** 공식 낱말 하나 → 「표기」 배치 키(넓게 w·소문자는 Alt, '는 Shift, 2는 두 번) */
function tokenKeys(token: string): string[] {
  const m = /^([RLUDFBMESxyzrludfb])(w)?(2|')?$/.exec(token);
  if (!m) throw new Error(`표기 키로 못 치는 낱말: ${token}`);
  const face = m[1] as string;
  const wide = m[2] === "w" || /^[rludfb]$/.test(face);
  const code = `Key${face.toUpperCase()}`;
  const mods = `${wide ? "Alt+" : ""}${m[3] === "'" ? "Shift+" : ""}`;
  return m[3] === "2"
    ? [`${mods}${code}`, `${mods}${code}`]
    : [`${mods}${code}`];
}

test(
  "맞춘 상태로·상황 놓기: Shift+Enter는 맞추던 판을 기록 없이 끝내고, 상황 놓기는 3×3 그 모양으로 두며 힌트 키로 공식·키캡을 펼치고, 맞춰도 기록이 없다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await page.setViewportSize({ width: 360, height: 360 });
    await installClock(page);
    await page.goto("/cube/mini");
    const main = page.locator("main[data-mini]");
    await expect(main).toHaveAttribute("data-input-ready", "", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    await pauseClock(page);
    const menu = page.locator("[data-mini-menu]");
    // 4×4에서 섞고 한 수 둔 뒤 맞춘 상태로(Shift+Enter): 묻지 않고 맞춘 큐브, 기록 없음
    await menu.click();
    await page.locator('[data-mini-size="4"]').click();
    await expect(main).toHaveAttribute("data-mini-n", "4");
    await menu.click();
    await page.keyboard.press("Enter");
    await expect(main).toHaveAttribute("data-mini-phase", "ready", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    await page.keyboard.press("KeyR");
    await expect(main).toHaveAttribute("data-mini-phase", "solving");
    await page.keyboard.press("Shift+Enter");
    await expect(main).toHaveAttribute("data-mini-phase", "free");
    await expect(main).toHaveAttribute("data-mini-solved", "");
    await expect(main).toHaveAttribute("data-mini-moves", "0");

    // 상황 놓기: 구석 메뉴 → PLL → T 퍼뮤. 3×3으로 바뀌고 그 상황 이름만 보인다(공식은 접혀 있다)
    await menu.click();
    await page.locator('[data-mini-item="place"]').click();
    await page.locator('[data-mini-place-set="pll"]').click();
    await page.locator('[data-mini-place-case="pll-t"]').click();
    await expect(main).toHaveAttribute("data-mini-n", "3");
    await expect(main).toHaveAttribute("data-mini-placed", "pll:pll-t");
    await expect(main).not.toHaveAttribute("data-mini-solved", "");
    await expect(main).toHaveAttribute("data-mini-phase", "free");
    const card = page.locator("[data-mini-place-card]");
    await expect(card.locator("[data-mini-place-name]")).toHaveText(
      "PLL\xa0· T 퍼뮤",
    );
    await expect(card.locator("[data-mini-place-tokens]")).toHaveCount(0);

    // 힌트 키(\): 공식 낱말과 그 아래 키캡
    await page.keyboard.press("Backslash");
    const alg = (await main.getAttribute("data-mini-place-alg")) as string;
    expect(alg.length).toBeGreaterThan(0);
    const tokens = card.locator("[data-mini-place-tokens] li");
    await expect(tokens).toHaveCount(alg.split(" ").length);
    await expect(tokens.first().locator("kbd")).not.toHaveCount(0);
    await shot(page, "mini-place-revealed", info.project.name);

    // 공식대로 돌리고 윗면만 맞춰 큐브를 다 맞춰도 기록이 생기지 않는다(채점·시간 없음)
    for (const t of alg.split(" "))
      for (const k of tokenKeys(t)) await page.keyboard.press(k);
    for (let i = 0; i < 4; i++) {
      if ((await main.getAttribute("data-mini-solved")) !== null) break;
      await page.keyboard.press("KeyU");
    }
    await expect(main).toHaveAttribute("data-mini-solved", "");
    await expect(main).toHaveAttribute("data-mini-phase", "free");
    await expect(page.locator("[data-mini-cheer]")).toHaveCount(0);

    // 같은 상황을 다시 고르면 처음부터(구석 메뉴는 펼쳐 둔 「상황 놓기」와 놓은 묶음을 펼친 채 연다)
    await menu.click();
    await expect(
      page.locator('[data-mini-place-case="pll-t"]'),
    ).toHaveAttribute("aria-pressed", "true");
    await page.locator('[data-mini-place-case="pll-t"]').click();
    await expect(main).not.toHaveAttribute("data-mini-solved", "");
    await expect(main).toHaveAttribute("data-mini-placed", "pll:pll-t");

    // 맞춘 상태로(메뉴)는 놓은 상황도 끝낸다
    await menu.click();
    await page.locator('[data-mini-item="reset"]').click();
    await expect(main).not.toHaveAttribute("data-mini-placed", /.+/);
    await expect(main).toHaveAttribute("data-mini-solved", "");

    // 3×3·4×4 모두 기록이 없다(미니 기록 `cube.mini.v1`의 크기별 목록)
    const counts = await page.evaluate(() => {
      const book = JSON.parse(localStorage.getItem("cube.mini.v1") ?? "{}");
      const records = (book.records ?? {}) as Record<string, unknown[]>;
      return [records["3"]?.length ?? 0, records["4"]?.length ?? 0];
    });
    expect(counts).toEqual([0, 0]);
  },
);

test("상황 놓기는 사용자 크기를 바꾸지 않는다: 4×4에서 놓으면 3×3 판을 잠시 들고, 섞기·맞춘 상태로·껐다 켜기는 4×4로 돌아오며 크기 고르기만 새 크기를 남긴다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 360 });
  await installClock(page);
  await page.goto("/cube/mini");
  const main = page.locator("main[data-mini]");
  await expect(main).toHaveAttribute("data-input-ready", "", {
    timeout: SCRAMBLE_TIMEOUT,
  });
  await pauseClock(page);
  const menu = page.locator("[data-mini-menu]");
  /** 미니 기록 `cube.mini.v1`에 남은 사용자 크기 */
  const savedN = () =>
    page.evaluate(
      () => JSON.parse(localStorage.getItem("cube.mini.v1") ?? "{}").n,
    );
  const pickSize = async (n: number) => {
    await menu.click();
    await page.locator(`[data-mini-size="${n}"]`).click();
    await expect(main).toHaveAttribute("data-mini-n", `${n}`);
    await menu.click();
  };
  const placeT = async () => {
    // 구석 메뉴는 펼쳐 둔 「상황 놓기」와 놓은 묶음을 펼친 채 열 수 있다: 닫힌 것만 연다
    await menu.click();
    await expect(page.locator('[data-mini-item="place"]')).toBeVisible();
    const set = page.locator('[data-mini-place-set="pll"]');
    const pick = page.locator('[data-mini-place-case="pll-t"]');
    if ((await set.count()) === 0)
      await page.locator('[data-mini-item="place"]').click();
    if ((await pick.count()) === 0) await set.click();
    await pick.click();
    await expect(main).toHaveAttribute("data-mini-placed", "pll:pll-t");
    await expect(main).toHaveAttribute("data-mini-n", "3");
  };

  await pickSize(4);
  expect(await savedN()).toBe(4);

  // 놓는 동안은 3×3이지만 저장된 크기는 4, 다른 상황을 골라도 그대로
  await placeT();
  expect(await savedN()).toBe(4);
  await placeT();
  expect(await savedN()).toBe(4);

  // 섞기(Enter): 놓기가 끝나고 4×4를 섞는다
  await page.keyboard.press("Enter");
  await expect(main).toHaveAttribute("data-mini-n", "4");
  await expect(main).toHaveAttribute("data-mini-phase", "ready", {
    timeout: SCRAMBLE_TIMEOUT,
  });
  await expect(main).not.toHaveAttribute("data-mini-placed", /.+/);

  // 맞춘 상태로(Shift+Enter): 맞춘 4×4
  await placeT();
  await page.keyboard.press("Shift+Enter");
  await expect(main).toHaveAttribute("data-mini-n", "4");
  await expect(main).toHaveAttribute("data-mini-solved", "");
  await expect(main).not.toHaveAttribute("data-mini-placed", /.+/);

  // 크기 고르기로 끝내면 고른 크기가 새 사용자 크기(지금과 같은 3×3을 골라도 놓은 상황은 끝난다)
  await placeT();
  await pickSize(3);
  await expect(main).not.toHaveAttribute("data-mini-placed", /.+/);
  await expect(main).toHaveAttribute("data-mini-solved", "");
  expect(await savedN()).toBe(3);
  await pickSize(4);

  // 놓은 채 껐다 켜면 4×4
  await placeT();
  await page.clock.resume();
  await page.reload();
  await expect(main).toHaveAttribute("data-mini-n", "4");
  await expect(main).not.toHaveAttribute("data-mini-placed", /.+/);
  expect(await savedN()).toBe(4);
});

test(
  "섞기 연출: 3×3은 섞기 수를 하나씩 빠르게 돌리고, 키를 누르면 바로 끝내 그 수를 넣는다. 7×7은 0.5초 짧은 연출",
  { tag: ["@3d", "@only-desktop"] },
  async ({ page }, info) => {
    // 키보드 조작은 데스크톱만
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.setViewportSize({ width: 200, height: 200 });
    await installClock(page);
    await fakeApp(page);
    await lowQuality(page);
    await page.goto("/cube/mini");
    const main = page.locator("main[data-mini]");
    // 시계를 멈추기 전에 보이는 첫 장까지(멈춘 뒤에는 첫 장 확인이 돌지 않는다)
    await sceneDrawn(page.locator("[data-cube-canvas]"));
    await expect(main).toHaveAttribute("data-input-ready", "", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    await pauseClock(page);
    await fromApp(page, { type: "focus", focused: true });
    const showing = async () =>
      (await main.getAttribute("data-scramble-show")) === "on";

    // 하나씩 빠르게: 3×3 섞기(약 20수)는 1초 안팎이면 끝난다
    await page.keyboard.press("Enter");
    await expect(main).toHaveAttribute("data-scramble-show", "on", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    await expect(main).toHaveAttribute("data-mini-phase", "ready");
    await page.clock.fastForward(400);
    await expect(main).toHaveAttribute("data-scramble-show", "on");
    await shot(page, "mini-scramble-moves", info.project.name);
    // 연출이 도는 동안은 거울이 나타나지 않는다(거울 페이드·카메라 이동이 연출과 겹치지 않게). 끝난 뒤에 나타난다
    const mirrorShown = async () =>
      (await main.getAttribute("data-mini-mirror-shown")) !== null;
    await fastForwardUntil(
      page,
      async () => {
        const on = await showing();
        if (on) expect(await mirrorShown()).toBe(false);
        return !on;
      },
      { step: 100 },
    );
    await expect(main).toHaveAttribute("data-mini-mirror-shown", "");
    await shot(page, "mini-scramble-moves-done", info.project.name);

    // 연출 중 키: 바로 섞인 모양으로 두고 그 수부터 잰다
    await page.keyboard.press("Enter");
    await expect(main).toHaveAttribute("data-scramble-show", "on", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    const keys = inverseKeys(
      (await main.getAttribute("data-mini-scramble")) ?? "",
    );
    await page.keyboard.press(keys[0] as string);
    await expect(main).not.toHaveAttribute("data-scramble-show", /on/);
    await expect(main).toHaveAttribute("data-mini-phase", "solving");
    for (const k of keys.slice(1)) await page.keyboard.press(k);
    await expect(main).toHaveAttribute("data-mini-phase", "done");

    // 짧은 연출: 6×6·7×7은 크기와 상관없이 0.5초
    await fromApp(page, { type: "size", n: 7 });
    await expect(main).toHaveAttribute("data-mini-n", "7");
    // 새 장면은 시계를 감으며 보이는 첫 장까지 기다린다
    await cubeDrawnPaused(
      page,
      page.locator("[data-cube-canvas][data-cube-ready]"),
    );
    await page.keyboard.press("Enter");
    await expect(main).toHaveAttribute("data-scramble-show", "on", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    await page.clock.fastForward(200);
    await shot(page, "mini-scramble-spin", info.project.name);
    await page.clock.fastForward(200);
    expect(await showing()).toBe(true);
    expect(await mirrorShown()).toBe(false);
    await fastForwardUntil(
      page,
      async () => {
        const on = await showing();
        if (on) expect(await mirrorShown()).toBe(false);
        return !on;
      },
      { step: 100 },
    );
    await expect(main).toHaveAttribute("data-mini-mirror-shown", "");
  },
);
