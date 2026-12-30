import {
  type BrowserContext,
  test as base,
  type Locator,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { diagnoseStall, watchCrash } from "./stall-diagnosis";

export type { BrowserContext, Locator, Page } from "@playwright/test";
export { expect } from "@playwright/test";

/**
 * 화면 시험의 `test`. 탭이 페이지를 열거나 새로고침하면, 화면이 단추에 동작을 붙이고 저장값을 읽은 뒤
 * (`<html data-hydrated>`, StoreHydration) 넘어간다. 그 전에 누르면 누름이 사라지거나 늦게 읽힌 저장값이
 * 고른 옵션을 덮어써, 바쁜 기계에서 가끔 실패하던 시험이 된다.
 */
export const test = base.extend<{
  /**
   * 별 따기 페이지를 불러올 때의 우주국 인사(IntroGate)를 띄울지. 인사는 불러올 때마다 2초쯤 화면을 덮어 누르기를
   * 가로채므로 시험은 끄고 시작한다(`window.__stardrawNoIntro`). 인사를 보는 시험만 `test.use({ stardrawIntro: true })`
   */
  stardrawIntro: boolean;
}>({
  stardrawIntro: [false, { option: true }],
  context: async ({ context, stardrawIntro, browserName }, use, testInfo) => {
    if (CPU_SLOW > 1) slowDownPages(context);
    if (!stardrawIntro)
      await context.addInitScript(() => {
        (window as { __stardrawNoIntro?: boolean }).__stardrawNoIntro = true;
      });
    const chromium = browserName === "chromium";
    const crashes: string[] = [];
    const watch = (page: Page) => {
      prepare(page);
      if (chromium) watchCrash(page, crashes);
    };
    for (const page of context.pages()) watch(page);
    context.on("page", watch);
    await use(context);
    if (chromium && waitedOut(testInfo)) await diagnoseStall(context, testInfo);
    if (crashes.length > 0)
      await testInfo.attach("page-crash", {
        body: crashes.join("\n"),
        contentType: "text/plain",
      });
  },
});

/**
 * 기다리다 끝난 시험인지. 시험 제한 시간뿐 아니라 `expect`(기본 5초)·동작 제한 시간에 걸려 실패한 것도 넣는다:
 * 렌더러가 `expect` 대기 중에 멈추면 시험 제한 시간 전에 「실패」로 끝난다. 문구는 Playwright 1.64의 것으로,
 * `expect`는 제한 시간에 걸렸을 때만 「Timeout: 5000ms」 줄을, 동작은 「Timeout 5000ms exceeded」를 낸다
 */
function waitedOut(testInfo: TestInfo): boolean {
  if (testInfo.status === "timedOut") return true;
  return (
    testInfo.status === "failed" &&
    testInfo.errors.some((e) =>
      /Timeout:\s+\d+ms|Timeout \d+ms exceeded/.test(e.message ?? ""),
    )
  );
}

/**
 * `E2E_CPU_SLOW=4`처럼 주면 기본 탭과 `context.newPage()`로 연 탭의 CPU를 그 배수만큼 느리게 한다(CDP, Chromium만).
 * GPU 없는 느린 CI에서만 드러나는 문제를 이 맥에서 재현할 때 쓴다(2026-11-04 #90). 웹 워커와 `browser.newContext()`로
 * 연 탭은 느려지지 않는다
 */
const CPU_SLOW = Number(process.env.E2E_CPU_SLOW ?? 0);

function slowDownPages(context: BrowserContext): void {
  const open = context.newPage.bind(context);
  context.newPage = async () => {
    const page = await open();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU_SLOW });
    return page;
  };
}

function prepare(page: Page): void {
  waitForReady(page);
  waitForFrameAfterResize(page);
  if (SKIP_SCREENSHOTS) skipSavedScreenshots(page);
}

