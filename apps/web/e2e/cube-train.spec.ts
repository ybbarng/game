import type { Page } from "@playwright/test";

import {
  goStep,
  inputReady,
  installClock,
  keysFor,
  no3d,
  pauseClock,
  shot,
  useNotationKeys,
} from "./cube";
import { expect, test } from "./test";

/** 켜고 끄는 공용 스위치(docs/standing-rules.md 3절): 이 이름의 스위치 하나가 누르면 켜짐·꺼짐이 바뀐다 */
async function expectSwitchFlips(page: Page, name: string | RegExp) {
  const sw = page.getByRole("switch", { name, exact: true });
  const was = await sw.isChecked();
  await sw.click();
  await expect(sw).toBeChecked({ checked: !was });
}

/**
 * 큐브 훈련(/cube/train)·핑거 트릭(/cube/fingers, docs/47 8절). 3D 그림은 보지 않으므로 끈다(`no3d`).
 */

test.beforeEach(({ page }) => no3d(page));

/** 지금 문제가 i번째(0부터)이고 키를 받는 상태가 될 때까지 */
async function atProblem(page: Page, i: number): Promise<string> {
  const main = page.locator("main[data-practice-stage]");
  await expect(main).toHaveAttribute("data-practice-index", String(i));
  await expect(main).toHaveAttribute("data-practice-phase", "play");
  return (await main.getAttribute("data-practice-answer")) as string;
}

test(
  "공식 연습: 따라 치기 한 판(틀린 수 하나 포함)",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await useNotationKeys(page);
    await page.goto("/cube/train?set=beginner-second");
    const main = page.locator("main[data-practice-stage]");
    await expect(main).toHaveAttribute(
      "data-practice-stage",
      "beginner-second",
    );
    await expect(main).toHaveAttribute("data-practice-mode", "follow");
    await atProblem(page, 0);
    await inputReady(page);
    // 키는 숨긴다: 키 그림(배치 안내 줄 포함)은 접힌 채 시작하고, 수 단추에는 표기만
    const keysWrap = page.locator("[data-cube-keys-wrap]");
    await expect(keysWrap).toBeHidden();
    await expect(page.locator("[data-cube-buttons]")).toBeVisible();
    await shot(page, "practice-follow", info.project.name);

    // 키보드 조작은 데스크톱만
    // 펴 볼 수는 있지만 기억하지 않는다(다시 열면 접혀 있다)
    const toggle = page.locator("[data-cube-keys-toggle]");
    await expect(toggle).toHaveText("키 그림 보기");
    await toggle.click();
    await expect(keysWrap).toBeVisible();
    await page.reload();
    await atProblem(page, 0);
    await inputReady(page);
    await expect(keysWrap).toBeHidden();
    const first = await atProblem(page, 0);
    // 앞에서 넣기·오른쪽에서 넣기·뒤집힌 엣지 모두 첫 수가 U·U'라 B는 늘 틀린 수
    expect(first).toMatch(/^U/);
    await page.keyboard.press("KeyB");
    const wrong = page.locator('[data-token-state="wrong"]');
    await expect(wrong).toHaveCount(1);
    // 그 한 수(U 또는 U')의 키만 보인다
    await expect(page.locator("[data-practice-wrong-keys]")).toContainText("U");
    await expect(main).toHaveAttribute("data-practice-combo", "0");
    await shot(page, "practice-wrong", info.project.name);

    for (let i = 0; i < 10; i++) {
      const answer = await atProblem(page, i);
      for (const k of keysFor(answer)) await page.keyboard.press(k);
    }
    const summary = page.locator("[data-practice-summary]");
    await expect(summary).toBeVisible();
    await expect(main).toHaveAttribute("data-practice-phase", "over");
    // 틀린 수가 하나라 100%가 아니고, 그 뒤 아홉을 깨끗하게 이었다
    await expect(summary.locator('[data-stat="accuracy"] dd')).not.toHaveText(
      "100%",
    );
    await expect(summary.locator('[data-stat="combo"] dd')).toHaveText("9");
    await expect(summary.locator("[data-practice-slow] li")).not.toHaveCount(0);
    await shot(page, "practice-summary", info.project.name);
  },
);

test(
  "공식 연습: 보고 치기는 공식을 펼치면 콤보가 끊긴다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await useNotationKeys(page);
    await page.goto("/cube/train?set=beginner-yellow-cross&mode=see");
    const main = page.locator("main[data-practice-stage]");
    await expect(main).toHaveAttribute("data-practice-mode", "see");
    await atProblem(page, 0);
    await inputReady(page);
    await expect(page.locator("[data-practice-tokens]")).toHaveCount(0);
    await page.locator("[data-practice-peek-button]").click();
    await expect(page.locator("[data-practice-peek]")).toBeVisible();
    await shot(page, "practice-see", info.project.name);

    // 키보드 조작은 데스크톱만
    for (const k of keysFor(await atProblem(page, 0)))
      await page.keyboard.press(k);
    const answer = await atProblem(page, 1);
    await expect(main).toHaveAttribute("data-practice-combo", "0");
    for (const k of keysFor(answer)) await page.keyboard.press(k);
    await atProblem(page, 2);
    await expect(main).toHaveAttribute("data-practice-combo", "1");
  },
);

test(
  "자유 훈련: PLL 하나를 모범 답으로 풀면 기록이 생긴다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await useNotationKeys(page);
    await page.goto("/cube/train?mode=free");
    const main = page.locator("main[data-train-set]");
    await expect(main).toHaveAttribute("data-train-set", "pll");
    await page.locator('[data-toggle="상황:picked"]').click();
    await page.locator('[data-case-pick="pll-t"]').check();
    await page.locator("[data-train-next]").click();
    await expect(main).toHaveAttribute("data-train-case", "pll-t");
    await inputReady(page);
    await shot(page, "train", info.project.name);

    // 키보드 조작은 데스크톱만
    const answer = (await main.getAttribute("data-train-answer")) as string;
    for (const k of keysFor(answer)) await page.keyboard.press(k);
    await expect(page.locator("[data-train-result]")).toBeVisible();
    await expect(main).toHaveAttribute("data-train-phase", "done");
    await expect(page.locator('[data-case="pll-t"]')).toHaveAttribute(
      "data-solves",
      "1",
    );
    await page.getByRole("button", { name: "공식 보기" }).click();
    await shot(page, "train-done", info.project.name);
  },
);

