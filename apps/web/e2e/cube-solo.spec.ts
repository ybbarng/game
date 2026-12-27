import {
  cubeDrawn,
  cubeDrawnPaused,
  installClock,
  lowQuality,
  no3d,
  pauseClock,
  pickSize,
  shot,
  useNotationKeys,
} from "./cube";
import { expect, fastForwardUntil, type Page, test } from "./test";
import {
  brokenWords,
  cutTexts,
  renderedLinesAll,
  widenText,
} from "./word-wrap";

/**
 * 큐브 혼자 맞추기(/cube/solo)·블라인드(/cube/blind, docs/47). 섞고, 키로 섞기의 거꾸로를 쳐서 맞추면 결과 상자가 뜬다.
 * 「표기」 배치로 친다(R = R, Shift+R = R', 두 번 = R2). 움직임 줄이기라 장면 회전은 바로 끝난다.
 * 3×3 섞기는 워커가 처음에 표를 만들어 몇 초 걸린다(기다림 상한은 멈춘 시험을 잡는 안전장치). 페이지를 새로 열면
 * 워커도 새로 떠 표를 다시 만들므로, 섞기를 두 번 보는 혼자 맞추기와 블라인드는 시험을 나눴다(2026-11-04 #1).
 * 3D 그림은 보지 않으므로 끈다(`no3d`). 키·섞기·결과는 큐브 그림(SVG)과 상태 표시로 본다.
 */

const SCRAMBLE_TIMEOUT = 60_000;

test.beforeEach(async ({ page }, info) => {
  // 「거울」 스위치는 3D 장면(거울 판)이 있을 때만 보여 그 시험만 3D를 켠다. 섞기 연출도 장면에서 보인다.
  // 둘 다 장면의 생김새는 보지 않아 품질은 낮춘다
  if (info.title.includes("거울 끄기") || info.title.includes("섞기 연출"))
    await lowQuality(page);
  else await no3d(page);
  await useNotationKeys(page);
});

/**
 * 큐브 칸 아래 끝이 첫 화면 안에 있다(데스크톱 1280×720, 2026-11-05: 진행 막대·칩·띠가 큐브를 밀어 잘렸다).
 * 칸은 남은 화면 높이에 맞춰 줄어든다(`CubePlay`의 `fitViewport`)
 */
async function expectStageOnScreen(page: Page) {
  const height = page.viewportSize()?.height ?? 0;
  await expect
    .poll(async () => {
      const box = await page.locator("[data-cube-stage]").boundingBox();
      return box ? box.y + box.height : Number.POSITIVE_INFINITY;
    })
    .toBeLessThanOrEqual(height);
}

/** 섞기 글의 거꾸로를 「표기」 배치 키로 */
function inverseKeys(scramble: string): string[] {
  const keys: string[] = [];
  for (const token of scramble.trim().split(/\s+/).reverse()) {
    const face = token[0] as string;
    const code = `Key${face}`;
    if (token.endsWith("2")) keys.push(code, code);
    else if (token.endsWith("'")) keys.push(code);
    else keys.push(`Shift+${code}`);
  }
  return keys;
}

/**
 * 시계는 Playwright 가짜 시계로 멈춰 두고 `fastForward`로만 흘린다: 살펴보기 15·17초가 기기 속도와 상관없이 정확하다.
 */
