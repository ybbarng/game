import { installClock, pauseClock } from "./cube";
import {
  expect,
  fastForwardUntil,
  type Locator,
  type Page,
  realFrames,
  SAVE_SCREENSHOTS,
  test,
} from "./test";

// 대기 그림·정지 그림 요청을 page.route로 실패시킨다. 서비스 워커(sw.js)가 도중에 페이지를 맡으면(clients.claim) 그 뒤의
// 요청은 page.route를 거치지 않고 받아진다. 기록을 읽어 내 티어로 바뀌는 때가 부하로 늦어지면 막은 대기 그림이 그대로
// 떠서 로딩 표시가 뜰 일이 없었다(2026-11-17 PR #301 CI, 이 맥에서 40번에 한두 번). cube-home.spec.ts 등과 같이 막는다
test.use({ serviceWorkers: "block" });

/**
 * 3D 티어 엠블럼(티어 화면 `/cube/tiers`의 진열, docs/47 14-7). 내 티어 칸은 살아 있는 3D로 천천히 흔들리고, 사다리 칸은
 * 미리 찍은 그림을 넘기다가 누르면 그 칸이 3D가 된다(한 번에 3D는 많아야 둘). 헤드리스는 SDR이라 보석은 번짐(bloom)
 * 길로 그린다. 실제 HDR 밝기와 120Hz 끊김은 사람이 본다. 화면 배치(휴대폰·PC, 잠김 표시, 다음 티어)는 3D를 끄고
 * `cube-tiers.spec.ts`가 본다.
 */

/** 3×3 혼자 맞추기 기록 5판을 넣는다(Ao5 = 가운데 셋 평균). 기본 13.40초 = 다이아몬드 IV */
async function seed(page: Page, ms = [13_000, 13_400, 13_800, 12_000, 20_000]) {
  await page.addInitScript((times) => {
    localStorage.setItem(
      "cube.records.v1",
      JSON.stringify({
        "solo-3": times.map((t, i) => ({
          at: 1_700_000_000_000 - i * 60_000,
          no: 5 - i,
          n: 3,
          mode: "solo",
          ms: t,
          penalty: 0,
          moves: 55,
          scramble: "R U R' U'",
          inputs: ["keyboard"],
          inspection: true,
        })),
      }),
    );
  }, ms);
}
/** 다섯 판이 모두 `ms`인 기록(Ao5 = ms) */
const flat = (ms: number) => [ms, ms, ms, ms, ms];

async function shot(page: Page, name: string): Promise<void> {
  if (!SAVE_SCREENSHOTS) return;
  await page.screenshot({
    path: `test-results/screens/cube-emblem3d-${name}.png`,
    fullPage: true,
  });
}

/** 다음 화면 그리기를 몇 번 기다린다(그 사이 엠블럼이 그리면 장 수가 는다) */
async function someFrames(page: Page): Promise<void> {
  await page.evaluate(async () => {
    for (let i = 0; i < 4; i++)
      await new Promise((r) => requestAnimationFrame(() => r(null)));
  });
}

/**
 * 느린 기기(GPU 없는 CI의 소프트웨어 그리기)에서도 흔들기를 그만두지 않게 한다(시험 고리, 제품에서는 없다). 흔들기를
 * 그만두는 판단 자체는 단위 시험 `quality.test.ts`가 본다
 */
async function keepSway(page: Page): Promise<void> {
  await page.addInitScript(() => {
    (window as { __emblem3dKeepSway?: boolean }).__emblem3dKeepSway = true;
  });
}

/**
 * 멈춘 시계(`pauseClock`)를 조건이 맞을 때까지 한 장씩 넘긴다. 흔들기는 화면을 갱신할 때마다 쉬지 않고 그려, GPU 없는
 * CI에서는 밀린 장 뒤에 화면 찍기와 확인이 줄을 섰다(배율 2에서 52초, 2026-12-22). 시계를 시험이 쥐고, 그린 장을 GPU가
 * 끝낸 뒤에 다음으로 넘겨 볼 장만 그린다. 한 걸음은 48ms다. 10ms를 먼저 넘겨 무대가 그 장의 시간 재기를
 * 끝내게 하고, 38ms를 더 넘겨 다음 장을 그린다(한 번에 넘기면 재는 도중에 그린 장은 세지 않아 두 장에 한 장꼴로 버려진다).
 * 가짜 시계의 화면 갱신은 16ms 눈금에서 돌아, 합이 16의 배수라야 10ms 걸음에 장이 끼지 않는다. 시간 상한은 멈춘 시험을
 * 잡는 안전장치
 */