test("전체 PLL 열람 표(이웃한 코너 블럭 둘 강 첫 쪽): 평면도에 화살표, 경우를 누르면 그 경우만 연습한다", async ({
  page,
}, info) => {
  await page.goto("/cube/learn/cfop-pll-adjacent");
  await expect(page).toHaveURL(/\/cube\/learn\/cfop-pll-adjacent$/);
  const sheet = page.locator('[data-sheet="ll-pll-adjacent"]');
  await expect(sheet.locator("li[data-sheet-case]")).toHaveCount(6);
  // T퍼뮤: 코너 둘·엣지 둘을 맞바꾸는 양쪽 머리 줄 둘
  const t = sheet.locator('li[data-sheet-case="pll-t"]');
  await expect(t.locator("[data-pll-arrows]")).toHaveAttribute(
    "data-pll-arrows",
    "4",
  );
  await expect(t.locator("[data-pll-arrow]")).toHaveCount(2);
  await expect(t.locator("[data-sheet-chunk]").first()).toBeVisible();
  await shot(page, "ll-sheet-pll-adjacent", info.project.name);

  await t.locator("[data-sheet-train]").click();
  await expect(page).toHaveURL(/\/cube\/train\?set=pll&case=pll-t$/);
  const main = page.locator("main[data-practice-stage]");
  await expect(main).toHaveAttribute("data-practice-stage", "pll");
  await expect(main).toHaveAttribute("data-practice-case", "pll-t");
  const chip = page.locator("[data-practice-target]");
  await expect(chip).toHaveAttribute("data-practice-target", "pll-t");
  await expect(chip).toContainText("T 퍼뮤");
  await expect(page.locator("[data-practice-check-link]")).toHaveAttribute(
    "href",
    "/cube/train?set=pll&case=pll-t&mode=check",
  );
  await shot(page, "practice-one-case", info.project.name);

  // 풀면 단계 전부로, 주소의 case도 지운다
  await page.locator("[data-practice-target-clear]").click();
  await expect(chip).toHaveCount(0);
  await expect(page).toHaveURL(/\/cube\/train\?set=pll$/);
});

test("전체 PLL 훑기 표(첫 강 둘째 쪽): 21개 모두 화살표가 있다, 묶음 강 첫 쪽마다 그 묶음 표", async ({
  page,
}, info) => {
  await page.goto("/cube/learn/cfop-full");
  await goStep(page, 1);
  const sheet = page.locator('[data-sheet="ll-pll-all"]');
  await expect(sheet.locator("a[data-sheet-case]")).toHaveCount(21);
  await expect(sheet.locator("[data-pll-arrows]")).toHaveCount(21);
  await shot(page, "ll-sheet-pll-all", info.project.name);
  for (const [g, count] of [
    ["pll-edges", 4],
    ["pll-corners", 3],
    ["pll-diagonal", 4],
    ["pll-g", 4],
  ] as const) {
    await page.goto(`/cube/learn/cfop-${g}`);
    await expect(
      page.locator(`[data-sheet="ll-${g}"] li[data-sheet-case]`),
    ).toHaveCount(count);
    await shot(page, `ll-sheet-${g}`, info.project.name);
  }
  // G퍼뮤: 코너 줄 셋과 엣지 줄 셋이 다른 꼴
  const ga = page.locator(
    '[data-sheet="ll-pll-g"] li[data-sheet-case="pll-ga"]',
  );
  await expect(ga.locator('[data-pll-arrow-piece="corner"]')).toHaveCount(3);
  await expect(ga.locator('[data-pll-arrow-piece="edge"]')).toHaveCount(3);
});

test("PLL 묶음 강 끝: 그 묶음 연습과 다 익혔는지 확인으로 잇는다", async ({
  page,
}) => {
  await page.goto("/cube/learn/cfop-pll-g");
  const pages = page.locator("[data-lesson-pages] li");
  await goStep(page, (await pages.count()) - 1);
  await expect(page.locator("[data-lesson-drill]")).toHaveAttribute(
    "href",
    "/cube/train?set=pll&group=pll-g",
  );
  await expect(page.locator("[data-lesson-check]")).toHaveAttribute(
    "href",
    "/cube/train?set=pll&group=pll-g&mode=check",
  );
  await page.goto("/cube/learn/cfop-pll-recognize");
  await goStep(page, (await pages.count()) - 1);
  await expect(page.locator("[data-lesson-check]")).toHaveAttribute(
    "href",
    "/cube/train?set=pll&mode=check",
  );
});

test("다 익혔는지 확인(손가락): 공식 보기로 넘기면 모두 실패로 남고 다시 할 수 있다", async ({
  page,
}, info) => {
  await page.goto("/cube/train?set=pll&group=pll-corners&mode=check");
  const main = page.locator("main[data-check-set]");
  await expect(main).toHaveAttribute("data-check-scope", "3");
  await shot(page, "check-start", info.project.name);
  for (let i = 0; i < 3; i++) {
    await expect(main).toHaveAttribute("data-check-index", String(i));
    await page.locator("[data-check-peek]").click();
    await expect(page.locator("[data-check-outcome]")).toHaveAttribute(
      "data-check-outcome",
      "peeked",
    );
    await page.locator("[data-check-next]").click();
  }
  const summary = page.locator("[data-check-summary]");
  await expect(
    summary.locator('[data-check-result-outcome="peeked"]'),
  ).toHaveCount(3);
  await expect(page.locator("[data-check-retry]")).toHaveText("틀린 3개 다시");
  await shot(page, "check-summary-touch", info.project.name);
});

