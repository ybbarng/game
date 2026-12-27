import { STEP_REMAPS } from "../src/cube/learn/progress";
import {
  type BrowserContext,
  expect,
  fastForwardUntil,
  holdClock,
  type Locator,
  type Page,
  realFrames,
  SAVE_SCREENSHOTS,
  SCENE_LIMIT,
} from "./test";

/**
 * 3D 장면의 보이는 첫 장이 화면에 나올 때까지 기다린다(`data-cube-drawn`, 그 뒤 실제 프레임 둘). GPU 없는 CI(소프트웨어
 * 그리기)는 장면을 붙인 뒤(`data-cube-ready`)부터 첫 장을 화면에 내기까지 페이지가 몇 초 멈춰, 그 사이 다른 것을 기본
 * 상한(5초)으로 기다리는 확인이 한 번도 묻지 못하고 실패한다(docs/38 22절). 3D를 켠 시험은 `data-cube-ready`만 보고
 * 넘어가지 않고 이것을 먼저 부른다. 가짜 시계를 멈춘 뒤에는 `cubeDrawnPaused`를 쓴다(첫 장 확인이 타이머로 돈다).
 * 값은 아무것이나 받는다: 실험실은 이 속성에 그린 횟수를 단다
 */
export async function cubeDrawn(canvas: Locator): Promise<void> {
  await expect(canvas).toHaveAttribute("data-cube-drawn", /.*/, {
    timeout: SCENE_LIMIT,
  });
  await realFrames(canvas.page());
}

/** 가짜 시계를 멈춘 뒤 새로 띄운 장면(크기 바꾸기 등): 시계를 조금씩 감으며 보이는 첫 장을 기다린다 */
export async function cubeDrawnPaused(
  page: Page,
  canvas: Locator,
): Promise<void> {
  await fastForwardUntil(
    page,
    async () => (await canvas.getAttribute("data-cube-drawn")) !== null,
    { step: 50, timeout: SCENE_LIMIT },
  );
  await realFrames(page);
}

/** 큐브의 기초 분해 모델 3D의 보이는 첫 장이 화면에 나올 때까지(`data-core-drawn`, `cubeDrawn`과 같은 까닭) */
export async function coreDrawn(canvas: Locator): Promise<void> {
  await expect(canvas).toHaveAttribute("data-core-drawn", "", {
    timeout: SCENE_LIMIT,
  });
  await realFrames(canvas.page());
}

/**
 * 큐브 화면 시험이 함께 쓰는 것.
 *
 * `no3d`: 「3D 끄기」. 3D를 못 그리는 기기와 같은 길(비스듬한 큐브 그림 둘)로 화면을 띄운다(`src/cube/view/index.ts`
 * `loadCubeView`). GPU 없는 CI는 three.js 장면 하나를 만들고 첫 그림을 그리는 데 몇 초씩 쓰고, 그동안 화면
 * 스레드가 막혀 키 입력·단계 넘김까지 늦어졌다. 소프트웨어 그리기는 CPU를 여럿 써서 같은 기계에서 함께 도는
 * 다른 시험까지 느려졌다(2026-11-04 #1, 배우기 시험 하나가 26~30초, 3D가 없는 핑거 트릭도 15초).
 * 3D 그림 자체를 보지 않는 큐브 시험은 모두 이것을 부르고 시작한다. 3D 그림이 수를 따라가는지는 cube-lab,
 * 3D 위 밀기는 cube-home의 휴대폰 시험이 3D를 켜고 본다.
 */
export async function no3d(
  target: Pick<Page | BrowserContext, "addInitScript">,
): Promise<void> {
  await target.addInitScript(() => {
    (window as { __cubeNo3d?: boolean }).__cubeNo3d = true;
  });
}

/**
 * 큐브 그림 품질을 「낮음」으로 둔다(설정 화면에서 고를 수 있는 값, 그림자·매끈한 가장자리 없음). 페이지를 열기 전에 부른다.
 * 3D 장면이 있어야 하지만 생김새는 보지 않는 시험(끌기, 보는 각 등)이 쓴다. GPU 없는 CI에서 첫 장과 장마다 그리는
 * 시간이 크게 준다. 이미 저장된 설정은 덮어쓰지 않아, 새로 고친 뒤 설정이 남는지도 볼 수 있다. 사람이 볼 그림을 찍을 때는
 * 보통 품질로 둔다
 */
export async function lowQuality(
  target: Pick<Page | BrowserContext, "addInitScript">,
): Promise<void> {
  if (SAVE_SCREENSHOTS) return;
  await target.addInitScript(() => {
    if (localStorage.getItem("cube.settings.v1") !== null) return;
    localStorage.setItem(
      "cube.settings.v1",
      JSON.stringify({ version: 1, quality: "low" }),
    );
  });
}