const stepUntil = (page: Page, ready: () => Promise<boolean>) =>
  fastForwardUntil(
    page,
    async () => {
      if (await ready()) return true;
      await page.evaluate(async () => {
        const gl = document
          .querySelector<HTMLCanvasElement>(
            "[data-cube-tier-hero] [data-emblem3d-frames] canvas",
          )
          ?.getContext("webgl2");
        const sync = gl?.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (!gl || !sync) return;
        gl.flush();
        // 멈춘 시계는 setTimeout도 멈춰, 실제로 흐르는 MessageChannel로 작업 사이를 넘긴다
        const { port1, port2 } = new MessageChannel();
        while (gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED)
          await new Promise<void>((r) => {
            port1.onmessage = () => r();
            port2.postMessage(0);
          });
        port1.close();
        gl.deleteSync(sync);
      });
      await page.clock.fastForward(10);
      return false;
    },
    { step: 38, timeout: 60_000 },
  );
const has = (l: Locator, name: string) =>
  l.getAttribute(name).then((v) => v !== null);

const framesOf = (s: Locator) =>
  s.getAttribute("data-emblem3d-frames").then(Number);
const yawOf = (s: Locator) => s.getAttribute("data-emblem3d-yaw").then(Number);

/** 내 티어 3D 칸 */
const hero = (page: Page) =>
  page.locator("[data-cube-tier-hero] [data-emblem3d]");

test("진열: 내 티어 3D는 천천히 흔들리고, 끌면 따라 돌다가 놓으면 잠시 뒤 다시 흔들며, 화면 밖이면 그리지 않는다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await keepSway(page);
  await installClock(page);
  await hold3d(page);
  await seed(page);
  await page.goto("/cube/tiers");
  const box = hero(page);
  await expect(box).toHaveAttribute("data-emblem3d", "diamond");
  await pauseClock(page);
  await release3d(page);
  const stage = box.locator("[data-emblem3d-stage]");
  await stepUntil(page, () => has(box, "data-emblem3d-shown"));
  await expect(box).toHaveAttribute("data-emblem3d-path", "bloom");
  await stepUntil(page, () => has(stage, "data-emblem3d-sway"));
  // 흔드는 동안은 장 수와 각이 바뀐다
  const f0 = await framesOf(stage);
  await stepUntil(page, async () => (await framesOf(stage)) > f0 + 2);
  await stepUntil(page, async () => Math.abs(await yawOf(stage)) > 0.01);
  // 흔드는 동안 「처음 각도로」 단추는 없다
  await expect(box.locator("[data-cube-view-home]")).toHaveCount(0);
  await shot(page, "showcase-desktop");

  // 끌면 흔들기를 멈추고 손을 따라 돈다
  const b = await stage.boundingBox();
  if (!b) throw new Error("3D 칸이 보이지 않는다");
  const x = b.x + b.width / 2;
  const y = b.y + b.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(stage).not.toHaveAttribute("data-emblem3d-sway");
  await page.mouse.move(x - 120, y, { steps: 8 });
  // 멈췄다가 놓아 미끄러지지 않게 한다
  await stepUntil(page, async () => (await yawOf(stage)) < -0.6);
  await page.mouse.up();
  // 놓은 뒤 잠시 그 각에 있다가 다시 흔든다
  await expect(stage).not.toHaveAttribute("data-emblem3d-sway");
  await stepUntil(page, () => has(stage, "data-emblem3d-sway"));

  // 화면 밖으로 굴리면 그리지 않는다(시계가 흘러도 장 수가 늘지 않는다)
  await page.locator("footer").scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await realFrames(page, 4);
  const away = await framesOf(stage);
  for (let i = 0; i < 12; i++) await page.clock.fastForward(48);
  expect(await framesOf(stage)).toBe(away);
  // 다시 보이면 이어서 흔든다
  await page.evaluate(() => window.scrollTo(0, 0));
  await stepUntil(page, async () => (await framesOf(stage)) > away);
});