test("전체 OLL 훑기 표(첫 강 셋째 쪽): 묶음 여덟에 57개, 그림을 누르면 그 경우 연습", async ({
  page,
}, info) => {
  await page.goto("/cube/learn/cfop-full");
  await goStep(page, 2);
  const sheet = page.locator('[data-sheet="ll-oll-all"]');
  await expect(sheet.locator("[data-sheet-group]")).toHaveCount(8);
  await expect(sheet.locator("a[data-sheet-case]")).toHaveCount(57);
  await expect(sheet.locator("[data-sheet-check]")).toHaveAttribute(
    "href",
    "/cube/train?set=oll&mode=check",
  );
  await shot(page, "ll-sheet-oll-all", info.project.name);
  await sheet.locator('a[data-sheet-case="oll-33"]').click();
  await expect(page).toHaveURL(/\/cube\/train\?set=oll&case=oll-33$/);
  await expect(page.locator("main[data-practice-stage]")).toHaveAttribute(
    "data-practice-case",
    "oll-33",
  );
});

test("OLL 묶음 강: 첫 쪽마다 그 묶음 열람 표, 가르기 쪽은 경우마다 한 줄, 강 끝은 그 묶음 연습과 확인", async ({
  page,
}, info) => {
  for (const [g, count] of [
    ["oll-ocll", 7],
    ["oll-tscw", 8],
    ["oll-ccp", 6],
    ["oll-ifish", 8],
    ["oll-knight", 8],
    ["oll-l", 6],
    ["oll-bolt", 6],
    ["oll-dot", 8],
  ] as const) {
    await page.goto(`/cube/learn/cfop-${g}`);
    await expect(page).toHaveURL(new RegExp(`/cube/learn/cfop-${g}$`));
    const sheet = page.locator(`[data-sheet="ll-${g}"]`);
    await expect(sheet.locator("li[data-sheet-case]")).toHaveCount(count);
    await shot(page, `ll-sheet-${g}`, info.project.name);
  }
  // 열람 표의 이름은 강 글과 같은 「OLL n」
  await expect(
    page.locator('[data-sheet="ll-oll-dot"] li[data-sheet-case="oll-2"]'),
  ).toContainText("OLL 2");

  // 가르기 쪽(L 모양 여섯): 끝에서 둘째 쪽, 경우마다 한 줄
  await page.goto("/cube/learn/cfop-oll-l");
  const pages = page.locator("[data-lesson-pages] li");
  const n = await pages.count();
  await goStep(page, n - 2);
  const body = page.locator("[data-step-body]");
  for (const id of [48, 47, 49, 50, 54, 53])
    await expect(body).toContainText(new RegExp(`(^|\\n)OLL ${id}[은는] `));
  await shot(page, "oll-spot-l", info.project.name);

  await goStep(page, n - 1);
  await expect(page.locator("[data-lesson-drill]")).toHaveAttribute(
    "href",
    "/cube/train?set=oll&group=oll-l",
  );
  await expect(page.locator("[data-lesson-check]")).toHaveAttribute(
    "href",
    "/cube/train?set=oll&group=oll-l&mode=check",
  );
  await page.goto("/cube/learn/cfop-oll-recognize");
  await goStep(page, (await pages.count()) - 1);
  await expect(page.locator("[data-lesson-check]")).toHaveAttribute(
    "href",
    "/cube/train?set=oll&mode=check",
  );
});

test("2단계 OLL·PLL 걸음 강: 첫 쪽마다 그 걸음 열람 표(건너뛰는 모양 포함), 경우를 누르면 그 경우 연습, 강 끝은 그 걸음 연습과 확인", async ({
  page,
}, info) => {
  for (const [lesson, key, count] of [
    ["333-2look-cross", "2look-oll-edges", 3],
    ["333-2look-face", "2look-oll-corners", 7],
    ["333-2look-corners", "2look-pll-corners", 2],
    ["333-2look-edges", "2look-pll-edges", 4],
  ] as const) {
    await page.goto(`/cube/learn/${lesson}`);
    await expect(page).toHaveURL(new RegExp(`/cube/learn/${lesson}$`));
    const sheet = page.locator(`[data-sheet="ll-${key}"]`);
    await expect(sheet.locator("li[data-sheet-case]")).toHaveCount(count);
    await expect(sheet.locator("li[data-sheet-done]")).toHaveCount(1);
    const set = key.startsWith("2look-oll") ? "2look-oll" : "2look-pll";
    await expect(sheet.locator("[data-sheet-check]")).toHaveAttribute(
      "href",
      `/cube/train?set=${set}&group=${key}&mode=check`,
    );
    await shot(page, `ll-sheet-${key}`, info.project.name);

    const pages = page.locator("[data-lesson-pages] li");
    await goStep(page, (await pages.count()) - 1);
    await expect(page.locator("[data-lesson-drill]")).toHaveAttribute(
      "href",
      `/cube/train?set=${set}&group=${key}`,
    );
    await expect(page.locator("[data-lesson-check]")).toHaveAttribute(
      "href",
      `/cube/train?set=${set}&group=${key}&mode=check`,
    );
  }

  // 엣지 자리 표: PLL처럼 화살표(H퍼뮤는 맞은편 엣지 블럭끼리 두 줄)
  // 앞에서 끝 쪽까지 간 강은 그 쪽에서 다시 열리니 첫 쪽으로 돌아간다
  await page.goto("/cube/learn/333-2look-edges");
  await goStep(page, 0);
  const h = page.locator(
    '[data-sheet="ll-2look-pll-edges"] li[data-sheet-case="2look-pll-h"]',
  );
  await expect(h).toContainText("H퍼뮤");
  await expect(h.locator("[data-pll-arrow]")).toHaveCount(2);

  // 코너 자리 표의 T퍼뮤 「연습」 → 그 경우만 공식 연습, 확인 링크
  await page.goto("/cube/learn/333-2look-corners");
  await goStep(page, 0);
  await page
    .locator(
      '[data-sheet="ll-2look-pll-corners"] li[data-sheet-case="2look-pll-headlights"] [data-sheet-train]',
    )
    .click();
  await expect(page).toHaveURL(
    /\/cube\/train\?set=2look-pll&case=2look-pll-headlights$/,
  );
  const main = page.locator("main[data-practice-stage]");
  await expect(main).toHaveAttribute("data-practice-stage", "2look-pll");
  await expect(main).toHaveAttribute(
    "data-practice-case",
    "2look-pll-headlights",
  );
  await expect(page.locator("[data-practice-check-link]")).toHaveAttribute(
    "href",
    "/cube/train?set=2look-pll&case=2look-pll-headlights&mode=check",
  );
  await shot(page, "practice-2look-one-case", info.project.name);

  // 걸음 확인: 그 걸음 경우 둘만
  await page.goto(
    "/cube/train?set=2look-pll&group=2look-pll-corners&mode=check",
  );
  const check = page.locator("main[data-check-set]");
  await expect(check).toHaveAttribute("data-check-set", "2look-pll");
  await expect(check).toHaveAttribute("data-check-scope", "2");
  await shot(page, "check-2look-corners", info.project.name);
});