test(
  "섞고 키로 맞추면 결과가 뜬다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await installClock(page);
    await page.goto("/cube/solo");
    const main = page.locator("main[data-cube-phase]");
    await expect(
      page.locator("[data-cube-stage][data-input-ready]"),
    ).toBeVisible({ timeout: SCRAMBLE_TIMEOUT });
    await expect(main).toHaveAttribute("data-cube-phase", "free");
    // 시계를 멈춘다: 이제 시간은 fastForward로만 흘러, 부하로 늦어져도 살펴보기가 DNF로 흐르지 않는다
    await pauseClock(page);

    await page.locator("[data-cube-scramble-button]").click();
    const scramble = page.locator("[data-cube-scramble]");
    await expect(main).toHaveAttribute("data-cube-phase", "inspect", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    const text = (await scramble.getAttribute("data-cube-scramble")) ?? "";
    expect(text.split(" ").length).toBeGreaterThan(10);
    await shot(page, "solo-inspect", info.project.name);

    // 키보드 조작은 데스크톱만

    // 살펴보기 중 큐브 돌리기는 시간을 열지 않고 수로 세지 않는다
    const moves = page.locator("[data-cube-moves]");
    await page.keyboard.press("KeyY");
    await page.keyboard.press("Shift+KeyY");
    await expect(main).toHaveAttribute("data-cube-phase", "inspect");
    await expect(moves).toHaveText("0");

    // 15초를 넘겨 시작하면 +2(17초 전까지는 살펴보기가 이어진다)
    await page.clock.fastForward(16_000);
    await expect(main).toHaveAttribute("data-cube-phase", "inspect");

    const keys = inverseKeys(text);
    // 첫 면 돌리기로 시간이 시작되고 수가 는다. 수 흐름 띠에 그 수가 뜬다(docs/51 1-1)
    await page.keyboard.press(keys[0] as string);
    await expect(main).toHaveAttribute("data-cube-phase", "solving");
    await expect(moves).toHaveText("1");
    await expect(page.locator("[data-cube-flow-moves]")).not.toHaveAttribute(
      "data-cube-flow-moves",
      "",
    );
    for (const k of keys.slice(1, -1)) await page.keyboard.press(k);
    // 한 수 남은 큐브: 이정표 칩이 켜지고(면 하나만 어긋남 = 십자·두 층 등), 완성까지 1수, 막대는 거의 끝
    await expect(page.locator("[data-cube-milestones]")).toBeVisible();
    // 한꺼번에 켜진 것은 칩 하나에 「가장 나아간 단계 +n」으로 한 줄
    const chip = page.locator("[data-milestone]").first();
    await expect(chip).toHaveAttribute("data-milestone", /(^|\+)cross(\+|$)/);
    await expect(chip).toContainText(/\+\d+/);
    const chipBox = await chip.boundingBox();
    expect(chipBox?.height ?? 99).toBeLessThan(30);
    await expect(page.locator("[data-cube-near]")).toHaveAttribute(
      "data-cube-near",
      "1",
    );
    await expect(page.locator("[data-cube-progress]")).toHaveAttribute(
      "data-cube-progress",
      "19.5",
    );
    await expectStageOnScreen(page);
    await shot(page, "solo-near", info.project.name);
    await page.keyboard.press(keys.at(-1) as string);

    const result = page.locator("[data-cube-result]");
    await expect(result).toBeVisible();
    await expect(result).toContainText("(+2)");
    await expect(main).toHaveAttribute("data-cube-phase", "done");
    await expect(moves).toHaveText(String(keys.length));
    await expect(page.locator("[data-cube-records] li")).toHaveCount(1);
    // 기록에 입력 방식(실물 키보드)과 살펴보기, 다시 확인할 재료(섞기·수와 시각)가 남는다(docs/47 14-4)
    const saved = await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("cube.records.v1") ?? "{}")[
          "solo-3"
        ][0],
    );
    expect(saved).toMatchObject({
      inputs: ["keyboard"],
      inspection: true,
      scramble: text,
    });
    expect(saved.replay.split(" ").length).toBeGreaterThanOrEqual(keys.length);
    // 결과 상자: 구간 기록(다 맞춘 순간 = 윗층)과 이 섞기의 짧은 풀이
    await expect(page.locator("[data-cube-splits]")).toHaveAttribute(
      "data-cube-splits",
      /(^| )ll$/,
    );
    await expect(page.locator("[data-cube-short]")).toBeVisible({
      timeout: SCRAMBLE_TIMEOUT,
    });
    await expect(page.locator("[data-cube-progress]")).toHaveAttribute(
      "data-cube-progress",
      "20",
    );
    await shot(page, "solo-done", info.project.name);
  },
);

/**
 * 흐름 콤보·구간 골드·개인 최고(docs/51 2-1·2-2). 섞기 씨앗을 고정해(`crypto.getRandomValues`) 같은 섞기를 두 번 푼다:
 * 첫 판은 수마다 1.5초 쉬어(콤보 없음, 견줄 기록 없어 골드 없음), 둘째 판은 0.15초 간격으로 빨리(콤보, 모든 구간 골드,
 * 개인 최고). 같은 섞기를 같은 수로 푸니 두 판의 칩(구간)이 같다.
 */