test("동작 줄이기 설정이면 내 티어 3D와 사다리 칸 모두 멈춰 있고, 끌어 돌린 각에 남으며 처음 각도로 단추가 뜬다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  test.setTimeout(120_000);
  // 화면 시험의 기본은 동작 줄이기(playwright.config)
  await seed(page);
  await page.goto("/cube/tiers");
  const box = hero(page);
  await expect(box).toHaveAttribute("data-emblem3d-shown", "", {
    timeout: 60_000,
  });
  const stage = box.locator("[data-emblem3d-stage]");
  await expect(stage).not.toHaveAttribute("data-emblem3d-sway");
  const idle = await framesOf(stage);
  await someFrames(page);
  expect(await framesOf(stage)).toBe(idle);
  // 사다리 칸 그림은 넘기지 않는다
  expect(
    await page
      .locator("[data-cube-ladder-sprite]")
      .first()
      .evaluate((el) => getComputedStyle(el).animationName),
  ).toBe("none");
  // 끌면 돌고 놓은 각에 남는다
  const b = await stage.boundingBox();
  if (!b) throw new Error("3D 칸이 보이지 않는다");
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 - 80, b.y + b.height / 2, {
    steps: 8,
  });
  await page.mouse.up();
  await expect(stage).not.toHaveAttribute("data-emblem3d-moving");
  expect(await yawOf(stage)).toBeLessThan(-0.3);
  await expect(box.locator("[data-cube-view-home]")).toBeVisible();
});

/** 위쪽 큰 칸이 그 티어 3D를 그렸다(3D는 늘 하나, 사다리 안에는 없다) */
async function heroIs(page: Page, tier: string) {
  const box = hero(page);
  await expect(box).toHaveAttribute("data-emblem3d", tier);
  await expect(box).toHaveAttribute("data-emblem3d-shown", "", {
    timeout: 60_000,
  });
  await expect(page.locator("[data-emblem3d]")).toHaveCount(1);
  await expect(page.locator("[data-emblem3d-stage] canvas")).toHaveCount(1);
  await expect(
    page.locator("[data-cube-ladder-list] [data-emblem3d]"),
  ).toHaveCount(0);
}

/**
 * 3D를 붙잡아 둔 채(`hold3d`·`holdNext3d`) 위쪽 큰 칸이 그 티어로 바뀌었다: 그 티어의 대기 그림이 떠 있고, 앞 티어의 3D
 * 캔버스는 남지 않는다
 */
async function heroPicked(page: Page, tier: string) {
  const box = hero(page);
  await expect(box).toHaveAttribute("data-emblem3d", tier);
  await expect(box).toHaveAttribute("data-emblem3d-path", "loading");
  await expect(box.locator("[data-emblem3d-poster]")).toBeVisible();
  await expect(page.locator("[data-emblem3d]")).toHaveCount(1);
  await expect(page.locator("[data-emblem3d-stage] canvas")).toHaveCount(0);
  await expect(
    page.locator("[data-cube-ladder-list] [data-emblem3d]"),
  ).toHaveCount(0);
}

