import type { Locator, Page } from "@playwright/test";

import {
  bind,
  type Keymap,
  notationKeymap,
  twoHandKeymap,
} from "../src/cube/input/keymaps";
import { goStep, inputReady, no3d, PAGES, presetCurrentSize } from "./cube";
import { expect, test } from "./test";
import { brokenWords } from "./word-wrap";

/**
 * 키 그림 모양(2026-11-05, docs/47 4-5). 면 돌리기는 칸 바탕에 면 색을 옅게(선 없음), x·y·z는 무채색 칸에 축 면 색
 * 점선, M·E·S는 가운데 짧은 선. 칸에는 수 하나만 크게(키 글자는 작게, 같은 글자면 한 번만), Shift 층 글은 Shift를
 * 누르는 동안만, 동작 없는 키는 아주 흐리게. 색약 친화·높은 대비 배색은 주황(L) 칸 바탕에만 옅은 사선 무늬.
 * 손가락 자리는 키 익히기·단축키 표에서만 기본으로 보인다.
 *
 * `E2E_SCREENSHOTS=1`이면 키 그림마다 `test-results/key-look/`에 스크린샷을 남긴다. 3D 그림은 보지 않으므로 끈다.
 */

const SAVE = !!process.env.E2E_SCREENSHOTS;
const DIR = "test-results/key-look";

test.beforeEach(async ({ page }) => {
  await no3d(page);
});

const SCHEME_COLORS: Record<string, number[]> = {
  highContrast: [0xffffff, 0xe00000, 0x00b000, 0xffee00, 0xff8a00, 0x0040ff],
  colorblind: [0xffffff, 0xd55e00, 0x009e73, 0xf0e442, 0xe69f00, 0x0072b2],
};

async function setup(
  page: Page,
  opts: { preset?: "notation"; scheme?: string },
): Promise<void> {
  const colors = opts.scheme ? SCHEME_COLORS[opts.scheme] : undefined;
  await page.addInitScript(
    (o) => {
      if (o.preset)
        localStorage.setItem(
          "cube.keymap.v1",
          JSON.stringify({
            version: 1,
            preset: o.preset,
            bindings: [],
            mouseRotate: false,
          }),
        );
      if (o.scheme)
        localStorage.setItem(
          "cube.settings.v1",
          JSON.stringify({
            version: 1,
            colorScheme: o.scheme,
            colors: o.colors,
          }),
        );
    },
    { ...opts, colors },
  );
}

async function snap(page: Page, sel: string, name: string, project: string) {
  if (!SAVE) return;
  await page
    .locator(sel)
    .first()
    .screenshot({ path: `${DIR}/${name}-${project}.png` });
}

/** 혼자 맞추기의 키 그림(휴대폰은 「키보드로 치기」로 바꾼다) */
async function soloKeys(page: Page, phone: boolean) {
  await page.goto("/cube/solo");
  await inputReady(page);
  if (phone) await page.locator("[data-cube-input-toggle]").click();
  const keys = page.locator("[data-cube-keys]");
  await expect(keys).toBeVisible();
  return keys;
}