/** 가짜 시계의 시작 시각(2026-01-01 00:00 UTC). 멈출 시각을 이것에서 정해, 페이지에서 시각을 다시 읽지 않는다 */
export const CLOCK_START = Date.UTC(2026, 0, 1);
/** 시작에서 멈출 때까지 넉넉한 틈. 느린 CI에서 화면을 띄우고 섞기를 받는 데 걸리는 시간보다 훨씬 길다 */
const CLOCK_PAUSE_AFTER = 10 * 60_000;

/**
 * Playwright 가짜 시계를 정해 둔 시각(`CLOCK_START`)에서 흐르게 건다. `page.goto` 전에 부르고, 준비가 끝나면
 * `pauseClock`으로 멈춘다(그 뒤로는 `fastForward`로만 흐른다).
 *
 * 큐브 워커의 시간 상한(`JOB_LIMIT_MS`, 섞기 10초)은 끈다(`window.__cubeNoJobLimit`): 멈출 때 시계가
 * `CLOCK_PAUSE_AFTER`만큼 건너뛰거나 워커를 기다리며 시계를 감으면, 그 사이에 걸린 상한이 터져 멀쩡한 워커를 버릴 수
 * 있어서다. 큐브 화면 시험은 `page.clock.install()` 대신 이것을 부른다. 상한은 멈춘 워커를
 * 잡는 안전장치이고, 시험에서는 시험 시간 상한이 그 일을 한다.
 */
export async function installClock(page: Page): Promise<void> {
  await page.addInitScript(() => {
    (window as { __cubeNoJobLimit?: boolean }).__cubeNoJobLimit = true;
  });
  await page.clock.install({ time: CLOCK_START });
}

/**
 * 가짜 시계를 멈춘다(2026-11-04, 다시 시도하는 고리를 없앴다). 예전에는 페이지에서 지금 시각을 읽고 「지금 + 1초」로
 * 멈췄는데, 느린 CI에서 읽은 뒤 멈추기 전에 1초가 넘게 지나 「Cannot fast-forward to the past」로 실패해 다시 시도했다.
 * 이제는 `installClock`의 시작 시각 + 10분으로 멈춰, 시험이 10분 안에 여기 오는 한 언제나 미래다. 건너뛴 사이의
 * 시간 재기(살펴보기 등)는 아직 시작 전이라 판정에 영향이 없다.
 */
export async function pauseClock(page: Page): Promise<void> {
  await page.clock.pauseAt(CLOCK_START + CLOCK_PAUSE_AFTER);
}

/** 워커가 섞기와 컴퓨터 계획을 만들 때까지의 상한. 조건으로 기다리고, 이 값은 멈춘 시험을 잡는 안전장치다 */
const WORKER_LIMIT = 60_000;

/**
 * 컴퓨터 1의 계획이 올 때까지 기다린다(다른 컴퓨터는 보지 않는다). 컴퓨터가 두는 것을 보려고 시계를 길게 감기 전에 부른다:
 * 계획은 워커가 실제 시간으로 세우므로, 오기 전에 감으면 컴퓨터가 한 수도 두지 못한 채 판 제한 시간(2×2는 3분)이 지난다
 */
export async function firstBotPlanned(page: Page): Promise<void> {
  await expect(
    page.locator('[data-cube-peer="bot1"][data-cube-bot-planned]'),
  ).toBeAttached({ timeout: WORKER_LIMIT });
}

/**
 * 컴퓨터와 대결 화면에서 시계를 멈추고 대결을 시작해, 키 입력과 컴퓨터 계획이 준비되고 판이 열릴 때까지 조금씩 감는다. 그
 * 뒤로도 감을 때만 흘러, 컴퓨터는 계획 시각이 지난 수만 둔다. 페이지를 열기 전에 `installClock`을 부른다.
 * 섞기와 계획은 워커가 실제 시간으로 만드므로 그동안은 감지 않는다. 판이 풀리는 시각은 섞기 전에 정해져, 섞는 동안 감으면
 * 판이 열렸을 때 이미 그만큼 지나 있고 컴퓨터가 밀린 수를 감을 때마다 하나씩 둔다
 */
export async function startRacePaused(page: Page): Promise<void> {
  await holdClock(page);
  await page.locator("[data-cube-vs-start]").click();
  const racing = page.locator('[data-cube-race-phase="race"]');
  const scrambled = page.locator('[data-cube-race-phase="inspect"]').or(racing);
  const scrambling = page.getByText("섞는 중…");
  await fastForwardUntil(
    page,
    async () => (await scrambling.or(scrambled).count()) > 0,
    { step: 50 },
  );
  await expect(scrambled).toBeAttached({ timeout: WORKER_LIMIT });
  await firstBotPlanned(page);
  await fastForwardUntil(page, async () => (await racing.count()) > 0, {
    step: 50,
  });
  await inputReady(page);
}