test("사다리: 누르면 위쪽 큰 칸이 그 티어로, 같은 칸·내 티어 칸을 누르면 내 티어로. 키보드로도 고르고, 마우스를 올리기만 해서는 바뀌지 않는다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  test.setTimeout(120_000);
  // 3D 하나를 짓는 데 GPU 없는 CI는 몇 초씩 쓴다. 고르는 동안은 3D를 붙잡아 두고, 챌린저 하나만 3D까지 그린다.
  // 그려진 3D가 다음 3D로 바뀌는 길은 아래 휴대폰 시험이 본다
  await hold3d(page);
  await seed(page);
  await page.goto("/cube/tiers");
  await heroPicked(page, "diamond");
  const box = page.locator("[data-cube-tier-mine-box]");
  await expect(box).toHaveAttribute("data-cube-tier-view", "mine");
  const cell = (t: string) => page.locator(`[data-cube-ladder="${t}"]`);

  // 마우스를 올리기만 하면 칸이 떠오를 뿐 큰 칸은 그대로다
  await cell("challenger").hover();
  await expect(box).toHaveAttribute("data-cube-tier-view", "mine");
  await heroPicked(page, "diamond");

  // 누르면 큰 칸이 그 티어로: 이름·기준 시간, 내 기록과 거기까지 줄일 시간
  await cell("challenger").click();
  await heroPicked(page, "challenger");
  await release3d(page);
  await heroIs(page, "challenger");
  await expect(box).toHaveAttribute("data-cube-tier-view", "pick");
  await expect(box.locator("[data-cube-tier-picked]")).toHaveText("챌린저");
  await expect(box).toContainText("5판 평균 6.5초 이하");
  await expect(box.locator("[data-cube-picked-gap]")).toHaveText("6.90초");
  await expect(box.locator("[data-cube-picked-line]")).toHaveText(
    "챌린저가 되시려면 평균을 6.90초 줄여야 해요.",
  );
  await expect(cell("challenger")).toHaveAttribute("aria-pressed", "true");
  await shot(page, "picked-desktop");
  // 같은 칸을 다시 누르면 내 티어로
  await holdNext3d(page);
  await cell("challenger").click();
  await heroPicked(page, "diamond");
  await expect(box).toHaveAttribute("data-cube-tier-view", "mine");

  // 내 티어보다 아래 티어: 기준 시간은 보이고, 줄일 시간은 없다
  await cell("gold").click();
  await heroPicked(page, "gold");
  await expect(box).toContainText("IV 1:00 · III 52초 · II 46초 · I 40초");
  await expect(box.locator("[data-cube-picked-gap]")).toHaveCount(0);
  // 사다리의 내 칸을 누르면 내 티어로
  await cell("diamond").click();
  await heroPicked(page, "diamond");

  // 키보드: Enter로 고르고 Space로 되돌린다
  await cell("master").focus();
  await page.keyboard.press("Enter");
  await heroPicked(page, "master");
  await page.keyboard.press("Space");
  await heroPicked(page, "diamond");
});

test("휴대폰: 누르면 큰 칸이 그 티어로, 다시 누르면 내 티어로, 3D는 하나", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  test.setTimeout(120_000);
  // 떠 있던 3D가 다른 티어의 3D로 바뀌는 길을 본다. 내 티어는 빨리 지어지는 금속으로 두고, 돌아온 것은 앞 3D가 걷히고 내
  // 티어 대기 그림이 뜨는 데까지 본다
  await seed(page, flat(50_000));
  await page.goto("/cube/tiers");
  await heroIs(page, "gold");
  await page.locator('[data-cube-ladder="emerald"]').tap();
  await heroIs(page, "emerald");
  await shot(page, "picked-phone");
  await holdNext3d(page);
  await page.locator('[data-cube-ladder="emerald"]').tap();
  await heroPicked(page, "gold");
  await shot(page, "showcase-phone");
});

/** PNG의 선명도: 가운데 영역 밝기의 가로·세로 차 절댓값 평균(경계가 흐리면 작아진다) */
async function sharpness(page: Page, png: Buffer): Promise<number> {
  return page.evaluate(async (b64) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const bmp = await createImageBitmap(new Blob([bin], { type: "image/png" }));
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    const ctx = c.getContext("2d") as OffscreenCanvasRenderingContext2D;
    ctx.drawImage(bmp, 0, 0);
    const { data, width, height } = ctx.getImageData(
      0,
      0,
      bmp.width,
      bmp.height,
    );
    const y = (x: number, yy: number) => {
      const k = (yy * width + x) * 4;
      return (
        0.2126 * (data[k] ?? 0) +
        0.7152 * (data[k + 1] ?? 0) +
        0.0722 * (data[k + 2] ?? 0)
      );
    };
    let s = 0;
    let n = 0;
    // 엠블럼이 놓인 가운데 70%만(배경판 가장자리 빼고)
    const x0 = Math.floor(width * 0.15);
    const y0 = Math.floor(height * 0.15);
    for (let yy = y0; yy < height - y0 - 1; yy++)
      for (let x = x0; x < width - x0 - 1; x++) {
        s +=
          Math.abs(y(x + 1, yy) - y(x, yy)) + Math.abs(y(x, yy + 1) - y(x, yy));
        n++;
      }
    return s / n;
  }, png.toString("base64"));
}