test("COLL 강(ZZ(COLL·EPLL)): 첫 강 훑기 표 42, 모양 강마다 그 모양 열람 표, 가르기 쪽, 강 끝은 그 모양 연습과 확인", async ({
  page,
}, info) => {
  await page.goto("/cube/learn/zz-coll-intro");
  await goStep(page, 1);
  const all = page.locator('[data-sheet="ll-coll-all"]');
  await expect(all.locator("[data-sheet-group]")).toHaveCount(8);
  await expect(all.locator("a[data-sheet-case]")).toHaveCount(42);
  await expect(all.locator("[data-sheet-check]")).toHaveAttribute(
    "href",
    "/cube/train?set=coll&mode=check",
  );
  await shot(page, "coll-sheet-all", info.project.name);

  for (const [g, count] of [
    ["coll-s", 6],
    ["coll-as", 6],
    ["coll-l", 6],
    ["coll-t", 6],
    ["coll-u", 6],
    ["coll-pi", 6],
    ["coll-h", 4],
  ] as const) {
    await page.goto(`/cube/learn/zz-${g}`);
    await expect(page).toHaveURL(new RegExp(`/cube/learn/zz-${g}$`));
    const sheet = page.locator(`[data-sheet="ll-${g}"]`);
    await expect(sheet.locator("li[data-sheet-case]")).toHaveCount(count);
    await shot(page, `coll-sheet-${g}`, info.project.name);
  }

  // 가르기 쪽(수네 모양 여섯): 끝에서 둘째 쪽, 경우마다 한 줄
  await page.goto("/cube/learn/zz-coll-s");
  const pages = page.locator("[data-lesson-pages] li");
  const n = await pages.count();
  await goStep(page, n - 2);
  const body = page.locator("[data-step-body]");
  for (let i = 1; i <= 6; i++)
    await expect(body).toContainText(new RegExp(`(^|\\n)수네 모양 ${i}: `));
  await shot(page, "coll-spot-s", info.project.name);

  await goStep(page, n - 1);
  await expect(page.locator("[data-lesson-drill]")).toHaveAttribute(
    "href",
    "/cube/train?set=coll&group=coll-s",
  );
  await expect(page.locator("[data-lesson-check]")).toHaveAttribute(
    "href",
    "/cube/train?set=coll&group=coll-s&mode=check",
  );
  await page.locator("[data-lesson-check]").click();
  await expect(page).toHaveURL(
    /\/cube\/train\?set=coll&group=coll-s&mode=check$/,
  );
  await expect(page.locator("[data-check-set]")).toHaveAttribute(
    "data-check-set",
    "coll",
  );
  await expect(page.locator("[data-check-set]")).toHaveAttribute(
    "data-check-scope",
    "6",
  );
  await shot(page, "coll-check-s", info.project.name);

  // 열람 표의 경우 하나를 누르면 그 경우로 자유 훈련
  await page.goto("/cube/learn/zz-coll-h");
  await page
    .locator('[data-sheet="ll-coll-h"] [data-sheet-train="coll-h2"]')
    .click();
  await expect(page).toHaveURL(/\/cube\/train\?set=coll&case=coll-h2$/);
  await expect(page.locator("[data-train-set]")).toHaveAttribute(
    "data-train-set",
    "coll",
  );
  await expect(page.locator("[data-train-set]")).toHaveAttribute(
    "data-train-pick",
    "picked",
  );
});

test("ZBLL 소개 강(ZZ(ZBLL)): 훑기 표 40묶음 472와 전체 확인 링크", async ({
  page,
}, info) => {
  await page.goto("/cube/learn/zz-zbll-intro");
  await goStep(page, 1);
  const all = page.locator('[data-sheet="ll-zbll-all"]');
  await expect(all.locator("[data-sheet-group]")).toHaveCount(40);
  await expect(all.locator("a[data-sheet-case]")).toHaveCount(472);
  await expect(all.locator("[data-sheet-check]")).toHaveAttribute(
    "href",
    "/cube/train?set=zbll&mode=check",
  );
  await shot(page, "zbll-sheet-all", info.project.name);
});