test(
  "흐름 콤보와 구간 골드: 같은 섞기를 더 빨리 풀면 칩이 금색, 개인 최고",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    // 휴대폰 세로와 데스크톱으로 본다
    await page.addInitScript(() => {
      const original = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = <T extends ArrayBufferView | null>(a: T): T => {
        if (a instanceof Uint32Array && a.length === 1) {
          a[0] = 20_261_105;
          return a;
        }
        return original(a as never) as T;
      };
    });
    await installClock(page);
    await page.goto("/cube/solo");
    const main = page.locator("main[data-cube-phase]");
    await expect(
      page.locator("[data-cube-stage][data-input-ready]"),
    ).toBeVisible({ timeout: SCRAMBLE_TIMEOUT });
    await pauseClock(page);

    const solve = async (gap: number) => {
      await page.locator("[data-cube-scramble-button]").click();
      await expect(main).toHaveAttribute("data-cube-phase", "inspect", {
        timeout: SCRAMBLE_TIMEOUT,
      });
      const text =
        (await page
          .locator("[data-cube-scramble]")
          .getAttribute("data-cube-scramble")) ?? "";
      const keys = inverseKeys(text);
      for (const [i, k] of keys.entries()) {
        if (i > 0) await page.clock.fastForward(gap);
        await page.keyboard.press(k);
        if (i === keys.length - 2) return { text, last: keys.at(-1) as string };
      }
      throw new Error("수가 너무 적다");
    };

    // 첫 판: 느리게. 콤보는 뜨지 않고, 견줄 옛 기록이 없어 골드·개인 최고도 없다
    const first = await solve(1_500);
    const combo = page.locator("[data-cube-combo]");
    await expect(combo).toHaveCount(0);
    await expect(page.locator("[data-milestone]").first()).toBeVisible();
    await expect(page.locator("[data-milestone][data-gold]")).toHaveCount(0);
    await page.clock.fastForward(1_500);
    await page.keyboard.press(first.last);
    await expect(main).toHaveAttribute("data-cube-phase", "done");
    await expect(page.locator("[data-cube-pb]")).toHaveCount(0);
    await expect(page.locator("[data-cube-splits]")).toHaveAttribute(
      "data-cube-gold-splits",
      "",
    );

    // 둘째 판: 같은 섞기를 빨리. 이어 친 수가 띠 끝에 「콤보 n」, 칩은 금색
    const second = await solve(150);
    expect(second.text).toBe(first.text);
    await expect(combo).toBeVisible();
    expect(Number(await combo.getAttribute("data-cube-combo"))).toBeGreaterThan(
      10,
    );
    await expect(page.locator("[data-cube-flow]")).toHaveAttribute(
      "data-combo-level",
      /[2-4]/,
    );
    await expect(
      page.locator("[data-milestone][data-gold]").first(),
    ).toBeVisible();
    // 콤보 숫자는 띠 안(화면 폭 안)에 있다
    const box = await combo.boundingBox();
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(
      (page.viewportSize()?.width ?? 0) + 0.5,
    );
    await shot(page, "solo-combo-gold", info.project.name);
    await page.clock.fastForward(150);
    await page.keyboard.press(second.last);
    await expect(main).toHaveAttribute("data-cube-phase", "done");
    await expect(page.locator("[data-cube-pb]")).toBeVisible();
    await expect(page.locator("[data-cube-splits]")).not.toHaveAttribute(
      "data-cube-gold-splits",
      "",
    );
    await expect(page.locator("[data-cube-best-combo]")).toBeVisible();
    if (info.project.name === "desktop") await expectStageOnScreen(page);
    // 결과 상자(구간 기록·골드)가 화면 폭을 넘지 않는다
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
    await shot(page, "solo-gold-done", info.project.name);
    // 멈추면(1초 넘게) 콤보는 사라진다
    await page.clock.fastForward(1_100);
    await expect(combo).toHaveCount(0);
  },
);