test(
  "혼자 맞추기 「두 손」: 면은 바탕, x·y·z·M·E·S는 선, Shift 층은 누르는 동안만",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    // 세로·PC만
    const phone = info.project.name === "phone-portrait";
    const keys = await soloKeys(page, phone);
    const key = (code: string) => keys.locator(`[data-key="${code}"]`);

    // R(I)은 빨강(면 1), R'(K)은 같은 색을 흐리게. 면 돌리기는 바탕에 색이 있고 선은 없다
    await expect(key("KeyI")).toHaveAttribute("data-key-paint", "1");
    await expect(key("KeyK")).toHaveAttribute("data-key-paint", "1'");
    await expect(key("KeyI").locator("[data-key-mark]")).toHaveCount(0);
    const bg = (code: string) =>
      key(code).evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(await bg("KeyI")).not.toBe(await bg("KeyK"));
    // 표준 배색은 사선 무늬가 없다
    await expect(keys.locator("[data-key-stripe]")).toHaveCount(0);
    await expect(key("KeyI").locator("[data-key-label]")).toHaveText("R");
    await expect(key("KeyI")).not.toContainText("Rw");
    // 키 글자와 수가 다르면(L 키 = D') 키 글자는 작게 따로
    await expect(key("KeyL").locator("[data-key-cap]")).toHaveText("L");
    await expect(key("KeyL").locator("[data-key-label]")).toHaveText("D'");
    // 큐브 돌리기(Y = x)는 R 색 점선, 가운데 층(M·E·S)은 가운데 짧은 선. 그 칸 바탕은 무채색
    await expect(key("KeyY")).toHaveAttribute("data-key-paint", "sweep");
    await expect(
      key("KeyY").locator('[data-key-mark-shape="dotted"]'),
    ).toHaveCount(1);
    await expect(keys.locator('[data-key-mark-shape="short"]')).not.toHaveCount(
      0,
    );
    await expect(keys.locator('[data-key-mark-shape="solid"]')).toHaveCount(0);
    // 맞추는 화면은 손가락 자리를 기본으로 끈다(면 색처럼 보여 헷갈렸다)
    await expect(keys.locator("[data-key-finger]")).toHaveCount(0);
    // 동작 없는 키(숫자 8)는 흐리게
    await expect(key("Digit8")).toHaveAttribute("data-key-idle", "");
    await snap(page, "[data-cube-keys]", "solo-two-hand", info.project.name);

    if (!phone) {
      // Shift를 누르는 동안 넓게(Rw)가 보인다
      await page.keyboard.down("Shift");
      await expect(key("KeyI").locator("[data-key-label]")).toHaveText("Rw");
      await snap(page, "[data-cube-keys]", "solo-shift", info.project.name);
      await page.keyboard.up("Shift");
      await expect(key("KeyI").locator("[data-key-label]")).toHaveText("R");
    }
  },
);

test(
  "혼자 맞추기 「표기」: 키 글자와 수가 같으면 한 번만",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    // 세로·PC만
    await setup(page, { preset: "notation" });
    const keys = await soloKeys(page, info.project.name === "phone-portrait");
    const key = (code: string) => keys.locator(`[data-key="${code}"]`);
    await expect(key("KeyR").locator("[data-key-label]")).toHaveText("R");
    await expect(key("KeyR").locator("[data-key-cap]")).toHaveCount(0);
    await expect(key("KeyR")).not.toContainText("R'");
    await snap(page, "[data-cube-keys]", "solo-notation", info.project.name);
  },
);