/**
 * 크기 단추(`SizePicker`)에서 n×n을 고른다. `picker`는 묶음 표시(예: `[data-cube-size]`). 이미 골라져 있으면 누르지 않는다
 * (단추는 같은 크기를 다시 눌러도 아무 일도 하지 않는다)
 */
export async function pickSize(
  page: Page,
  picker: string,
  n: number | string,
): Promise<void> {
  const button = page.locator(`${picker} [data-size-option="${n}"]`);
  if ((await button.getAttribute("aria-pressed")) !== "true")
    await button.click();
  await expect(page.locator(picker)).toHaveAttribute("data-value", String(n));
}

/** 지금 크기(`cube.size.v1`)를 미리 둔다(페이지를 열기 전에 부른다) */
export async function presetCurrentSize(
  target: Pick<Page | BrowserContext, "addInitScript">,
  n: number,
): Promise<void> {
  await target.addInitScript((size) => {
    localStorage.setItem("cube.size.v1", JSON.stringify({ v: 1, n: size }));
  }, n);
}

/** 키 배치를 「표기」로(R = R, Shift+R = R', 두 번 = R2) */
export async function useNotationKeys(page: Page): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem(
      "cube.keymap.v1",
      JSON.stringify({
        version: 1,
        preset: "notation",
        bindings: [],
        mouseRotate: false,
      }),
    );
  });
}

/** 공식 글 → 「표기」 배치 키 */
export function keysFor(alg: string): string[] {
  const keys: string[] = [];
  for (const token of alg.trim().split(/\s+/)) {
    const code = `Key${(token[0] as string).toUpperCase()}`;
    if (token.includes("2")) keys.push(code, code);
    else if (token.endsWith("'")) keys.push(`Shift+${code}`);
    else keys.push(code);
  }
  return keys;
}

/** 키 입력 준비(3D 그림과 따로 붙는다) */
export const inputReady = (page: Page) =>
  expect(page.locator("[data-cube-stage][data-input-ready]")).toBeVisible();

/** 사람이 보는 스크린샷(CI는 찍지 않는다) */
export async function shot(
  page: Page,
  name: string,
  project: string,
): Promise<void> {
  if (!SAVE_SCREENSHOTS) return;
  await page.screenshot({
    path: `test-results/screens/cube-${name}-${project}.png`,
    fullPage: true,
  });
}

/** 강 화면 쪽 칸 묶음(docs/47 16-31) */
export const PAGES = "[data-lesson-pages]";

/**
 * 배우기: 강을 i번째(0부터) 쪽에서 연다. 나갔다 들어오면 마지막으로 본 쪽으로 여는 기록을 넣는다. 첫 쪽을 열고 쪽 칸을
 * 누르면 보지 않을 첫 쪽의 3D 장면까지 만들어, GPU 없는 CI에서 그만큼 기다렸다. `kind`로 찾던 쪽이 맞는지 본다
 */
export async function openStep(
  page: Page,
  lesson: string,
  i: number,
  kind: string,
): Promise<void> {
  // 쪽 차례를 새로 짠 강은 기록에 지금 판을 적어야 쪽 번호를 옛 번호로 보고 옮기지 않는다
  const v = STEP_REMAPS[lesson]?.v;
  const saved = JSON.stringify({
    lessons: {
      [lesson]: { passed: [], done: false, step: i, ...(v ? { v } : {}) },
    },
  });
  await page.addInitScript((json) => {
    if (localStorage.getItem("cube.learn.v1") === null)
      localStorage.setItem("cube.learn.v1", json);
  }, saved);
  await page.goto(`/cube/learn/${lesson}`);
  const now = page.locator("[data-step-kind]");
  await expect(now).toHaveAttribute("data-step", String(i));
  await expect(now).toHaveAttribute("data-step-kind", kind);
}

/** 배우기: 쪽 칸에서 i번째(0부터) 쪽으로 바로 간다 */
export async function goStep(page: Page, i: number): Promise<void> {
  await page.locator(`${PAGES} li`).nth(i).locator("button").click();
  await expect(page.locator("[data-step-kind]")).toHaveAttribute(
    "data-step",
    String(i),
  );
}

/**
 * 배우기: 단계 표시에서 그 종류의 첫 단계 단추를 눌러 바로 간다. 「다음」으로 차례로 넘기면 단계마다 장면을
 * 새로 만들어 느린 기기에서 오래 걸렸다(2026-11-04 #90)
 */
export async function goToStep(page: Page, kind: string): Promise<void> {
  await page.locator(`${PAGES} [data-step-to="${kind}"]`).first().click();
  await expect(page.locator("[data-step-kind]")).toHaveAttribute(
    "data-step-kind",
    kind,
  );
}