test(
  "수 흐름 띠: 같은 면은 합치고, 되돌리면 지우고, 휴대폰은 큐브 위에 겹친다",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    // 휴대폰 세로와 데스크톱으로 본다
    await page.goto("/cube/solo");
    await expect(
      page.locator("[data-cube-stage][data-input-ready]"),
    ).toBeVisible({ timeout: SCRAMBLE_TIMEOUT });
    const buttons = page.locator("[data-cube-buttons]");
    const flow = page.locator("[data-cube-flow-moves]");
    await buttons.getByRole("button", { name: "R", exact: true }).click();
    await buttons.getByRole("button", { name: "R", exact: true }).click();
    await buttons.getByRole("button", { name: "U", exact: true }).click();
    await expect(flow).toHaveAttribute("data-cube-flow-moves", "R2 U");
    await buttons.getByRole("button", { name: "되돌리기" }).click();
    await expect(flow).toHaveAttribute("data-cube-flow-moves", "R2");
    // 띠는 화면 폭을 넘지 않는다. 휴대폰은 큐브 칸 위쪽 가장자리에 겹치고, 데스크톱은 큐브 위 한 줄
    const strip = await page.locator("[data-cube-flow]").boundingBox();
    const stage = await page.locator("[data-cube-stage]").boundingBox();
    const width = page.viewportSize()?.width ?? 0;
    expect(strip && stage).toBeTruthy();
    if (!strip || !stage) return;
    expect(strip.x).toBeGreaterThanOrEqual(0);
    expect(strip.x + strip.width).toBeLessThanOrEqual(width + 0.5);
    if (info.project.name === "phone-portrait") {
      expect(strip.y).toBeLessThanOrEqual(stage.y + 1);
      expect(strip.y + strip.height).toBeGreaterThan(stage.y);
    } else {
      expect(strip.y + strip.height).toBeLessThanOrEqual(stage.y + 1);
      await expectStageOnScreen(page);
    }
    await shot(page, "solo-flow", info.project.name);
  },
);

/** 공식 덩어리 ×n(docs/51 2-1). 시계를 멈춰 두어 수 사이가 늘 1초 안쪽이다 */
test(
  "공식 덩어리: R U R′ U′를 이어 치면 띠 끝에 ×2, ×3, 멈추면 사라진다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await installClock(page);
    await page.goto("/cube/solo");
    await expect(
      page.locator("[data-cube-stage][data-input-ready]"),
    ).toBeVisible({ timeout: SCRAMBLE_TIMEOUT });
    await pauseClock(page);
    const chunk = page.locator("[data-cube-chunk]");
    const sexy = async () => {
      for (const k of ["KeyR", "KeyU", "Shift+KeyR", "Shift+KeyU"]) {
        await page.clock.fastForward(200);
        await page.keyboard.press(k);
      }
    };
    await sexy();
    await expect(chunk).toHaveCount(0);
    await sexy();
    await expect(chunk).toHaveAttribute("data-cube-chunk", "2");
    await expect(chunk).toHaveText("×2");
    await sexy();
    await expect(chunk).toHaveAttribute("data-cube-chunk", "3");
    await shot(page, "solo-chunk", info.project.name);
    await page.clock.fastForward(1_100);
    await expect(chunk).toHaveCount(0);
  },
);

/**
 * 내 해법 고르기·이론 최고(docs/51 1-2·2-2). 옛 기록 둘(CFOP 단계 구간)을 넣어 두고 CFOP을 고르면 기록 칸에 구간마다의
 * 최고를 더한 이론 최고가 뜬다(2.00 + 3.00 + 3.00 + 3.00 + 4.00 + 4.00 + 2.00 = 21.00). 맞추는 동안 칩은 CFOP 단계만.
 */