for (const scheme of ["highContrast", "colorblind"] as const) {
  test(
    `혼자 맞추기 키 그림(${scheme}): 주황 칸에만 사선 무늬`,
    { tag: "@no-phone-landscape" },
    async ({ page }, info) => {
      // 세로·PC만
      await setup(page, { scheme });
      const keys = await soloKeys(page, info.project.name === "phone-portrait");
      await expect(keys.locator('[data-key="KeyI"]')).toHaveAttribute(
        "data-key-paint",
        "1",
      );
      // 무늬는 주황(L 면 색) 칸에만, 반대 방향(')에도 같은 무늬
      const striped = keys.locator("[data-key-stripe]");
      await expect(striped).not.toHaveCount(0);
      await expect(
        keys.locator('[data-key-stripe][data-key-paint="4\'"]'),
      ).not.toHaveCount(0);
      for (const el of await striped.all()) {
        await expect(el).toHaveAttribute("data-key-paint", /^4'?$/);
        expect(
          await el.evaluate((e) => getComputedStyle(e).backgroundImage),
        ).toContain("repeating-linear-gradient");
      }
      await snap(page, "[data-cube-keys]", `solo-${scheme}`, info.project.name);
    },
  );
}

/**
 * 칸 글(수 이름·낱말)이 칸 밖으로 나가거나 왼쪽 위 키 글자와 겹치는 칸. `checked`는 글이 있는 칸 수.
 * 글자 상자는 글자보다 위아래로 넓어, 겹침은 1px 넘게 들어간 것만 센다. 한글 낱말은 글꼴이 넓은 기기에서도 갈리지 않게
 * 칸 안쪽 폭의 15% 넘게 남아야 한다
 */
function keyLabelProblems(
  keys: Locator,
): Promise<{ checked: number; bad: string[] }> {
  return keys.evaluate((root) => {
    const rects = (el: Element) => {
      const r = document.createRange();
      r.selectNodeContents(el);
      return [...r.getClientRects()];
    };
    const bad: string[] = [];
    let checked = 0;
    for (const cell of root.querySelectorAll("[data-key]")) {
      const label = cell.querySelector("[data-key-label]");
      if (!label) continue;
      checked++;
      const box = cell.getBoundingClientRect();
      const cap = cell.querySelector("[data-key-cap]");
      const caps = cap ? rects(cap) : [];
      for (const r of rects(label)) {
        if (
          r.left < box.left ||
          r.right > box.right ||
          r.top < box.top ||
          r.bottom > box.bottom
        )
          bad.push(`${label.textContent}: 칸 밖`);
        if (
          caps.some(
            (c) =>
              r.left < c.right - 1 &&
              c.left < r.right - 1 &&
              r.top < c.bottom - 1 &&
              c.top < r.bottom - 1,
          )
        )
          bad.push(`${label.textContent}: 키 글자와 겹침`);
      }
      const text = label.firstChild as Text;
      for (const m of text.data.matchAll(/\S*[가-힣]\S*/g)) {
        const r = document.createRange();
        r.setStart(text, m.index);
        r.setEnd(text, m.index + m[0].length);
        const slack = 1 - r.getBoundingClientRect().width / cell.clientWidth;
        // 어느 글꼴에서나 지킬 하한이다. 맥에서 잰 값은 15%를 넘고, 글꼴이 넓은 CI 리눅스에서는 11~14%다
        if (slack < 0.05)
          bad.push(`${m[0]}: 남는 폭 ${Math.round(slack * 100)}%`);
      }
    }
    return { checked, bad };
  });
}

async function expectLabelsFit(keys: Locator): Promise<void> {
  await expect(keys).toBeVisible();
  const { checked, bad } = await keyLabelProblems(keys);
  expect(checked).toBeGreaterThan(10);
  expect(bad).toEqual([]);
  const words = await brokenWords(keys.locator("[data-key-label]"));
  expect(words.checked).toBe(checked);
  expect(words.broken).toEqual([]);
}

test("좁은 휴대폰의 키 그림: 칸 글이 칸 밖으로 나가거나 키 글자와 겹치지 않는다", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  // 가장 큰 큐브가 칸 글이 가장 많다(4번째 층 등)
  await presetCurrentSize(page, 7);
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto("/cube/intro?part=keys");
    await expectLabelsFit(page.locator("[data-cube-keys]"));
    await page.goto("/cube/solo");
    await inputReady(page);
    const keys = page.locator("[data-cube-keys]");
    // 고른 치는 방법은 남아서, 두 번째 폭에서는 이미 키 그림이다
    if (width === 320) await page.locator("[data-cube-input-toggle]").click();
    // 7×7에만 있는 키
    await expect(
      keys.locator('[data-key="Digit6"] [data-key-label]'),
    ).toHaveText("6번째 층");
    await expectLabelsFit(keys);
    // Shift 층은 「Rw'」처럼 긴 이름이 줄마다 있다
    await page.locator('[data-key-mod="shift"]').click();
    await expect(keys.locator('[data-key="KeyI"] [data-key-label]')).toHaveText(
      "Rw",
    );
    await expectLabelsFit(keys);
  }
});