test("고른 티어의 3D는 미리 찍은 그림만큼 선명하다: 첫 장도, 120Hz 예산(7.1ms)으로 흔드는 동안에도 해상도 배율 1", {
  tag: "@only-desktop",
}, async ({ browser }) => {
  test.setTimeout(150_000);
  // 사용자 맥처럼 배율 2, 연출 켬
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    deviceScaleFactor: 2,
    reducedMotion: "no-preference",
  });
  const page = await context.newPage();
  // 120Hz 화면의 한 장 예산으로 고정(화면 시험 고리, 제품에서는 없다). GPU 없는 CI에서도 흔들기를 그만두지 않게
  await page.addInitScript(() => {
    (window as { __emblem3dBudget?: number }).__emblem3dBudget = 7.1;
  });
  await keepSway(page);
  // 3D를 붙잡아 두고 사다리에서 마스터를 고른다: 큰 칸에 마스터 대기 그림. 앞 무대가 낮춘 단계를 새 무대가 물려받지 않는
  // 것은 단위 시험 `quality.test.ts` 「무대마다 따로 잰다」가 본다
  await installClock(page);
  await hold3d(page);
  await seed(page);
  await page.goto("/cube/tiers");
  await heroPicked(page, "diamond");
  await page.locator('[data-cube-ladder="master"]').click();
  const box = hero(page);
  await expect(box).toHaveAttribute("data-emblem3d", "master");
  const poster = box.locator("[data-emblem3d-poster] img.emblem3d-sdr-poster");
  await expect
    .poll(() =>
      poster.evaluate((img: HTMLImageElement) =>
        img.complete ? img.naturalWidth : 0,
      ),
    )
    .toBe(560);
  const marks: string[] = [];
  let since = Date.now();
  const mark = (name: string) => {
    marks.push(`${name} ${((Date.now() - since) / 1000).toFixed(1)}`);
    since = Date.now();
  };
  const posterSharp = await sharpness(page, await box.screenshot());
  mark("대기 그림 찍기");
  await pauseClock(page);
  await release3d(page);
  await stepUntil(
    page,
    async () => (await box.locator("[data-emblem3d-frames]").count()) > 0,
  );
  mark("셰이더 짓기");
  await stepUntil(page, () => has(box, "data-emblem3d-shown"));
  mark("첫 장");
  const posters = box.locator("[data-emblem3d-poster]");
  await stepUntil(page, async () => (await posters.count()) === 0);
  const stage = box.locator("[data-emblem3d-stage]");
  await expect(stage).toHaveAttribute("data-emblem3d-budget", "7.1");
  const firstSharp = await sharpness(page, await box.screenshot());
  mark("첫 장 찍기");
  // 흔드는 동안: 장이 예산을 넘는다고 판단해 그리는 횟수를 줄인 뒤에도 해상도 배율은 1이다(한 장을 10ms로 재게 시계를 넘겨
  // 늘 예산 7.1ms를 넘는다. 판단 자체는 단위 시험 `quality.test.ts` 「그릴 해상도 배율」이 본다)
  await stepUntil(page, () => has(stage, "data-emblem3d-sway"));
  await stepUntil(
    page,
    async () => Number(await stage.getAttribute("data-emblem3d-every")) > 1,
  );
  const f0 = await framesOf(stage);
  await stepUntil(page, async () => (await framesOf(stage)) > f0);
  await expect(stage).toHaveAttribute("data-emblem3d-sway", "");
  await expect(stage).toHaveAttribute("data-emblem3d-scale", "1");
  mark("흔들기");
  const swaySharp = await sharpness(page, await box.screenshot());
  mark("흔들 때 찍기");
  await expect(stage).toHaveAttribute("data-emblem3d-scale", "1");
  console.log(`걸린 시간(초) ${marks.join(" · ")}`);
  console.log(
    `선명도 대기 그림 ${posterSharp.toFixed(2)} · 3D 첫 장 ${firstSharp.toFixed(2)} · 흔드는 중 ${swaySharp.toFixed(2)} · 그리는 간격 ${await stage.getAttribute("data-emblem3d-every")} · 그린 장 ${await framesOf(stage)}`,
  );
  expect(firstSharp / posterSharp).toBeGreaterThan(0.85);
  expect(swaySharp / posterSharp).toBeGreaterThan(0.8);
  await context.close();
});