test(
  "내 해법: CFOP을 고르면 칩은 CFOP 단계만, 기록 칸에 이론 최고",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    await page.addInitScript(() => {
      if (localStorage.getItem("cube.records.v1")) return;
      const rec = (at: number, ms: number, splits: string) => ({
        at,
        n: 3,
        mode: "solo",
        ms,
        penalty: 0,
        moves: 55,
        scramble: "R U R' U'",
        splits,
      });
      localStorage.setItem(
        "cube.records.v1",
        JSON.stringify({
          "solo-3": [
            rec(
              2,
              25_000,
              "cross@2000 f2l1@6000 roux1@6000 f2l2@10000 f2l3@14000 layer1@18000 layer2@18000 oll@22000 ll@25000",
            ),
            rec(
              1,
              23_000,
              "cross@3000 f2l1@6000 f2l2@9000 f2l3@12000 layer1@16000 layer2@16000 oll@21000 ll@23000",
            ),
          ],
        }),
      );
    });
    await installClock(page);
    await page.goto("/cube/solo");
    const main = page.locator("main[data-cube-phase]");
    await expect(
      page.locator("[data-cube-stage][data-input-ready]"),
    ).toBeVisible({ timeout: SCRAMBLE_TIMEOUT });
    await pauseClock(page);

    // 자동은 판마다 길이 달라 이론 최고가 없다
    const theory = page.locator("[data-cube-theory]");
    await expect(theory).toHaveCount(0);
    const method = page.locator("select[data-cube-method]");
    await method.selectOption("cfop");
    await expect(theory).toHaveAttribute("data-cube-theory", "21000");
    await expect(theory).toContainText("21.00");
    await expect(page.locator("[data-cube-theory-part]")).toHaveCount(7);

    // 맞추는 동안 칩은 CFOP 단계만(첫 블록·EOLine·코너 8·첫 층은 숨는다)
    await page.locator("[data-cube-scramble-button]").click();
    await expect(main).toHaveAttribute("data-cube-phase", "inspect", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    const text =
      (await page
        .locator("[data-cube-scramble]")
        .getAttribute("data-cube-scramble")) ?? "";
    const keys = inverseKeys(text);
    for (const k of keys.slice(0, -1)) await page.keyboard.press(k);
    const chips = page.locator("[data-milestone]");
    await expect(chips.first()).toBeVisible();
    for (const id of await chips.evaluateAll((els) =>
      els.map((e) => e.getAttribute("data-milestone") ?? ""),
    ))
      expect(id).not.toMatch(/roux|eoline|corners|layer1/);
    await shot(page, "solo-method", info.project.name);
    await page.keyboard.press(keys.at(-1) as string);
    await expect(main).toHaveAttribute("data-cube-phase", "done");

    // 고른 해법은 새로 고쳐도 남고, 2×2는 고를 것이 하나라 고르기가 없다
    await page.reload();
    await expect(page.locator("select[data-cube-method]")).toHaveValue("cfop");
    await pickSize(page, "[data-cube-size]", 2);
    await expect(page.locator("select[data-cube-method]")).toHaveCount(0);
  },
);

/**
 * 4×4 야우(docs/47 8-8 「내 해법」). 야우는 4×4에서만 고른다. 옛 4×4 기록 하나(야우 단계 구간, 층별 단계도 함께
 * 지남)를 넣어 두고 야우를 고르면 이론 최고가 야우 여덟 단계(센터 둘 → … → 윗층)의 구간을 더한 값이다.
 */
test(
  "내 해법: 4×4에서 야우를 고르면 이론 최고가 야우 단계를 따른다",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    await page.addInitScript(() => {
      if (localStorage.getItem("cube.records.v1")) return;
      localStorage.setItem(
        "cube.records.v1",
        JSON.stringify({
          "solo-4": [
            {
              at: 1,
              n: 4,
              mode: "solo",
              ms: 190_000,
              penalty: 0,
              moves: 300,
              scramble: "R U R' U'",
              splits:
                "centers2@10000 cross3@25000 centers@60000 cross@75000 edges@120000 f2l1@130000 layer1@150000 layer2@160000 oll@175000 ll@190000",
            },
          ],
        }),
      );
    });
    await installClock(page);
    await page.goto("/cube/solo");
    await expect(
      page.locator("[data-cube-stage][data-input-ready]"),
    ).toBeVisible({ timeout: SCRAMBLE_TIMEOUT });
    await pauseClock(page);
    const method = page.locator("select[data-cube-method]");
    const yau = method.locator("option[value=yau]");
    // 3×3에는 야우가 없다
    await expect(yau).toHaveCount(0);

    await pickSize(page, "[data-cube-size]", 4);
    await expect(
      page.locator("[data-cube-stage][data-input-ready]"),
    ).toBeVisible({ timeout: SCRAMBLE_TIMEOUT });
    await expect(yau).toHaveText("야우");
    await method.selectOption("yau");
    const theory = page.locator("[data-cube-theory]");
    await expect(theory).toHaveAttribute("data-cube-theory", "190000");
    await expect(page.locator("[data-cube-theory-part]")).toHaveText([
      /센터 둘/,
      /십자 셋/,
      /센터/,
      /십자/,
      /엣지 짝/,
      /둘째 층/,
      /윗면/,
      /윗층/,
    ]);
    await shot(page, "solo-method-yau", info.project.name);

    // 5×5에는 야우 풀이가 없어 고르기에도 없고, 고른 야우는 자동으로 보인다
    await pickSize(page, "[data-cube-size]", 5);
    await expect(method).toHaveValue("auto");
    await expect(yau).toHaveCount(0);
  },
);