test("ZBLL 묶음 강(H 모양 1): 8가지 묶음 열람 표, 알아보는 쪽 표 8줄·보기 넷", async ({
  page,
}, info) => {
  await page.goto("/cube/learn/zz-zbll-h1");
  await expect(page.locator("[data-lesson-title]")).toContainText(
    "ZBLL: H 모양 1",
  );
  const sheet = page.locator('[data-sheet="ll-zbll-h1"]');
  await expect(sheet.locator("li[data-sheet-case]")).toHaveCount(8);
  // 기준 스티커 이름은 줄마다 되풀이하지 않고 표 머리에 한 번(docs/47 16-82)
  await expect(sheet.locator("[data-sheet-head]")).toHaveCount(1);
  await expect(sheet.locator("[data-sheet-head]")).toContainText(
    "기준 스티커는",
  );
  await expect(sheet.locator("li[data-sheet-case]").first()).toContainText(
    "기준과 같은 색인 엣지 블럭이",
  );
  // 묶음 강 첫 쪽: 무엇을 익히나 · ZBLL과 COLL · 쥐는 법 · 엣지 꼴 네 문단(바로 온 사람도 낱말을 알게)
  const paras = page.locator("[data-step-body] > [data-step-para]");
  await expect(paras).toHaveCount(4);
  await expect(paras.nth(1)).toHaveText(/^\s*ZBLL은 /);
  await expect(paras.nth(3)).toContainText("「엣지 꼴」");
  await shot(page, "zbll-sheet-h1", info.project.name);
  await goStep(page, 1);
  await expect(
    page.locator("[data-step-table] [data-step-table-row]"),
  ).toHaveCount(8);
  await expect(page.locator("[data-choice]")).toHaveCount(4);
  await shot(page, "zbll-spot-h1", info.project.name);
});

test("ZBLL 472 한 번에 알아보기: 40묶음 표, BH 꼴 문제, 끝 쪽은 472가지 섞기 해 보기와 ZBLL 전체 연습", async ({
  page,
}, info) => {
  await page.goto("/cube/learn/zz-zbll-recognize");
  await expect(page.locator("[data-lesson-title]")).toContainText(
    "ZBLL 472 한 번에 알아보기",
  );
  const all = page.locator('[data-sheet="ll-zbll-all"]');
  await expect(all.locator("[data-sheet-group]")).toHaveCount(40);
  await shot(page, "zbll-recognize-1", info.project.name);
  await goStep(page, 2);
  await expect(page.locator("[data-choice]")).toHaveCount(4);
  await shot(page, "zbll-recognize-bh", info.project.name);
  const pages = page.locator("[data-lesson-pages] li");
  await goStep(page, (await pages.count()) - 1);
  await expect(page.locator("[data-lesson-drill]")).toHaveAttribute(
    "href",
    /^\/cube\/train\?set=zbll/,
  );
  await shot(page, "zbll-recognize-try", info.project.name);
});

test("1LLL 소개 강(CFOP(1LLL)): 첫 쪽, 훑기 표는 OLL 강 묶음 일곱 아래 OLL 50을 접어 두고 편 OLL만 그린다", async ({
  page,
}, info) => {
  await page.goto("/cube/learn/cfop-1lll-intro");
  await expect(page).toHaveURL(/\/cube\/learn\/cfop-1lll-intro$/);
  await expect(page.locator("[data-lesson-title]")).toContainText("1LLL 소개");
  await expect(page.locator("[data-step-kind]")).toHaveAttribute(
    "data-step",
    "0",
  );
  await shot(page, "1lll-intro-first", info.project.name);
  const pages = page.locator("[data-lesson-pages] li");
  await goStep(page, (await pages.count()) - 1);
  const all = page.locator('[data-sheet="ll-1lll-all"]');
  await expect(all.locator("[data-sheet-bundle]")).toHaveCount(7);
  await expect(all.locator("details[data-sheet-group]")).toHaveCount(50);
  // 접어 둔 동안은 그림을 그리지 않는다(3,422가지)
  await expect(all.locator("a[data-sheet-case]")).toHaveCount(0);
  const o33 = all.locator('details[data-sheet-group="1lll-o33"]');
  await o33.locator("summary").click();
  await expect(o33.locator("a[data-sheet-case]")).toHaveCount(72);
  await expect(
    o33.locator('a[data-sheet-case="ll1-o33-skip"]'),
  ).toHaveAttribute("href", "/cube/train?set=1lll&case=ll1-o33-skip");
  await expect(all.locator("[data-sheet-check]")).toHaveAttribute(
    "href",
    "/cube/train?set=1lll&mode=check",
  );
  await shot(page, "1lll-sheet-all", info.project.name);
});