/**
 * 창 크기를 바꾼 뒤 브라우저가 화면을 한 번 그릴 때까지 기다린다. ResizeObserver·matchMedia `change`·`resize`는
 * 화면을 그리는 차례에만 전해지는데, 같은 브라우저의 GPU 프로세스가 앞 시험의 3D 그리기로 밀려 있으면(GPU 없는 CI는
 * 소프트웨어로 그린다) 그 차례가 몇 초씩 오지 않는다. 그 사이 화면은 옛 폭 그대로라, 칸 폭을 재 다시 그리는 화면을
 * 보는 시험이 5초 안에 바뀌기를 기다리다 실패했다(2026-11-28·12-01 티어 이력 그래프, 둘 다 3D 시험 바로 뒤).
 * 시간 대신 「그리는 차례가 한 번 왔다」를 조건으로 기다린다. 이 페이지에 새로 건 ResizeObserver의 첫 알림이 그
 * 차례에 오고, 화면의 관찰자들도 같은 차례에 바뀐 폭을 받는다. 가짜 시계(`page.clock`)는 ResizeObserver를 건드리지 않는다
 */
function waitForFrameAfterResize(page: Page): void {
  const setViewportSize = page.setViewportSize.bind(page);
  page.setViewportSize = async (
    ...args: Parameters<Page["setViewportSize"]>
  ) => {
    await setViewportSize(...args);
    await page
      .evaluate(
        () =>
          new Promise<void>((done) => {
            const ro = new ResizeObserver(() => {
              ro.disconnect();
              done();
            });
            ro.observe(document.documentElement);
          }),
      )
      // 문서를 옮기는 중이면 기다릴 화면이 없다(새 문서는 새 폭으로 처음부터 그린다)
      .catch(() => undefined);
  };
}

/**
 * CI에서는 파일로 남기기만 하는 스크린샷(`path`를 준 것)을 찍지 않는다. 사람이 직접 보는 용도라 CI에서는 아무도
 * 보지 않고(실패하면 trace가 남는다), 전체 페이지 스크린샷이 화면 시험 시간의 큰 몫을 썼다(2026-11-01). 요소 하나만
 * 찍는 것도 같다(2026-12-30, 표를 48번 찍던 시험은 시간의 3분의 1이 스크린샷이었다).
 * 판정에 쓰는 스크린샷(결과 값을 쓰는 것)은 그대로 찍는다. `E2E_SCREENSHOTS=1`이면 CI에서도 찍는다
 */
const SKIP_SCREENSHOTS = !!process.env.CI && !process.env.E2E_SCREENSHOTS;

/** 파일로 남기는 스크린샷을 실제로 찍는지. 스크린샷만을 위한 기다림(연출이 끝나기 등)은 이것이 참일 때만 한다 */
export const SAVE_SCREENSHOTS = !SKIP_SCREENSHOTS;

/**
 * 요소와 그 안의 끝이 있는 연출(CSS animation·transition, Web Animations)이 모두 끝날 때까지 기다린다.
 * 숨 쉬듯 되풀이하는 연출(iterations Infinity)은 끝나지 않으므로 뺀다. "n ms 기다리면 끝나 있겠지" 대신 쓴다
 */