test(
  "블라인드: 외운 뒤 시작하면 모두 가려지고, 맞추지 않고 끝내면 DNF",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 키보드 조작은 데스크톱만
    await page.goto("/cube/blind");
    const main = page.locator("main[data-cube-phase]");
    await expect(
      page.locator("[data-cube-stage][data-input-ready]"),
    ).toBeVisible({ timeout: SCRAMBLE_TIMEOUT });
    await page.locator("[data-cube-scramble-button]").click();
    await expect(main).toHaveAttribute("data-cube-phase", "memo", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    await shot(page, "blind-memo", info.project.name);
    await page.keyboard.press("Space");
    await expect(main).toHaveAttribute("data-cube-phase", "blindSolve");
    await shot(page, "blind-hidden", info.project.name);
    await page.keyboard.press("Space");
    await expect(main).toHaveAttribute("data-cube-phase", "done");
    await expect(page.locator("[data-cube-result]")).toContainText("DNF");
    await expect(page.locator("[data-cube-records] li")).toHaveCount(1);
    // 블라인드 기록은 혼자 맞추기와 따로 쌓인다는 것이 제목에 보인다
    await expect(page.locator("[data-cube-records-title]")).toHaveText(
      "3×3 블라인드 기록",
    );
    await shot(page, "blind-done", info.project.name);
  },
);

test(
  "혼자 맞추기: 키 그림 접기·거울 끄기는 새로 고쳐도 남는다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 키 그림 접기는 데스크톱만
    await page.goto("/cube/solo");
    await expect(
      page.locator("[data-cube-stage][data-input-ready]"),
    ).toBeVisible({ timeout: SCRAMBLE_TIMEOUT });
    // 거울 스위치는 3D 장면에 있다. 보이는 첫 장까지 기다린다(그 전에는 GPU 없는 CI에서 페이지가 몇 초 멈춘다)
    const canvas = page.locator("[data-cube-stage] [data-cube-canvas]");
    await cubeDrawn(canvas);
    const keys = page.locator("[data-cube-keys-wrap]");
    const back = page.locator('[data-back-toggle="mirror"]');
    await expect(keys).toBeVisible();
    // 거울은 켜고 끄는 스위치(한 번 누르는 단추와 다른 꼴)
    await expect(back).toHaveAttribute("role", "switch");
    await expect(back).toHaveAttribute("aria-checked", "true");
    await page.getByRole("button", { name: "키 그림 접기" }).click();
    await back.click();
    await expect(keys).toBeHidden();
    await expect(back).toHaveAttribute("aria-checked", "false");
    await page.reload();
    await expect(
      page.locator("[data-cube-stage][data-input-ready]"),
    ).toBeVisible({ timeout: SCRAMBLE_TIMEOUT });
    await cubeDrawn(canvas);
    await expect(keys).toBeHidden();
    await expect(back).toHaveAttribute("aria-checked", "false");
    await expect(
      page.getByRole("button", { name: "키 그림 펴기" }),
    ).toBeVisible();
    await shot(page, "solo-folded", info.project.name);
  },
);

test(
  "설정: 키 배치 「사용자」를 고르면 키 편집기가 열린다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 키보드 조작은 데스크톱만
    await page.goto("/cube/settings");
    await page.getByRole("button", { name: "사용자", exact: true }).click();
    await expect(page.locator("[data-keymap-editor]")).toBeVisible();
    await shot(page, "settings", info.project.name);
    // 긴 동작 이름(「뒤 살짝 보기(누르는 동안)」)은 자르지 않고 낱말 사이에서 줄을 바꾼다
    const commands = page.locator('[data-keymap-group="command"]');
    await commands.locator("summary").click();
    const names = commands.locator("[data-action-name]");
    await expect(names.first()).toBeVisible();
    expect(await cutTexts(commands)).toEqual([]);
    await shot(page, "settings-names", info.project.name);
    // 긴 키를 지정한 줄과 키를 기다리는 줄(단추 글이 길어진다)에서도, 두 칸이 가장 좁은 768px와 가장 좁은 휴대폰에서도
    // 「비우기」가 줄 밖으로 나가지 않는다
    await commands.locator('[data-assign="scramble"]').click();
    await page.keyboard.press("Control+Shift+Enter");
    await expect(
      commands.getByRole("button", { name: "Ctrl+Shift+Enter ×" }),
    ).toBeVisible();
    await commands.locator('[data-assign="reset"]').click();
    for (const width of [1280, 768, 320]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(commands.locator('[data-assign="reset"]')).toHaveText(
        "키 기다리는 중",
      );
      await widenText(commands);
      await shot(page, `settings-waiting-${width}`, info.project.name);
      const { checked, broken } = await brokenWords(names);
      expect(checked, `${width}px`).toBeGreaterThan(0);
      expect(broken, `${width}px`).toEqual([]);
      // 이름 끝의 괄호 풀이는 한 덩이로 내려간다(「뒤 살짝 보기 / (누르는 동안)」)
      const notes = commands.locator("[data-name-note]");
      expect(await notes.count()).toBeGreaterThan(0);
      for (const { lines } of await renderedLinesAll(notes))
        expect(lines, `${width}px`).toHaveLength(1);
      await expect(commands.locator("li")).not.toHaveCount(0);
      const spills = await commands
        .locator("li")
        .evaluateAll((rows) =>
          rows
            .filter((r) => r.scrollWidth > r.clientWidth + 1)
            .map((r) => r.textContent),
        );
      expect(spills, `${width}px`).toEqual([]);
    }
  },
);