test("1LLL OLL 강(OLL 33): OLL 열람 표는 코너 꼴 여섯 칸을 접어 두고 편 칸만 12줄, 코너 꼴 표 6줄, 코너 꼴마다 12줄 표와 보기 넷, 시연, 강 끝은 그 OLL 연습과 확인", async ({
  page,
}, info) => {
  await page.goto("/cube/learn/cfop-1lll-o33");
  await expect(page.locator("[data-lesson-title]")).toContainText(
    "1LLL: OLL 33",
  );
  // 강 머리 띠는 CFOP(1LLL) 카드 단계(십자 → F2L → 1LLL)의 셋째 칸(CFOP 띠의 「4 PLL」이 아니다)
  const band = page.locator("[data-stage-header]");
  await expect(band.locator("[data-stage-label]")).toHaveText("3단계 중 3단계");
  await expect(band.locator("ol > li")).toHaveText([/십자/, /F2L/, /1LLL/]);
  // OLL 열람 표는 코너 꼴 여섯 칸을 접어 두고(72줄을 한 번에 펼치지 않는다) 편 칸의 열두 줄만 그린다
  const sheet = page.locator('[data-sheet="ll-1lll-o33"]');
  const forms = sheet.locator("details[data-sheet-form]");
  await expect(forms).toHaveCount(6);
  await expect(forms.first().locator("summary")).toHaveText(
    "코너 블럭이 서로 제자리 · 12가지",
  );
  await expect(sheet.locator("li[data-sheet-case]")).toHaveCount(0);
  await expect(sheet.locator("[data-sheet-check]")).toHaveAttribute(
    "href",
    "/cube/train?set=1lll&group=1lll-o33&mode=check",
  );
  await expect(page.locator("[data-choice]")).toHaveCount(3);
  // 강 글 문단(줄바꿈)은 따로 그려 사이를 띄운다: 쥐는 법 · 1LLL과 미리 읽기 · 갈래 셈 · 표 짜임 · 기준 스티커
  // 다섯 문단. 「1LLL 소개」를 건너뛰고 바로 온 사람도 낱말을 알게 둘째·넷째·다섯째 문단이 푼다(docs/47 16-81)
  const paras = page.locator("[data-step-body] > [data-step-para]");
  await expect(paras).toHaveCount(5);
  await expect(paras.nth(1)).toHaveText(
    /^\s*1LLL은 마지막 층을 공식 한 번으로/,
  );
  await expect(paras.nth(3)).toContainText("코너 꼴은 위 층 코너 블럭 넷이");
  await expect(paras.nth(4)).toContainText("「기준 스티커」는");
  // 강 머리 「먼저 배우면 좋아요」는 강의(2단계 OLL·PLL) 대신 이 강이 먼저 볼 강 둘
  const before = page.locator("header [data-lesson-before]");
  await expect(before).toHaveAttribute(
    "data-lesson-before",
    "cfop-1lll-intro cfop-oll-tscw",
  );
  await expect(before.locator("a").first()).toHaveAttribute(
    "href",
    "/cube/learn/cfop-1lll-intro",
  );
  await expect(page.locator("header [data-course-requires]")).toHaveCount(0);
  // 첫 문단 아래와 둘째 문단 위 사이가 8px 넘게 빈다
  const gap = await page.locator("[data-step-body]").evaluate((el) => {
    const [p1, p2] = Array.from(el.children);
    return (
      (p2?.getBoundingClientRect().top ?? 0) -
      (p1?.getBoundingClientRect().bottom ?? 0)
    );
  });
  expect(gap).toBeGreaterThanOrEqual(8);
  await shot(page, "1lll-o33-first", info.project.name);
  await forms.nth(1).locator("summary").click();
  await expect(sheet.locator("li[data-sheet-case]")).toHaveCount(12);
  await shot(page, "1lll-o33-first-open", info.project.name);
  // 줄마다 되풀이되던 쥐는 법은 표 머리, 기준 스티커·코너 꼴 글은 편 칸 머리에 한 번(docs/47 16-82). 칸 머리는 표를
  // 내려도 화면 위에 붙어 있어 일곱째 줄을 화면 가운데로 내려도 보인다
  const openHead = forms.nth(1).locator("summary");
  await expect(openHead.locator("[data-sheet-head]")).toContainText(
    "기준 스티커는 앞면 오른쪽 끝이에요.",
  );
  await expect(sheet.locator("[data-sheet-head]").first()).toHaveText(
    "위를 보는 노란 코너 블럭 둘을 오른쪽에 두고 쥐어요.",
  );
  const seventh = sheet.locator("li[data-sheet-case]").nth(6);
  await expect(seventh).not.toContainText("두고 쥐어요");
  await expect(seventh).not.toContainText("코너 꼴은");
  await seventh.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await expect(openHead).toBeInViewport();
  await shot(page, "1lll-o33-first-open-middle", info.project.name);

  // 알아보기 ①: 코너 꼴 여섯
  await goStep(page, 1);
  const rows = page.locator("[data-step-table] [data-step-table-row]");
  await expect(rows).toHaveCount(6);
  await expect(rows.first()).toContainText("코너 블럭이 서로 제자리");
  await expect(page.locator("[data-choice]")).toHaveCount(6);
  await shot(page, "1lll-o33-corners", info.project.name);

  // 알아보기 ②: 코너 꼴 하나의 열두 줄
  await goStep(page, 2);
  await expect(rows).toHaveCount(12);
  await expect(page.locator("[data-choice]")).toHaveCount(4);
  await shot(page, "1lll-o33-edges", info.project.name);

  // 이어 치기 시연(이어 치기 표 다음 쪽)
  await goStep(page, 9);
  await expect(page.locator("[data-step-kind]")).toHaveAttribute(
    "data-step-kind",
    "demo",
  );
  await shot(page, "1lll-o33-demo", info.project.name);

  const pages = page.locator("[data-lesson-pages] li");
  await goStep(page, (await pages.count()) - 1);
  await expect(page.locator("[data-lesson-drill]")).toHaveAttribute(
    "href",
    "/cube/train?set=1lll&group=1lll-o33",
  );
  await expect(page.locator("[data-lesson-check]")).toHaveAttribute(
    "href",
    "/cube/train?set=1lll&group=1lll-o33&mode=check",
  );
  await page.locator("[data-lesson-check]").click();
  await expect(page).toHaveURL(
    /\/cube\/train\?set=1lll&group=1lll-o33&mode=check$/,
  );
  await expect(page.locator("[data-check-set]")).toHaveAttribute(
    "data-check-scope",
    "72",
  );

  // 열람 표의 경우 하나를 누르면 그 경우로 자유 훈련
  await page.goto("/cube/learn/cfop-1lll-o33");
  await goStep(page, 0);
  // 「PLL 없음」은 공식 앞에 윗면을 돌리는 경우라 그림 방향에서는 앞 코너 블럭 둘이 바뀐 꼴이다
  await page
    .locator(
      '[data-sheet="ll-1lll-o33"] details[data-sheet-form="앞 코너 블럭 둘이 바뀜"] summary',
    )
    .click();
  await page
    .locator('[data-sheet="ll-1lll-o33"] [data-sheet-train="ll1-o33-skip"]')
    .click();
  await expect(page).toHaveURL(/\/cube\/train\?set=1lll&case=ll1-o33-skip$/);
  await expect(page.locator("[data-train-set]")).toHaveAttribute(
    "data-train-set",
    "1lll",
  );
  await expect(page.locator("[data-train-set]")).toHaveAttribute(
    "data-train-pick",
    "picked",
  );
});