/** 두 PNG(같은 크기)의 화소 차 RMSE(0~1, RGB) */
async function pngRmse(page: Page, a: Buffer, b: Buffer): Promise<number> {
  return page.evaluate(
    async ([pa, pb]) => {
      const load = async (b64: string) => {
        const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const bmp = await createImageBitmap(
          new Blob([bin], { type: "image/png" }),
        );
        const c = new OffscreenCanvas(bmp.width, bmp.height);
        const ctx = c.getContext("2d") as OffscreenCanvasRenderingContext2D;
        ctx.drawImage(bmp, 0, 0);
        return ctx.getImageData(0, 0, bmp.width, bmp.height).data;
      };
      const [x, y] = await Promise.all([load(pa), load(pb)]);
      let s = 0;
      let n = 0;
      for (let k = 0; k < Math.min(x.length, y.length); k += 4)
        for (let ch = 0; ch < 3; ch++) {
          const d = ((x[k + ch] ?? 0) - (y[k + ch] ?? 0)) / 255;
          s += d * d;
          n++;
        }
      return Math.sqrt(s / n);
    },
    [a.toString("base64"), b.toString("base64")] as const,
  );
}

/** 브라우저 안에서: 이제부터 짓는 3D를 `__emblem3dRelease`를 부를 때까지 붙잡는다 */
function holdInPage(): void {
  const w = window as unknown as {
    __emblem3dHold: Promise<void>;
    __emblem3dRelease: () => void;
  };
  w.__emblem3dHold = new Promise<void>((r) => {
    w.__emblem3dRelease = r;
  });
}
/** 페이지를 열 때부터 3D를 붙잡아 둔다(화면 시험의 고리, 제품에서는 없다). 놓을 때는 `release3d` */
const hold3d = (page: Page) => page.addInitScript(holdInPage);
/** 열려 있는 페이지에서 다음에 고르는 티어부터 3D를 붙잡아 둔다 */
const holdNext3d = (page: Page) => page.evaluate(holdInPage);
async function release3d(page: Page): Promise<void> {
  await page.evaluate(() =>
    (
      window as unknown as { __emblem3dRelease: () => void }
    ).__emblem3dRelease(),
  );
}

// 금속(기록 없음 = 아이언, 잠김), 보석 셋(에메랄드·그랜드마스터·챌린저). 티어마다 다른 그림과 장면이라 따로 본다
for (const [tier, name, ms] of [
  ["iron", "아이언", null],
  ["emerald", "에메랄드", 20_000],
  ["grandmaster", "그랜드마스터", 7_000],
  ["challenger", "챌린저", 6_000],
] as const)
  test(`대기 그림과 3D는 같은 자리·같은 크기·같은 생김새(${name}): 3D 첫 장이 뜨기 전에는 미리 찍은 그림이 덮고, 바뀔 때 1px도 움직이지 않는다`, {
    tag: "@only-desktop",
  }, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 900 });
    await hold3d(page);
    if (ms) await seed(page, flat(ms));
    await page.goto("/cube/tiers");
    const box = hero(page);
    await expect(box).toHaveAttribute("data-emblem3d", tier);
    const poster = box.locator(
      "[data-emblem3d-poster] img.emblem3d-sdr-poster",
    );
    await expect(poster).toBeVisible();
    await expect(box).toHaveAttribute("data-emblem3d-path", "loading");
    // 다른 모양 그림(평면·정지 그림)은 보이지 않는다
    await expect(box.locator("[data-cube-emblem]")).toHaveCount(0);
    // 찍은 그림은 칸과 같은 크기(280px)를 두 배 화소로 찍었다
    await expect
      .poll(() =>
        poster.evaluate((img: HTMLImageElement) =>
          img.complete ? img.naturalWidth : 0,
        ),
      )
      .toBe(560);
    const posterPng = await box.screenshot();
    const before = await poster.boundingBox();
    await release3d(page);
    await expect(box).toHaveAttribute("data-emblem3d-shown", "", {
      timeout: 60_000,
    });
    await expect(box.locator("[data-emblem3d-poster]")).toHaveCount(0);
    const after = await box
      .locator("[data-emblem3d-stage] canvas")
      .boundingBox();
    expect(before).not.toBeNull();
    expect(after).toEqual(before);
    expect(before?.width).toBe(280);
    // 대기 그림과 3D 첫 장의 같은 자리 화소 차(RMSE). 대기 그림은 두 배 화소라 이 시험(배율 1)에서는 줄여 보인다.
    // GPU 없는 CI(소프트웨어 그리기)는 번짐·정밀도가 조금 달라 넉넉히 둔다. 생김새가 바뀌었는데 다시 찍지 않으면 넘는다
    const diff = await pngRmse(page, posterPng, await box.screenshot());
    expect(diff, `${tier} 대기 그림과 3D 첫 장의 화소 차`).toBeLessThan(0.07);
  });