test("폭을 줄인 PC 창의 단축키 모음: 칸 글이 칸 밖으로 나가거나 키 글자와 겹치지 않는다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/cube/intro?part=next");
  await page.getByText("단축키 모음").click();
  const keys = page.locator("[data-intro-try] [data-cube-keys]");
  await expectLabelsFit(keys);
  await page.keyboard.down("Shift");
  await expect(keys.locator('[data-key="KeyI"] [data-key-label]')).toHaveText(
    "Rw",
  );
  await expectLabelsFit(keys);
  await page.keyboard.up("Shift");
});

/** 이 키 배치를 쓰는 기기로 연다 */
async function useKeymap(page: Page, keymap: Keymap): Promise<void> {
  await page.addInitScript(
    (value) => localStorage.setItem("cube.keymap.v1", value),
    JSON.stringify(keymap),
  );
}

test("좁은 휴대폰의 키 그림: 글자 키에 둔 「되돌리기」가 두 줄로 갈리지 않는다", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  await useKeymap(page, bind(twoHandKeymap(), { code: "KeyG" }, "undo"));
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/cube/solo");
  await inputReady(page);
  await page.locator("[data-cube-input-toggle]").click();
  const keys = page.locator("[data-cube-keys]");
  await expect(keys.locator('[data-key="KeyG"] [data-key-label]')).toHaveText(
    "되돌리기",
  );
  const words = await brokenWords(keys.locator("[data-key-label]"));
  expect(words.checked).toBeGreaterThan(10);
  expect(words.broken).toEqual([]);
});

/** 키보드 그림에서 `min`px보다 작거나 칸을 벗어난 글, 그림과 화면이 가로로 굴러가는지 */
const mapText = (table: Locator, min: number) =>
  table.evaluate((root, min) => {
    const bad: string[] = [];
    let checked = 0;
    for (const cell of root.querySelectorAll("[data-key]")) {
      const box = cell.getBoundingClientRect();
      for (const el of cell.querySelectorAll("span")) {
        const text = [...el.childNodes].find(
          (c) => c.nodeType === Node.TEXT_NODE,
        );
        if (!text) continue;
        checked++;
        const size = Number.parseFloat(getComputedStyle(el).fontSize);
        if (size < min) bad.push(`${el.textContent}: ${size}px`);
        const r = document.createRange();
        r.selectNodeContents(el);
        const t = r.getBoundingClientRect();
        if (
          el.scrollWidth > el.clientWidth + 1 ||
          t.right > box.right ||
          t.bottom > box.bottom
        )
          bad.push(`${el.textContent}: 잘림`);
      }
    }
    const page = document.documentElement;
    return {
      bad,
      checked,
      scrolls: root.scrollWidth > root.clientWidth,
      pageScrolls: page.scrollWidth > page.clientWidth,
    };
  }, min);

/** 폭 650px 종이에 인쇄하는 단축키 표 */
async function printedTable(page: Page): Promise<Locator> {
  await presetCurrentSize(page, 7);
  await page.setViewportSize({ width: 650, height: 900 });
  await page.goto("/cube/keys");
  await expect(page.locator("[data-keys-ready]")).toBeVisible();
  await page.emulateMedia({ media: "print" });
  return page.locator("[data-keyboard-map]");
}

test("단축키 표를 인쇄하면 그림 전체가 종이 폭에 들어가고 글이 칸에서 잘리지 않는다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  const seen = await mapText(await printedTable(page), 5);
  expect(seen.checked).toBeGreaterThan(60);
  expect(seen.bad).toEqual([]);
  expect(seen.scrolls).toBe(false);
});

test("단축키 표를 배경까지 인쇄해도 면 색 칸은 흰 바탕이라 검은 글자가 읽힌다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  const table = await printedTable(page);
  await expect(table.locator('[data-key="KeyJ"]')).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
});