test("1LLL OLL 강(OLL 57, 대칭): 40가지, 알아보는 표에 윗면을 돌려 둔 모습과 공식 앞 윗면 돌리기", async ({
  page,
}, info) => {
  await page.goto("/cube/learn/cfop-1lll-o57");
  // 코너 꼴 칸을 모두 펴면 40줄(대칭이라 그림 방향 줄이 없는 꼴 둘은 칸이 없다)
  const sheet = page.locator('[data-sheet="ll-1lll-o57"]');
  const summaries = sheet.locator("details[data-sheet-form] > summary");
  await expect(summaries).toHaveText([
    "코너 블럭이 서로 제자리 · 8가지",
    "대각선 코너 블럭 둘이 바뀜 · 8가지",
    "오른쪽 코너 블럭 둘이 바뀜 · 12가지",
    "뒤 코너 블럭 둘이 바뀜 · 12가지",
  ]);
  for (let k = 0; k < 4; k++) await summaries.nth(k).click();
  await expect(sheet.locator("li[data-sheet-case]")).toHaveCount(40);
  const rows = page.locator("[data-step-table] [data-step-table-row]");
  let other = 0;
  for (let k = 2; k <= 7; k++) {
    await goStep(page, k);
    await expect(rows).toHaveCount(12);
    other += await rows.filter({ hasText: "윗면 U2만큼 돌려 둔 모습" }).count();
    if (k === 2) await shot(page, "1lll-o57-edges", info.project.name);
  }
  // 72줄 = 그림 쪽 40 + 반 바퀴 돌려 쥔 쪽 32(스스로 반 바퀴 대칭인 경우는 한 줄)
  expect(other).toBe(32);
});

test("1LLL 한 번에 알아보기: 3,422 표, 문제 셋, 끝 쪽은 3,422가지 섞기 해 보기와 1LLL 전체 연습", async ({
  page,
}, info) => {
  await page.goto("/cube/learn/cfop-1lll-recognize");
  await expect(page.locator("[data-lesson-title]")).toContainText(
    "1LLL 한 번에 알아보기",
  );
  await expect(
    page.locator('[data-sheet="ll-1lll-all"] details[data-sheet-group]'),
  ).toHaveCount(50);
  await shot(page, "1lll-recognize-1", info.project.name);
  await goStep(page, 3);
  await expect(page.locator("[data-choice]")).toHaveCount(4);
  await shot(page, "1lll-recognize-case", info.project.name);
  const pages = page.locator("[data-lesson-pages] li");
  await goStep(page, (await pages.count()) - 1);
  await expect(page.locator("[data-lesson-drill]")).toHaveAttribute(
    "href",
    "/cube/train?set=1lll",
  );
});

test("ZBLL 묶음 강(T 모양 2): 묶음 열람 표 12, 알아보는 쪽, 강 끝은 그 묶음 연습과 확인, 표의 경우 하나 연습", async ({
  page,
}, info) => {
  await page.goto("/cube/learn/zz-zbll-t2");
  await expect(page).toHaveURL(/\/cube\/learn\/zz-zbll-t2$/);
  // 쪽을 나중에 불러오는 강도 강 번호가 맞다(쪽을 붙인 새 객체로 넘어와 0강으로 보인 적이 있다)
  await expect(page.locator("[data-lesson-title]")).toHaveText(
    // 강 번호는 ZZ 해법 화면 차례 뒤로 잇는다(처음부터 끝까지가 7강, learn/method-lessons.ts lessonNo)
    "18강 ZBLL: T 모양 2",
  );
  const sheet = page.locator('[data-sheet="ll-zbll-t2"]');
  await expect(sheet.locator("li[data-sheet-case]")).toHaveCount(12);
  await shot(page, "zbll-sheet-t2", info.project.name);

  // 알아보는 쪽(둘째 쪽): 경우마다 같은 색·맞은편 색 엣지 블럭 자리를 표로, 문제 보기는 넷, 큐브 그림이 보인다
  await goStep(page, 1);
  const rows = page.locator("[data-step-table] [data-step-table-row]");
  await expect(rows).toHaveCount(12);
  await expect(rows.first()).toContainText("T 모양 2 + 엣지 맞음");
  await expect(page.locator("[data-choice]")).toHaveCount(4);
  await shot(page, "zbll-spot-t2", info.project.name);

  const pages = page.locator("[data-lesson-pages] li");
  await goStep(page, (await pages.count()) - 1);
  await expect(page.locator("[data-lesson-drill]")).toHaveAttribute(
    "href",
    "/cube/train?set=zbll&group=zbll-t2",
  );
  await expect(page.locator("[data-lesson-check]")).toHaveAttribute(
    "href",
    "/cube/train?set=zbll&group=zbll-t2&mode=check",
  );
  await page.locator("[data-lesson-check]").click();
  await expect(page).toHaveURL(
    /\/cube\/train\?set=zbll&group=zbll-t2&mode=check$/,
  );
  await expect(page.locator("[data-check-set]")).toHaveAttribute(
    "data-check-set",
    "zbll",
  );
  await expect(page.locator("[data-check-set]")).toHaveAttribute(
    "data-check-scope",
    "12",
  );
  await shot(page, "zbll-check-t2", info.project.name);

  // 열람 표의 경우 하나를 누르면 그 경우로 자유 훈련(강을 다시 열면 마지막에 본 쪽이라 첫 쪽으로 간다)
  await page.goto("/cube/learn/zz-zbll-t2");
  await goStep(page, 0);
  await page
    .locator('[data-sheet="ll-zbll-t2"] [data-sheet-train="zbll-t2-h"]')
    .click();
  await expect(page).toHaveURL(/\/cube\/train\?set=zbll&case=zbll-t2-h$/);
  await expect(page.locator("[data-train-set]")).toHaveAttribute(
    "data-train-set",
    "zbll",
  );
  await expect(page.locator("[data-train-set]")).toHaveAttribute(
    "data-train-pick",
    "picked",
  );
  await shot(page, "zbll-train-t2-h", info.project.name);
});

test("공식 연습 group 인자: 그 묶음 경우만 낸다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  await useNotationKeys(page);
  await page.goto("/cube/train?set=pll&group=pll-corners");
  const main = page.locator("main[data-practice-stage]");
  await expect(page.locator("[data-practice-target]")).toContainText(
    "코너 블럭만 바꿈",
  );
  await expect(page.locator("[data-practice-check-link]")).toHaveAttribute(
    "href",
    "/cube/train?set=pll&group=pll-corners&mode=check",
  );
  await inputReady(page);
  // 키보드 조작은 데스크톱만
  for (let i = 0; i < 3; i++) {
    const answer = await atProblem(page, i);
    expect(["pll-aa", "pll-ab", "pll-e"]).toContain(
      await main.getAttribute("data-practice-case"),
    );
    for (const k of keysFor(answer)) await page.keyboard.press(k);
  }
});