test("HDR 길: 보석 티어는 HDR 대기 그림을 두되 SDR 화면에서는 숨기고 받지 않으며, HDR 길을 켜면 SDR 대기 그림과 같은 생김새로 그린다(WebGPU가 없으면 SDR 길)", {
  tag: "@only-desktop",
}, async ({ browser }) => {
  test.setTimeout(90_000);
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const hdrFetched: string[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("-hdr.avif")) hdrFetched.push(r.url());
  });
  await hold3d(page);
  await seed(page, flat(7_000));
  // 시험 고리: 이 화면(SDR)에서도 HDR 길을 켠다
  await page.goto("/cube/tiers?emblem3d=hdr");
  const box = hero(page);
  await expect(box).toHaveAttribute("data-emblem3d", "grandmaster");
  await expect(box).toHaveAttribute("data-emblem3d-has-hdr", "");
  const sdrPoster = box.locator(
    "[data-emblem3d-poster] img.emblem3d-sdr-poster",
  );
  const hdrPoster = box.locator("[data-emblem3d-poster-hdr]");
  await expect(sdrPoster).toBeVisible();
  // SDR 화면: HDR 그림은 숨고(display none) 받지 않는다(lazy)
  await expect(hdrPoster).toHaveCount(1);
  await expect(hdrPoster).toBeHidden();
  await expect
    .poll(() =>
      sdrPoster.evaluate((img: HTMLImageElement) =>
        img.complete ? img.naturalWidth : 0,
      ),
    )
    .toBe(560);
  const posterPng = await box.screenshot();
  const gpu = await page.evaluate(
    async () =>
      !!(await (
        navigator as { gpu?: { requestAdapter(): Promise<unknown> } }
      ).gpu?.requestAdapter()),
  );
  await release3d(page);
  await expect(box).toHaveAttribute("data-emblem3d-shown", "", {
    timeout: 60_000,
  });
  await expect(box).toHaveAttribute(
    "data-emblem3d-path",
    gpu ? "hdr" : "bloom",
  );
  const diff = await pngRmse(page, posterPng, await box.screenshot());
  expect(diff, "SDR 대기 그림과 3D 첫 장의 화소 차").toBeLessThan(0.07);
  expect(hdrFetched).toEqual([]);
  // 금속 티어는 HDR 그림이 없다
  await page.locator('[data-cube-ladder="gold"]').click();
  await expect(box).toHaveAttribute("data-emblem3d", "gold");
  await expect(box).not.toHaveAttribute("data-emblem3d-has-hdr", "");
  await context.close();
});

/** WebGL을 못 얻는 기기처럼 */
async function noWebgl(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...rest: unknown[]
    ) {
      if (type === "webgl2" || type === "webgl") return null;
      return (orig as (...a: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof orig;
  });
}