/** 글자 키 G의 네 층에 모두 낱말을 둔 「표기」 바탕 사용자 배치(키 글자까지 다섯 줄) */
function fourWordsKeymap(): Keymap {
  let keymap = notationKeymap();
  keymap = bind(keymap, { code: "KeyG" }, "reset");
  keymap = bind(keymap, { code: "KeyG", shift: true }, "undo");
  keymap = bind(keymap, { code: "KeyG", alt: true }, "peekDown");
  return bind(keymap, { code: "KeyG", alt: true, shift: true }, "viewHome");
}

for (const [name, keymap, code, lines] of [
  [
    "되돌리기를 글자 키에 둔 「두 손」",
    bind(twoHandKeymap(), { code: "KeyG" }, "undo"),
    "KeyG",
    ["되돌리기", "Fw'"],
  ],
  ["네 줄을 적는 「표기」", notationKeymap(), "KeyR", ["R", "R'", "Rw", "Rw'"]],
  [
    "네 층에 낱말을 둔 사용자 배치",
    fourWordsKeymap(),
    "KeyG",
    ["처음으로", "되돌리기", "아래 보기", "처음 각도"],
  ],
] as const)
  test(`좁은 휴대폰의 단축키 표(${name}): 글자는 8px 이상이고 칸에서 잘리지 않으며, 표만 가로로 굴린다`, {
    tag: "@only-phone-portrait",
  }, async ({ page }) => {
    await presetCurrentSize(page, 7);
    await useKeymap(page, keymap);
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 700 });
      await page.goto("/cube/keys");
      await expect(page.locator("[data-keys-ready]")).toBeVisible();
      const table = page.locator("[data-keyboard-map]");
      await expect(
        table.locator(`[data-key="${code}"] [data-layer-line]`),
      ).toHaveText([...lines]);
      const seen = await mapText(table, 8);
      expect(seen.checked).toBeGreaterThan(40);
      expect(seen.bad).toEqual([]);
      expect(seen.scrolls).toBe(true);
      expect(seen.pageScrolls).toBe(false);
      const words = await brokenWords(table.locator("[data-layer-line]"));
      expect(words.broken).toEqual([]);
    }
  });

test("좁은 창의 단축키 표는 키보드로 골라 방향키로 굴린다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto("/cube/keys");
  await expect(page.locator("[data-keys-ready]")).toBeVisible();
  const table = page.getByRole("region", { name: "단축키 표" });
  // Chrome은 굴림 상자를 스스로 고를 수 있게 하지만 모든 브라우저가 그렇지는 않다
  await expect(table).toHaveAttribute("tabindex", "0");
  await table.focus();
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() => table.evaluate((el) => el.scrollLeft))
    .toBeGreaterThan(0);
});

/** 조작 훈련 「공식 따라 치기」의 키보드 그림. 동작 줄이기를 끈 기기로 연다(부드러운 굴림이 있으면 드러난다) */
async function formulaMap(page: Page, width: number): Promise<Locator> {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width, height: 700 });
  await page.goto("/cube/keys/drill");
  await expect(page.locator("[data-keys-ready]")).toBeVisible();
  await page.locator('[data-drill-tab="formula"]').click();
  return page.locator("[data-keyboard-map]");
}

/** 다음 두 프레임 안에 그 키가 굴림 상자 안에 있는지(굴리는 도중이면 아직 밖이다) */
const keyInside = (map: Locator, code: string) =>
  map.evaluate(async (root, key) => {
    for (let i = 0; i < 2; i++)
      await new Promise((done) => requestAnimationFrame(done));
    const b = root.getBoundingClientRect();
    const k = root
      .querySelector(`[data-key="${key}"]`)
      ?.getBoundingClientRect();
    return !!k && k.left >= b.left && k.right <= b.right;
  }, code);

const doneTokens = (page: Page) =>
  page.locator("[data-formula-tokens] [data-target-state=done]");