/** 확인 화면의 지금 경우가 i번째(0부터)이고 키를 받을 때까지. 모범 답을 돌려준다 */
async function atCheck(page: Page, i: number): Promise<string> {
  const main = page.locator("main[data-check-set]");
  await expect(main).toHaveAttribute("data-check-index", String(i));
  await expect(main).toHaveAttribute("data-check-phase", "ready");
  await inputReady(page);
  return (await main.getAttribute("data-check-answer")) as string;
}

test(
  "다 익혔는지 확인: 느림·공식 보기는 실패, 틀린 것만 다시 풀면 다 익힘으로 남는다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await useNotationKeys(page);
    // 시간은 가짜 시계로 잰다: 멈춘 채 치면 0초, 「느림」은 기준(6초)을 넘게 감는다
    await installClock(page);
    await page.goto("/cube/train?set=pll&group=pll-edges&mode=check");
    const main = page.locator("main[data-check-set]");
    await expect(main).toHaveAttribute("data-check-scope", "4");
    await expect(page.locator("[data-check-label]")).toHaveText(
      "엣지 블럭만 바꿈",
    );
    await atCheck(page, 0);
    await pauseClock(page);
    const outcome = page.locator("[data-check-outcome]");

    // 1: 바로 풀기 → 통과
    for (const k of keysFor(await atCheck(page, 0)))
      await page.keyboard.press(k);
    await expect(outcome).toHaveAttribute("data-check-outcome", "pass");
    await shot(page, "check-pass", info.project.name);
    await page.keyboard.press("Enter");

    // 2: 첫 수 뒤 7초 → 느림
    const second = keysFor(await atCheck(page, 1));
    await page.keyboard.press(second[0] as string);
    await expect(main).toHaveAttribute("data-check-phase", "solving");
    await page.clock.fastForward(7000);
    for (const k of second.slice(1)) await page.keyboard.press(k);
    await expect(outcome).toHaveAttribute("data-check-outcome", "slow");
    await expect(page.locator("[data-check-shown-alg]")).toBeVisible();
    await page.keyboard.press("Enter");

    // 3: 공식 보기 → 실패, 공식이 보인다
    await atCheck(page, 2);
    await page.locator("[data-check-peek]").click();
    await expect(outcome).toHaveAttribute("data-check-outcome", "peeked");
    await expect(page.locator("[data-check-shown-alg]")).toBeVisible();
    await shot(page, "check-peeked", info.project.name);
    await page.locator("[data-check-next]").click();

    // 4: 통과
    for (const k of keysFor(await atCheck(page, 3)))
      await page.keyboard.press(k);
    await expect(outcome).toHaveAttribute("data-check-outcome", "pass");
    await page.keyboard.press("Enter");

    const summary = page.locator("[data-check-summary]");
    await expect(summary).toBeVisible();
    await expect(main).toHaveAttribute("data-check-phase", "over");
    await expect(summary).not.toHaveAttribute("data-check-mastered");
    await expect(
      summary.locator('[data-check-result-outcome="pass"]'),
    ).toHaveCount(2);
    await shot(page, "check-summary", info.project.name);

    // 틀린 둘만 다시
    await page.locator("[data-check-retry]").click();
    await expect(main).toHaveAttribute("data-check-index", "0");
    for (let i = 0; i < 2; i++) {
      for (const k of keysFor(await atCheck(page, i)))
        await page.keyboard.press(k);
      await expect(outcome).toHaveAttribute("data-check-outcome", "pass");
      await page.keyboard.press("Enter");
    }
    await expect(summary).toHaveAttribute("data-check-mastered", "");
    await expect(summary.locator("li[data-check-result]")).toHaveCount(2);
    await shot(page, "check-mastered", info.project.name);
    const saved = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("cube.algcheck.v1") ?? "{}"),
    );
    expect(
      ["pll-ua", "pll-ub", "pll-h", "pll-z"].map((id) => saved[id]?.ok),
    ).toEqual([true, true, true, true]);
  },
);

test("핑거 트릭: 반복을 표시하면 시간 목록이 생긴다", async ({
  page,
}, info) => {
  await page.goto("/cube/fingers");
  const main = page.locator("main[data-fingers]");
  await expect(main).toHaveAttribute("data-fingers-phase", "idle");
  const mark = page.locator("[data-fingers-mark]");
  await mark.click();
  await expect(main).toHaveAttribute("data-fingers-phase", "running");
  await mark.click();
  await mark.click();
  await expect(page.locator("[data-fingers-laps] li")).toHaveCount(2);
  await shot(page, "fingers", info.project.name);
});

test("핑거 트릭: 「박자 소리」는 켜고 끄는 스위치", async ({ page }) => {
  await page.goto("/cube/fingers");
  await expectSwitchFlips(page, "박자 소리");
});

test("핑거 트릭: 키보드로 초점을 옮긴 단추는 Space로 누르고, 그 밖에서는 Space가 반복을 표시한다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  // 키보드가 있는 데스크톱만 본다
  await page.goto("/cube/fingers");
  const main = page.locator("main[data-fingers]");
  await expect(main).toHaveAttribute("data-fingers-phase", "idle");
  const second = page.locator("[data-drill]").nth(1);
  await expect(second).not.toHaveAttribute("aria-current", "true");
  // Tab으로 초점을 옮긴다(키보드로 옮긴 초점)
  await second.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(second).toBeFocused();
  await page.keyboard.press("Space");
  await expect(second).toHaveAttribute("aria-current", "true");
  await expect(main).toHaveAttribute("data-fingers-phase", "idle");
  // 고른 단추는 초점을 놓는다. 이제 Space는 반복 표시(시작)
  await page.keyboard.press("Space");
  await expect(main).toHaveAttribute("data-fingers-phase", "running");
});