/** 칸 안에 평면 SVG 엠블럼이 없다 */
async function noFlat(box: Locator): Promise<void> {
  await expect(box.locator(".cube-emblem svg")).toHaveCount(0);
}

test("로딩 중에는 평면 엠블럼을 보이지 않는다: 대기 그림을 못 받으면 빈 칸에 작은 로딩 표시만, 3D가 뜨면 사라진다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  test.setTimeout(120_000);
  await hold3d(page);
  await seed(page, flat(8_000));
  // 대기 그림(큰 칸 그림)만 막는다. 정지 그림(still/)·진열 칸 그림(sprite/)은 그대로
  await page.route(/\/cube\/tiers\/emblem3d\/[a-z]+-dark\.webp$/, (r) =>
    r.abort(),
  );
  await page.goto("/cube/tiers");
  const box = hero(page);
  await expect(box).toHaveAttribute("data-emblem3d", "master");
  await expect(box).toHaveAttribute("data-emblem3d-path", "loading");
  await expect(box.locator("[data-emblem3d-loading]")).toBeVisible();
  await expect(box.locator("[data-cube-emblem]")).toHaveCount(0);
  await release3d(page);
  await expect(box).toHaveAttribute("data-emblem3d-shown", "", {
    timeout: 60_000,
  });
  await expect(box.locator("[data-emblem3d-loading]")).toHaveCount(0);
  await noFlat(box);
});

test("3D를 그릴 수 없으면 내 티어 칸에 정지 그림이 뜨고 평면은 보이지 않으며, 사다리는 미리 찍은 그림 그대로다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  await noWebgl(page);
  await seed(page);
  await page.goto("/cube/tiers");
  const e = hero(page);
  await expect(e).toHaveAttribute("data-emblem3d-path", "svg");
  const still = e.locator("[data-emblem3d-fallback] [data-cube-emblem-still]");
  await expect(still).toBeVisible();
  await expect
    .poll(() =>
      still
        .locator("img")
        .evaluate((img: HTMLImageElement) =>
          img.complete ? img.naturalWidth : 0,
        ),
    )
    .toBeGreaterThan(0);
  await noFlat(e);
  await expect(e.locator("canvas")).toHaveCount(0);
  // 사다리 칸을 누르면 큰 칸이 그 티어의 정지 그림으로 바뀐다(평면 없음)
  await page.locator('[data-cube-ladder="master"]').click();
  await expect(e).toHaveAttribute("data-emblem3d", "master");
  await expect(
    e.locator('[data-emblem3d-fallback] [data-cube-emblem="master"]'),
  ).toBeVisible();
  await noFlat(e);
  await expect(
    page.locator("[data-cube-ladder-list] [data-emblem3d]"),
  ).toHaveCount(0);
  await expect(page.locator("[data-cube-ladder-sprite]")).toHaveCount(10);
});

test("3D도 정지 그림도 없을 때만 평면 엠블럼", {
  tag: "@only-desktop",
}, async ({ page }) => {
  await noWebgl(page);
  await seed(page, flat(8_000));
  await page.route(/\/cube\/tiers\/emblem3d\/still\//, (r) => r.abort());
  await page.goto("/cube/tiers");
  await expect(
    hero(page).locator("[data-emblem3d-fallback] .cube-emblem svg"),
  ).toBeVisible();
});

test("3D 문맥을 잃으면 빈 캔버스 대신 정지 그림", {
  tag: "@only-desktop",
}, async ({ page }) => {
  test.setTimeout(120_000);
  await seed(page, flat(50_000));
  await page.goto("/cube/tiers");
  const box = hero(page);
  await expect(box).toHaveAttribute("data-emblem3d", "gold");
  await expect(box).toHaveAttribute("data-emblem3d-shown", "", {
    timeout: 60_000,
  });
  await box.locator("[data-emblem3d-stage] canvas").evaluate((c) => {
    const gl = (c as HTMLCanvasElement).getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  });
  await expect(box).toHaveAttribute("data-emblem3d-path", "svg");
  await expect(
    box.locator("[data-emblem3d-fallback] [data-cube-emblem-still]"),
  ).toBeVisible();
  await noFlat(box);
});