test(
  "섞기 연출: 섞기 수를 하나씩 빠르게 돌린 뒤 살펴보기를 재고, 연출 중 키는 바로 끝내 그 수부터. 6×6은 짧은 연출",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await installClock(page);
    await page.goto("/cube/solo");
    const main = page.locator("main[data-cube-phase]");
    await expect(
      page.locator("[data-cube-stage][data-input-ready]"),
    ).toBeVisible({ timeout: SCRAMBLE_TIMEOUT });
    // 시계를 멈추기 전에 보이는 첫 장까지(멈춘 뒤에는 첫 장 확인이 돌지 않아, 그 멈춤이 시험 한가운데로 온다)
    await cubeDrawn(page.locator("[data-cube-canvas]"));
    await pauseClock(page);
    const clock = page.locator("[data-cube-clock]");
    const showing = async () =>
      (await main.getAttribute("data-scramble-show")) === "on";

    await page.locator("[data-cube-scramble-button]").click();
    await expect(main).toHaveAttribute("data-scramble-show", "on", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    await expect(main).toHaveAttribute("data-cube-phase", "inspect");
    const atStart = await clock.textContent();
    await page.clock.fastForward(400);
    await shot(page, "solo-scramble-moves", info.project.name);
    // 연출 동안 살펴보기 시계는 서 있다
    await expect(clock).toHaveText(atStart ?? "");
    await fastForwardUntil(page, async () => !(await showing()), {
      step: 100,
    });
    await shot(page, "solo-scramble-moves-done", info.project.name);
    // 살펴보기는 연출이 끝난 때부터: 7.5초 뒤는 아직 8초 전 색, 1초 더 가면 8초 넘은 색
    await page.clock.fastForward(7_500);
    await expect(clock).toHaveClass(/text-sky-300/);
    await page.clock.fastForward(1_000);
    await expect(clock).toHaveClass(/text-amber-300/);

    // 연출 중 키(Enter로 다시 섞은 뒤): 바로 끝내고 그 수가 첫 수
    await page.keyboard.press("Enter");
    await expect(main).toHaveAttribute("data-scramble-show", "on", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    const text =
      (await page
        .locator("[data-cube-scramble]")
        .getAttribute("data-cube-scramble")) ?? "";
    await page.keyboard.press(inverseKeys(text)[0] as string);
    await expect(main).not.toHaveAttribute("data-scramble-show", /on/);
    await expect(main).toHaveAttribute("data-cube-phase", "solving");
    await expect(page.locator("[data-cube-moves]")).toHaveText("1");

    // 6×6: 크기와 상관없이 0.5초 짧은 연출. 새 장면은 시계를 감으며 보이는 첫 장까지 기다린다
    await pickSize(page, "[data-cube-size]", 6);
    await cubeDrawnPaused(
      page,
      page.locator("[data-cube-canvas][data-cube-ready]"),
    );
    await page.locator("[data-cube-scramble-button]").click();
    await expect(main).toHaveAttribute("data-scramble-show", "on", {
      timeout: SCRAMBLE_TIMEOUT,
    });
    await page.clock.fastForward(200);
    await shot(page, "solo-scramble-spin", info.project.name);
    await page.clock.fastForward(200);
    expect(await showing()).toBe(true);
    await fastForwardUntil(page, async () => !(await showing()), {
      step: 100,
    });
  },
);