export async function animationsDone(locator: Locator): Promise<void> {
  await locator.evaluate((el) =>
    Promise.all(
      el
        .getAnimations({ subtree: true })
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
}

function skipSavedScreenshots(page: Page): void {
  const shot = page.screenshot.bind(page);
  page.screenshot = async (options?: Parameters<Page["screenshot"]>[0]) =>
    options?.path ? Buffer.alloc(0) : shot(options);
  skipSavedElementScreenshots(page.locator("html"));
}

/** 요소 하나만 찍는 스크린샷(`locator.screenshot`)도 함께 건너뛰게 고친 바탕 객체 */
const elementShotsSkipped = new WeakSet<object>();

/** 요소는 부를 때마다 새로 만들어지므로 요소 하나가 아니라 바탕 객체를 한 번만 고친다. 어느 요소를 주어도 같다 */
function skipSavedElementScreenshots(any: Locator): void {
  const base = Object.getPrototypeOf(any) as Locator;
  if (elementShotsSkipped.has(base)) return;
  elementShotsSkipped.add(base);
  const shot = base.screenshot;
  base.screenshot = async function (
    this: Locator,
    options?: Parameters<Locator["screenshot"]>[0],
  ) {
    return options?.path ? Buffer.alloc(0) : shot.call(this, options);
  };
}

const READY = "html[data-hydrated]";

/**
 * 화면이 준비될 때까지 기다린다. goto·reload는 저절로 기다리지만, 링크를 눌러 새 문서로 넘어간 뒤
 * 바로 단추를 누를 때는 이것을 먼저 부른다(같은 문서 안에서 넘어갔으면 이미 준비돼 있어 바로 지나간다)
 */
export async function ready(page: Page): Promise<void> {
  await page.locator(READY).waitFor({ state: "attached" });
}

/**
 * 온라인 판(방·방에서 들어간 대국)에서 화면 안 나가기 단추(「← 오목」, 「나가기」 등)를 누르고,
 * 뜨는 확인창에서 「나가기」를 고른다(뒤로가기와 같은 확인, game/screen-history.ts)
 */
export async function leaveOnline(page: Page, button: string): Promise<void> {
  await page.getByRole("button", { name: button, exact: true }).click();
  await page
    .locator("[data-leave-confirm]")
    .getByRole("button", { name: "나가기" })
    .click();
}

function waitForReady(page: Page): void {
  const goto = page.goto.bind(page);
  const reload = page.reload.bind(page);
  page.goto = async (...args: Parameters<Page["goto"]>) => {
    const response = await goto(...args);
    await page.locator(READY).waitFor({ state: "attached" });
    return response;
  };
  page.reload = async (...args: Parameters<Page["reload"]>) => {
    const response = await reload(...args);
    await page.locator(READY).waitFor({ state: "attached" });
    return response;
  };
}

/**
 * 하늘의 별 따기 화면 시험의 시작 시각(2026-11-02 12:05 한국 시각). 연습 장부는 매시 :55에 마감하고 정각에 추첨해,
 * 실제 시각이 :55~정각에 걸리면 "앞 회차 추첨이 끝나면 응모할 수 있습니다"로 바뀌어 같은 시험이 가끔 실패했다
 * (2026-10-31 CI). 마감에서 50분 떨어진 이 시각에서 시작하게 고정하고, 그 뒤로는 시계가 저절로 흐른다
 * (연출을 앞당기는 시험은 이 위에서 `page.clock.runFor`를 부른다). 실제 시각에 따라 결과가 달라지지 않는다
 */
export const STARDRAW_START = new Date("2026-11-02T03:05:00Z");

/** 별 따기 시험마다 시작 전에 부른다: `test.beforeEach(({ page }) => fixStardrawClock(page))` */
export async function fixStardrawClock(page: Page): Promise<void> {
  await page.clock.install({ time: STARDRAW_START });
}

/**
 * 연출을 켠 시험에서 CSS·Web Animations 연출을 `rate`배로 돌린다(CDP Animation.setPlaybackRate, Chromium만).
 * 타이머(setTimeout)는 page.clock이 맡으니 `fastForwardUntil`과 함께 쓴다
 */
export async function speedUpAnimations(page: Page, rate = 20): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Animation.enable");
  await cdp.send("Animation.setPlaybackRate", { playbackRate: rate });
}

/**
 * 조건이 맞을 때까지 연출 타이머를 조금씩(`step` ms) 앞당긴다. 연출 길이를 실제 시간으로 기다리지 않는다.
 * `runFor`가 아니라 `fastForward`로 건너뛴다(runFor는 사이의 rAF 프레임을 모두 돌려 하늘 그리기로 오히려 느렸다).
 * 한 걸음을 작게 두어 타이머가 (speedUpAnimations로 빨라진) CSS 연출을 크게 앞지르지 않게 한다.
 * 연출이 끝난 뒤의 자리를 보는 시험은 그 연출이 끝났는지를 조건으로 따로 기다린다. 상한은 멈춘 시험을 잡는 안전장치.
 *
 * `ready`는 기다리지 않고 바로 답해야 한다. 아직 없는 요소에 `getAttribute`·`textContent`를 부르면 요소가 생길 때까지
 * 실제 시간으로 기다려, 그동안 시계를 감지 못한다. 없을 수 있는 요소는 `count()`·`isVisible()`로 본다
 */
export async function fastForwardUntil(
  page: Page,
  ready: () => Promise<boolean>,
  { step = 300, timeout = 30_000 }: { step?: number; timeout?: number } = {},
): Promise<void> {
  const until = Date.now() + timeout;
  while (!(await ready())) {
    if (Date.now() > until)
      throw new Error("연출을 빨리 감으며 조건을 기다리다 시간이 지났다");
    await page.clock.fastForward(step);
  }
}

/**
 * 멈출 시각을 지금보다 얼마나 앞에 두나. 페이지에서 시각을 읽고 멈추기까지도 시계가 흘러, 느린 기기가 그 사이 이만큼 넘게
 * 멈추면 「Cannot fast-forward to the past」로 실패한다
 */
const HOLD_AHEAD = 10_000;

/**
 * 가짜 시계를 멈춘다. `page.clock.install()`만 하면 시계가 실제 시간으로도 흘러, 느린 기기에서는 잠깐 보이는 장면이 확인
 * 사이에 지나간다. 멈춘 뒤에는 `fastForward`·`fastForwardUntil`로 감을 때만 간다. `requestAnimationFrame`도 멈추니
 * 프레임을 기다리는 일(3D 첫 장)은 그 앞에서 마친다. 멈출 때 `HOLD_AHEAD`만큼 건너뛰어 그 사이에 걸린 타이머가 돌므로,
 * 잠깐 뜨는 것을 볼 시험은 그것이 뜨기 전에 멈춘다
 */
export async function holdClock(page: Page): Promise<void> {
  const at = await page.evaluate((ahead) => Date.now() + ahead, HOLD_AHEAD);
  await page.clock.pauseAt(at);
}

/**
 * 시계를 멈추고 판을 끝내는 동작(`end`)을 하면서, 결과 띠(`data-result-banner`)가 뜰 때까지만 시계를 감는다. 띠는 2.6초만
 * 떠 있어(`ResultBanner`), 시계가 흐르면 느린 기기에서는 보기 전에 사라진다. 돌아온 뒤에도 시계는 멈춰 있다.
 * `step`은 띠가 떠 있는 시간보다 짧게 둔다. 페이지를 열기 전에 `page.clock.install()`을 부른다
 */
export async function endHeld(
  page: Page,
  end: () => Promise<unknown>,
  step = 100,
): Promise<void> {
  await holdClock(page);
  const banner = page.locator("[data-result-banner]");
  await Promise.all([
    end(),
    fastForwardUntil(page, async () => (await banner.count()) > 0, {
      step,
      timeout: 60_000,
    }),
  ]);
}

/**
 * 3D 장면이 뜰 때까지의 상한. 조건으로 기다리고, 이 값은 멈춘 시험을 잡는 안전장치다(GPU 없는 CI는 첫 장면에 5초 넘게 걸린다)
 */
export const SCENE_LIMIT = 30_000;

/**
 * 페이지가 실제로 프레임을 `n`번 그릴 때까지 기다린다. 3D 장면의 「첫 장이 화면에 나왔다」 표시(`lib/first-draw.ts`)를
 * 본 뒤에 부른다: 가짜 시계(`page.clock`)는 `requestAnimationFrame`도 타이머로 바꿔, 시계를 감으면 장면의 「두 프레임
 * 뒤」가 실제 프레임 없이 끝난다. 그러면 첫 출력의 멈춤(GPU 없는 CI는 몇 초)이 표시 뒤에 와 다음 확인을 삼킨다. 크기
 * 바뀜 알림(`ResizeObserver`)은 실제 프레임마다 돌고 가짜 시계가 건드리지 않아, 상자 크기를 바꿔 가며 그 알림을 센다
 */
export async function realFrames(page: Page, n = 2): Promise<void> {
  await page.evaluate(
    (count) =>
      new Promise<void>((resolve) => {
        const box = document.createElement("div");
        box.style.cssText =
          "position:fixed;left:0;top:0;width:1px;height:1px;visibility:hidden;pointer-events:none";
        document.body.append(box);
        let seen = 0;
        const ro = new ResizeObserver(() => {
          seen++;
          if (seen > count) {
            ro.disconnect();
            box.remove();
            resolve();
            return;
          }
          box.style.width = `${seen + 1}px`;
        });
        ro.observe(box);
      }),
    n,
  );
}