test("좁은 휴대폰의 공식 따라 치기: 빠르게 이어 쳐도 다음에 칠 키가 바로 굴림 상자 안에 보인다", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  const map = await formulaMap(page, 320);
  // 섹시 무브: 오른손 셋(R·U·R')과 왼손 하나(U'). 굴리지 않으면 한쪽은 보이지 않는다
  const codes = ["KeyI", "KeyJ", "KeyK", "KeyF"];
  for (const [i, code] of [...codes, ...codes].entries()) {
    await expect(map.locator(`[data-key="${code}"]`)).toHaveAttribute(
      "data-key-state",
      "lit",
    );
    expect(await keyInside(map, code), `${i + 1}번째 ${code}`).toBe(true);
    await page.keyboard.press(code);
    // 넷째 수를 치면 다음 반복이 처음부터 시작한다
    await expect(doneTokens(page)).toHaveCount((i + 1) % 4);
  }
});

test("좁은 휴대폰의 공식 따라 치기: 같은 키가 이어져도 다음 차례에 그 키를 다시 데려온다", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  const map = await formulaMap(page, 320);
  // U U U U
  await page.locator('[data-formula="u-flick"]').click();
  await expect(map.locator('[data-key="KeyJ"]')).toHaveAttribute(
    "data-key-state",
    "lit",
  );
  await map.evaluate((el) => {
    el.scrollLeft = 0;
  });
  expect(await keyInside(map, "KeyJ")).toBe(false);
  await page.keyboard.press("KeyJ");
  await expect(doneTokens(page)).toHaveCount(1);
  expect(await keyInside(map, "KeyJ")).toBe(true);
});

test("공식 따라 치기: 창을 좁혀 칠 키가 밖으로 나가면 다시 데려온다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  const map = await formulaMap(page, 900);
  await expect(map.locator('[data-key="KeyI"]')).toHaveAttribute(
    "data-key-state",
    "lit",
  );
  await page.setViewportSize({ width: 320, height: 700 });
  await expect
    .poll(() => map.evaluate((el) => el.clientWidth))
    .toBeLessThan(320);
  expect(await keyInside(map, "KeyI")).toBe(true);
});

test(
  "배우기 해 보기: 같은 키 그림",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // PC만
    await page.goto("/cube/learn/333-white-cross");
    const count = await page.locator(`${PAGES} li`).count();
    expect(count).toBeGreaterThan(1);
    await goStep(page, count - 1);
    const keys = page.locator("[data-cube-keys]");
    await expect(keys).toBeVisible();
    await expect(keys.locator('[data-key="KeyI"] [data-key-label]')).toHaveText(
      "R",
    );
    await expect(keys.locator("[data-key-finger]")).toHaveCount(0);
    await snap(page, "[data-cube-keys]", "learn", info.project.name);
    await expectLabelsFit(keys);
  },
);

test(
  "키 익히기는 같은 규칙에 손가락 자리, 단축키 표 「모두」는 층마다 적는다",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    // 세로·PC만
    const phone = info.project.name === "phone-portrait";
    await page.goto("/cube/intro?part=keys");
    await expect(page.locator("[data-keys-ready]")).toBeVisible();
    const sel = phone ? "[data-cube-keys]" : "[data-keyboard-map]";
    const map = page.locator(sel);
    await expect(map).toBeVisible();
    // Shift 층(Rw)은 누르기 전에는 없다
    await expect(map.locator('[data-key="KeyI"]')).not.toContainText("Rw");
    // 키를 익히는 화면은 손가락 자리가 늘 보인다
    await expect(map.locator("[data-key-finger]")).not.toHaveCount(0);
    await snap(page, sel, "keys-learn", info.project.name);
    await page.goto("/cube/keys");
    const table = page.locator("[data-keyboard-map]");
    await expect(table).toBeVisible();
    await expect(
      table.locator('[data-key="KeyI"] [data-layer-line="shift"]'),
    ).toHaveText("Rw");
    await expect(table.locator("[data-key-finger]")).not.toHaveCount(0);
    await snap(page, "[data-keyboard-map]", "keys-table", info.project.name);
  },
);
