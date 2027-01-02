import { longestHotterQuestion } from "../src/galaxy/star-quiz";
import { GALAXY_LESSONS } from "../src/galaxy/tutorial";
import { atLeastOne } from "./at-least-one";
import { useTestSpeed } from "./fast";
import { bannerPassed } from "./round-banner";
import {
  endHeld,
  expect,
  fastForwardUntil,
  leaveOnline,
  type Page,
  ready,
  SAVE_SCREENSHOTS,
  speedUpAnimations,
  test,
} from "./test";
import {
  brokenWords,
  everyPixel,
  kelvinSplits,
  renderedLinesAll,
  SIGN_WIDTHS,
  signSplits,
  widenText,
} from "./word-wrap";

const status = (page: Page) => page.getByRole("status").first();
/** 게임이 끝나면 혼자 하기·온라인 모두 「처음으로」가 뜬다(「다시 하기」는 혼자 하기만) */
const over = (page: Page) => page.getByRole("button", { name: "처음으로" });
const board = (page: Page) => page.locator("[data-galaxy-board]");
const rollButton = (page: Page) => page.locator("[data-roll]");
const buyButton = (page: Page) => page.locator("[data-buy]:enabled");
const passButton = (page: Page) => page.locator("[data-pass]");
const bidSkip = (page: Page) => page.locator("[data-bid-skip]");
const endTurn = (page: Page) => page.locator("[data-end-turn]");
const debtPlan = (page: Page) => page.locator("[data-debt-plan]");
const declineTakeover = (page: Page) => page.locator("[data-decline-takeover]");
/** 내가 할 일 아무것이나(또는 판 끝) */
const anyAction = (page: Page) =>
  rollButton(page)
    .or(passButton(page))
    .or(bidSkip(page))
    .or(endTurn(page))
    .or(debtPlan(page))
    .or(declineTakeover(page))
    .or(over(page))
    .first();

/** 내 할 일 하나를 한다(굴리기·사기·입찰 안 내기·차례 마치기·사들이지 않기). 판이 끝났으면 false */
async function playStep(page: Page): Promise<boolean> {
  await expect(anyAction(page)).toBeVisible({ timeout: 20_000 });
  if (await over(page).isVisible()) return false;
  if (await rollButton(page).isVisible()) await rollButton(page).click();
  else if (await buyButton(page).isVisible()) await buyButton(page).click();
  else if (await passButton(page).isVisible()) await passButton(page).click();
  else if (await bidSkip(page).isVisible()) await bidSkip(page).click();
  else if (await endTurn(page).isVisible()) await endTurn(page).click();
  else if (await debtPlan(page).isVisible()) await debtPlan(page).click();
  else await declineTakeover(page).click();
  return true;
}

/** 내 굴리기 차례가 올 때까지 다른 결정을 마저 한다(그때는 컴퓨터 수가 모두 보인 뒤라 판이 멈춰 있다) */
async function untilMyRoll(page: Page): Promise<void> {
  for (let i = 0; i < 60; i++) {
    await expect(anyAction(page)).toBeVisible({ timeout: 20_000 });
    if (await rollButton(page).isVisible()) return;
    if (await over(page).isVisible()) throw new Error("게임이 먼저 끝났다");
    await playStep(page);
  }
  throw new Error("굴리기 차례가 오지 않는다");
}

async function resign(page: Page): Promise<void> {
  await page.getByRole("button", { name: "기권" }).click();
  await page.getByRole("button", { name: "기권하기" }).click();
}

/** 옵션에서 2명·짧은 판·입문을 고르고 → 나홀로 은하 한 바퀴 */
async function startSolo(page: Page) {
  await ready(page);
  await page.getByRole("button", { name: "옵션" }).click();
  await page.getByRole("button", { name: "2명", exact: true }).click();
  await page.getByRole("button", { name: "짧은 판", exact: true }).click();
  await page.getByRole("button", { name: "입문", exact: true }).click();
  await page.getByRole("button", { name: "처음으로" }).click();
  await page.getByRole("button", { name: /나홀로 은하 한 바퀴/ }).click();
  await expect(board(page)).toBeVisible();
}

/** IndexedDB 복기 기록에 남은 끝난 은하 한 바퀴 게임 수 */
async function finishedGalaxyGames(): Promise<number> {
  const names = await indexedDB.databases();
  if (!names.some((d) => d.name === "mighty-review")) return 0;
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("mighty-review", 1);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains("games")) {
        db.close();
        resolve(0);
        return;
      }
      const all = db.transaction("games").objectStore("games").getAll();
      all.onerror = () => reject(all.error);
      all.onsuccess = () => {
        const games = all.result as { game: string; over: boolean }[];
        db.close();
        resolve(games.filter((g) => g.game === "galaxy" && g.over).length);
      };
    };
  });
}

const noOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

test.beforeEach(async ({ page, context }) => {
  // 움직임 줄이기는 화면 시험 설정이 기본으로 켠다(주사위·이동 연출을 기다리지 않는다)
  await useTestSpeed(context);
  await page.addInitScript(() => {
    sessionStorage.setItem("mighty-splash-seen", "1");
    (window as { __galaxySeed?: number }).__galaxySeed = 20261104;
    if (!sessionStorage.getItem("keep")) localStorage.removeItem("galaxy-save");
  });
});

test("은하 한 바퀴: 게임 목록에서 들어가 굴리고 사다가 기권해 판 끝 화면까지 간다", async ({
  page,
}, info) => {
  await page.clock.install();
  await page.goto("/");
  await page
    .getByRole("link", { name: /은하 한 바퀴/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/galaxy$/);
  await expect(
    page.getByRole("heading", { name: "은하 한 바퀴" }),
  ).toBeVisible();
  await expect(page.getByText("실제 돈과 바꿀 수 없어요")).toBeVisible();
  await page.screenshot({ path: info.outputPath("galaxy-home.png") });
  await startSolo(page);
  expect(await page.locator("[data-square]").count()).toBe(32);

  // 몇 걸음 두며 살 수 있으면 산다(결정 창 스크린샷은 처음 사기 창에서)
  let shotBuy = false;
  for (let i = 0; i < 14; i++) {
    await expect(anyAction(page)).toBeVisible({ timeout: 20_000 });
    if (!shotBuy && (await buyButton(page).isVisible())) {
      await expect(page.locator("[data-star-line]")).toBeVisible();
      await page.screenshot({ path: info.outputPath("galaxy-buy.png") });
      shotBuy = true;
    }
    if (!(await playStep(page))) break;
  }
  expect(await noOverflow(page)).toBe(false);
  await page.screenshot({ path: info.outputPath("galaxy-play.png") });

  // 둘러앉기(docs/48 15-6): 자리 카드가 판 둘레에, 나는 판 아래(눕힌 휴대폰은 판 오른쪽)
  await expect(page.locator("[data-player]")).toHaveCount(2);
  const boardBox = await board(page).boundingBox();
  const myBox = await page.locator('[data-player="0"]').boundingBox();
  if (!boardBox || !myBox) throw new Error("판·내 자리가 보이지 않는다");
  if (info.project.name === "phone-landscape")
    expect(myBox.x).toBeGreaterThanOrEqual(boardBox.x + boardBox.width - 1);
  else expect(myBox.y).toBeGreaterThanOrEqual(boardBox.y + boardBox.height - 1);
  // 달의 길과 내 관측 의뢰서(첫 굴림 뒤에 정해진다)
  await expect(page.locator("[data-moon]")).toHaveCount(1);
  await expect(page.locator('[data-request-slip="0"]')).toBeVisible();
  await expect(page.locator('[data-request-slip="1"]')).toHaveCount(0);
  // 반응 보내기: 컴퓨터 자리 카드를 눌러 박수를 보내면 그 카드 위에 떠오른다
  await page.getByRole("button", { name: /에게 반응 보내기/ }).click();
  await page.locator('[data-react="clap"]').click();
  await expect(
    page.locator('[data-player="1"] [data-reaction="clap"]'),
  ).toBeVisible();

  // 내 굴리기 차례에 기권해 판 끝 화면(가운데 띠·결과·순위 표)을 본다
  await endHeld(page, async () => {
    await untilMyRoll(page);
    await resign(page);
  });
  await expect(page.locator("[data-result-banner]")).toBeVisible();
  // 순위표는 띠가 사라진 뒤에 뜬다
  await bannerPassed(page);
  await expect(over(page)).toBeVisible();
  await expect(status(page)).toHaveText(/기권|등/);
  await expect(page.locator("[data-standings]")).toBeVisible();
  expect(await noOverflow(page)).toBe(false);
  await page.screenshot({ path: info.outputPath("galaxy-end.png") });

  // 다 끝난 게임은 이어하기에 남지 않는다
  await over(page).click();
  await expect(
    page.getByRole("button", { name: /나홀로 은하 한 바퀴/ }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /이어하기/ })).toHaveCount(0);
});

test("은하 한 바퀴: 하던 게임은 새로고침해도 이어 한다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  // 저장은 화면 크기와 상관없다
  await page.goto("/galaxy");
  await startSolo(page);
  for (let i = 0; i < 4; i++) await playStep(page);
  await untilMyRoll(page);
  const owned = await page.locator("[data-owner]").count();
  const cash = await page.locator('[data-cash="0"]').first().textContent();
  await page.evaluate(() => sessionStorage.setItem("keep", "1"));
  await page.reload();
  await page.getByRole("button", { name: /이어하기/ }).click();
  await expect(board(page)).toBeVisible();
  await expect(rollButton(page)).toBeVisible();
  await expect(page.locator("[data-owner]")).toHaveCount(owned);
  await expect(page.locator('[data-cash="0"]').first()).toHaveText(cash ?? "");
  // 이어서 굴리기가 된다(내 사슬 공개도 자동)
  await playStep(page);
  await playStep(page);
});

test(
  "은하 한 바퀴: 끝낸 판은 내 기록에 쌓이고 복기에서 다시 본다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 기록은 화면 크기와 상관없다
    await page.goto("/galaxy");
    await startSolo(page);
    for (let i = 0; i < 3; i++) await playStep(page);
    await untilMyRoll(page);
    await resign(page);
    await expect(status(page)).toHaveText("기권했어요.");
    await expect
      .poll(() => page.evaluate(finishedGalaxyGames), { intervals: [50] })
      .toBe(1);

    await page.goto("/profile?game=galaxy");
    await expect(
      page.getByRole("tab", { name: "✶ 은하 한 바퀴" }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText("1판 중 0번 1등")).toBeVisible();
    await expect(page.getByText(/\d+\/24/)).toBeVisible();

    await page.goto("/review");
    await page.getByRole("button", { name: /✶ 은하 한 바퀴 · 혼자/ }).click();
    await expect(board(page)).toBeVisible();
    await page.getByRole("button", { name: "처음" }).click();
    await page.getByRole("button", { name: "한 수 앞으로" }).click();
    await expect(page.getByRole("status").first()).toHaveText(/1\/\d+/);
    await page.screenshot({ path: info.outputPath("galaxy-review.png") });
  },
);

test(
  "은하 한 바퀴 연출: 남의 별에 멈춰 사들여 별자리를 완성하면 선이 이어지고, 계절이 바뀌면 공문이 내려온다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 연출 순서는 화면 크기와 상관없다
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.clock.install();
    // 정해진 장면: 나는 오리온 별 둘, 컴퓨터(중수)는 벨라트릭스(27). 나는 21에서 2·4로 벨라트릭스에 멈춘다.
    // 9차례째라 이번 차례가 끝나면 겨울 하늘이 된다
    await page.addInitScript(() => {
      (window as { __galaxyScenario?: unknown }).__galaxyScenario = {
        rules: {
          players: 2,
          length: "standard",
          takeover: true,
          seasonal: true,
          sky: "seasons",
        },
        level: 1,
        seed: 5,
        round: 9,
        positions: [21, 0],
        dice: [[2, 4]],
        stars: [
          { square: 9, owner: 0 },
          { square: 10, owner: 0 },
          { square: 27, owner: 1 },
        ],
      };
    });
    await page.goto("/galaxy");
    await speedUpAnimations(page);
    await ready(page);
    await page.getByRole("button", { name: /나홀로 은하 한 바퀴/ }).click();
    await expect(rollButton(page)).toBeVisible();
    await expect(page.locator("[data-pair-line]")).toHaveCount(1);

    // 도착 인수: 벨라트릭스에 멈춰 이용료를 낸 뒤 사들인다(docs/48 2-8, g5)
    await rollButton(page).click();
    const takeover = page.locator("[data-takeover]");
    await fastForwardUntil(page, () => takeover.isVisible(), { step: 100 });
    if (SAVE_SCREENSHOTS)
      await page.screenshot({ path: info.outputPath("galaxy-takeover.png") });
    await takeover.click();
    // 오리온의 실제 선 토막이 내 색으로 모두 이어지고 이름이 떠오를 때까지
    const segments = page.locator(
      '[data-sky-group="Ori"] line:not([data-complete-line]):not([data-pair-line])',
    );
    await fastForwardUntil(
      page,
      async () =>
        (await page.locator("[data-complete-line]").count()) ===
        (await segments.count()),
      { step: 100 },
    );
    expect(await segments.count()).toBeGreaterThan(2);
    // 다 이은 뒤 이름이 떠오른다
    await expect(page.locator("[data-complete-name]")).toBeVisible();
    await page.clock.fastForward(500);
    if (SAVE_SCREENSHOTS)
      await page.screenshot({ path: info.outputPath("galaxy-complete.png") });
    await fastForwardUntil(
      page,
      async () => (await page.locator("[data-moving]").count()) === 0,
    );
    await expect(page.locator("[data-my-group=Ori]")).toContainText("완성");

    // 모두 이번 차례를 마치면 겨울 하늘 공문이 위에서 내려온다(그 전에 공문 칸에 멈춰도 같은 종이)
    for (let i = 0; i < 40; i++) {
      if (await page.locator("[data-notice-paper]").isVisible()) break;
      for (const button of [
        rollButton(page),
        buyButton(page),
        passButton(page),
        bidSkip(page),
        endTurn(page),
        debtPlan(page),
        declineTakeover(page),
      ])
        if (await button.isVisible()) {
          await button.click();
          break;
        }
      await page.clock.fastForward(300);
    }
    await expect(page.locator("[data-notice-paper]")).toBeVisible();
    if (SAVE_SCREENSHOTS)
      await page.screenshot({ path: info.outputPath("galaxy-notice.png") });
  },
);

test(
  "은하 한 바퀴 연출: 유성우의 밤을 켠 판은 마지막 두 차례가 시작될 때 공문이 내려오고 판에 유성이 흐른다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 연출 순서는 화면 크기와 상관없다
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.clock.install();
    // 2인 기본 판은 36차례: 34차례가 끝나면 유성우의 밤(35·36차례)
    await page.addInitScript(() => {
      (window as { __galaxyScenario?: unknown }).__galaxyScenario = {
        rules: {
          players: 2,
          length: "standard",
          takeover: false,
          seasonal: true,
          meteor: true,
          sky: "seasons",
        },
        level: 1,
        seed: 5,
        round: 34,
        stars: [
          { square: 15, owner: 0 },
          { square: 14, owner: 0 },
          { square: 26, owner: 1 },
        ],
      };
    });
    await page.goto("/galaxy");
    await speedUpAnimations(page);
    await ready(page);
    await page.getByRole("button", { name: /나홀로 은하 한 바퀴/ }).click();
    await expect(rollButton(page)).toBeVisible();
    await expect(page.locator("[data-meteor-shower]")).toHaveCount(0);
    const paper = page.locator("[data-notice-paper]", {
      hasText: "유성우의 밤",
    });
    for (let i = 0; i < 60; i++) {
      if (await paper.isVisible()) break;
      for (const button of [
        rollButton(page),
        buyButton(page),
        passButton(page),
        bidSkip(page),
        endTurn(page),
        debtPlan(page),
        declineTakeover(page),
      ])
        if (await button.isVisible()) {
          await button.click();
          break;
        }
      await page.clock.fastForward(300);
    }
    await expect(paper).toBeVisible();
    await expect(page.locator("[data-meteor-shower]")).toHaveCount(1);
    if (SAVE_SCREENSHOTS)
      await page.screenshot({
        path: info.outputPath("galaxy-meteor-notice.png"),
      });
    await fastForwardUntil(
      page,
      async () => (await page.locator("[data-moving]").count()) === 0,
    );
    await expect(board(page)).toContainText("유성우의 밤");
    if (SAVE_SCREENSHOTS)
      await page.screenshot({ path: info.outputPath("galaxy-meteor.png") });
  },
);

/** 온라인 시험에서 누르는 할 일 단추들 */
const stepButtons = (page: Page) => [
  rollButton(page),
  passButton(page),
  bidSkip(page),
  endTurn(page),
  debtPlan(page),
  declineTakeover(page),
];

/**
 * 보이는 내 할 일 하나를 하고 그 단추가 사라질 때까지(방장이 받을 때까지) 기다린다. 했으면 true.
 * 앞 걸음 화면을 다 보이기 전에 누르면 저장소가 「잠깐만요」로 받지 않으므로, 단추가 남아 있으면 다시 누른다
 */
async function stepIfReady(page: Page): Promise<boolean> {
  for (const button of stepButtons(page))
    if (await button.isVisible()) {
      await expect(async () => {
        if (await button.isVisible()) await button.click({ timeout: 1_000 });
        await expect(button).toBeHidden({ timeout: 500 });
      }).toPass({ timeout: 20_000 });
      return true;
    }
  return false;
}

/** 이 탭에 할 일 단추가 보이나 */
async function hasStep(page: Page): Promise<boolean> {
  for (const button of stepButtons(page))
    if (await button.isVisible()) return true;
  return false;
}

test(
  "은하 한 바퀴 온라인: 방장이 방을 만들고 친구가 링크로 들어와 두다가 기권으로 끝내고 판 끝 검증을 통과한다",
  { tag: "@only-desktop" },
  async ({ context }, info) => {
    // 데스크톱에서만 돌린다
    const host = await context.newPage();
    const guest = await context.newPage();
    const errors: string[] = [];
    for (const p of [host, guest])
      p.on("pageerror", (e) => errors.push(e.message));

    await host.goto("/galaxy?net=local");
    await ready(host);
    await host.getByRole("button", { name: "옵션" }).click();
    await host.getByRole("button", { name: "2명", exact: true }).click();
    await host.getByRole("button", { name: "짧은 판", exact: true }).click();
    await host.getByRole("button", { name: "처음으로" }).click();
    await host.getByRole("button", { name: /다함께 은하 한 바퀴/ }).click();
    await host.getByPlaceholder("친구에게 보일 이름").fill("방장");
    await host.getByRole("button", { name: "방 만들기", exact: true }).click();
    const link = await host.locator("input[readonly]").inputValue();
    expect(link).toContain("/galaxy");
    if (SAVE_SCREENSHOTS)
      await host.screenshot({
        path: info.outputPath("galaxy-online-lobby.png"),
      });

    await guest.goto(link);
    // 가장 긴 이름(12자)
    const friend = "1가나다라마바사아자차카";
    await guest.getByPlaceholder("친구에게 보일 이름").fill(friend);
    await guest.getByRole("button", { name: "들어가기" }).click();
    await expect(
      guest.getByText("방장이 시작하기를 기다리는 중"),
    ).toBeVisible();
    await expect(host.getByText(friend)).toBeVisible();
    await host.getByRole("button", { name: "시작하기" }).click();
    await expect(board(guest)).toBeVisible();
    await expect(guest.locator("[data-player]").first()).toContainText(
      /방장|나/,
    );

    // 눕힌 좁은 휴대폰: 두 자리 카드가 화면 안에 다 들고, 긴 이름도 별빛에 밀려 사라지지 않는다
    const size = host.viewportSize();
    await host.setViewportSize({ width: 568, height: 320 });
    await expect(host.locator("[data-table-mode='short']")).toBeVisible();
    const cardsFit = async (what: string) => {
      for (const card of await atLeastOne(host.locator("[data-player]"))) {
        const box = await card.boundingBox();
        expect(box?.x, what).toBeGreaterThanOrEqual(0);
        expect((box?.x ?? 0) + (box?.width ?? 0), what).toBeLessThanOrEqual(
          568,
        );
        // 글이 카드 밖으로 넘치지 않는다
        expect(
          await card.evaluate((el) => el.scrollWidth - el.clientWidth),
          what,
        ).toBeLessThanOrEqual(0);
      }
      const name = await host
        .locator("[data-player]")
        .getByText(friend)
        .boundingBox();
      // 넓은 글꼴도 한 글자가 14px을 넘지 않으니 네 글자 넘게 보인다
      expect(name?.width, what).toBeGreaterThan(56);
    };
    await cardsFit("이 기기 글꼴");
    if (SAVE_SCREENSHOTS)
      await host.screenshot({ path: info.outputPath("galaxy-low.png") });
    for (const card of await atLeastOne(host.locator("[data-player]")))
      await widenText(card);
    await cardsFit("넓은 글꼴");
    if (SAVE_SCREENSHOTS)
      await host.screenshot({ path: info.outputPath("galaxy-low-wide.png") });
    if (size) await host.setViewportSize(size);

    // 둘이 몇 번씩 굴리고 정한 뒤 방장이 기권한다. 판 끝 검증은 그때까지의 주사위·공문·입찰·별빛을
    // 모두 다시 계산한다. 끝까지 두는 진행은 엔진·방 단위 시험이 본다.
    let actions = 0;
    for (let i = 0; i < 40 && actions < 10; i++) {
      // 두 탭 가운데 한쪽에 할 일이 생기거나 판이 끝날 때까지 기다린다.
      await expect
        .poll(
          async () =>
            (await hasStep(host)) ||
            (await hasStep(guest)) ||
            (await over(host).isVisible()),
          { timeout: 20_000 },
        )
        .toBe(true);
      if (await over(host).isVisible()) break;
      for (const p of [host, guest]) if (await stepIfReady(p)) actions++;
    }
    expect(actions).toBeGreaterThanOrEqual(4);
    if (SAVE_SCREENSHOTS)
      await guest.screenshot({
        path: info.outputPath("galaxy-online-guest.png"),
      });
    if (!(await over(host).isVisible())) {
      const resign = host.getByRole("button", { name: "기권" });
      await expect(resign).toBeEnabled({ timeout: 20_000 });
      await resign.click();
      await host.getByRole("button", { name: "기권하기" }).click();
    }
    await expect(over(host)).toBeVisible({ timeout: 20_000 });
    await expect(over(guest)).toBeVisible({ timeout: 20_000 });

    // 방장이 나가면 기록이 공개되고, 참가자가 모든 걸음을 다시 계산해 확인한다.
    await leaveOnline(host, "← 은하 한 바퀴");
    await expect(guest.getByText(/검증.*문제없음/)).toBeVisible({
      timeout: 15_000,
    });
    if (SAVE_SCREENSHOTS)
      await guest.screenshot({
        path: info.outputPath("galaxy-online-guest-end.png"),
      });
    expect(errors).toEqual([]);
  },
);

test(
  "은하 한 바퀴 배우기: 단원을 끝내고, 미션은 틀리면 다시 한다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 배우기 진행은 크기와 상관없다(화면 배치는 아래 시험이 크기마다 본다)
    const next = () =>
      page.getByRole("button", { name: "다음", exact: true }).click();
    await page.goto("/galaxy");
    await ready(page);
    await page.getByRole("button", { name: /은하 한 바퀴 배우기/ }).click();
    await expect(page.getByText(`0/${GALAXY_LESSONS.length}`)).toBeVisible();

    // 1단원: 설명 둘 → 퀴즈 셋(틀리면 다시 풀기, 마지막은 자산이 같을 때 순위)
    await page.getByRole("button", { name: /어떤 게임/ }).click();
    await next();
    await next();
    await page.getByRole("button", { name: "다음 판으로 이어진다" }).click();
    await expect(page.getByText("아쉬워요")).toBeVisible();
    await page.getByRole("button", { name: "다시 풀기" }).click();
    await page.getByRole("button", { name: "판과 함께 사라진다" }).click();
    await expect(page.getByText("정답이에요!")).toBeVisible();
    await next();
    await page.getByRole("button", { name: /^자산/ }).click();
    await next();
    await page.getByRole("button", { name: "컴퓨터", exact: true }).click();
    await expect(page.getByText("정답이에요!")).toBeVisible();
    await next();
    await expect(page.getByText("단원 완료!")).toBeVisible();
    await page.getByRole("button", { name: "단원 목록으로" }).click();
    await expect(page.getByText(`1/${GALAXY_LESSONS.length}`)).toBeVisible();

    // 2단원 미션: 정해 둔 눈(1·1 → 2·3)으로 굴려 우주국에 멈춘다
    await page.getByRole("button", { name: /주사위와 한 바퀴/ }).click();
    await next();
    await next();
    await page
      .getByRole("button", { name: "8칸 가고 한 번 더 굴린다" })
      .click();
    await next();
    await page.getByRole("button", { name: "미션 시작" }).click();
    for (let i = 0; i < 2; i++) await rollButton(page).click();
    await expect(page.getByRole("dialog", { name: "미션 성공" })).toBeVisible({
      timeout: 10_000,
    });
    await next();
    await page.getByRole("button", { name: "단원 목록으로" }).click();

    // 3단원: 이용료·자산 퀴즈 넷 → 미션(넘기면 실패 → 다시 하기 → 사면 성공)
    await page.getByRole("button", { name: /별 사기와 이용료/ }).click();
    await next();
    await next();
    for (const answer of ["✦40", "✦30", "✦1,036", "✦976"]) {
      await page.getByRole("button", { name: answer, exact: true }).click();
      await expect(page.getByText("정답이에요!")).toBeVisible();
      await next();
    }
    await page.getByRole("button", { name: "미션 시작" }).click();
    await rollButton(page).click();
    await passButton(page).click();
    await expect(page.getByRole("dialog", { name: "미션 실패" })).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole("button", { name: "다시 하기" }).click();
    await rollButton(page).click();
    await expect(buyButton(page)).toBeVisible();
    await page.screenshot({ path: info.outputPath("galaxy-mission.png") });
    await buyButton(page).click();
    await expect(page.getByRole("dialog", { name: "미션 성공" })).toBeVisible({
      timeout: 10_000,
    });
    await next();
    await expect(page.getByText("단원 완료!")).toBeVisible();

    // 미션 대국은 이어하기에 남지 않는다
    await page.goto("/galaxy");
    await ready(page);
    await expect(
      page.getByText(`3/${GALAXY_LESSONS.length} 단원 마침`),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /이어하기/ })).toHaveCount(0);
  },
);

test(
  "은하 한 바퀴 배우기 「막기」 미션: 리겔을 맡기지 않으면 고수 컴퓨터가 사들여 실패, 맡기면 막아 성공",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    const next = () =>
      page.getByRole("button", { name: "다음", exact: true }).click();
    await page.goto("/galaxy");
    await ready(page);
    await page.getByRole("button", { name: /은하 한 바퀴 배우기/ }).click();
    await page.getByRole("button", { name: /남의 별자리 완성을/ }).click();
    await next();
    await next();
    // 퀴즈 여덟(정답은 tutorial-auction.test.ts가 판정 함수로 본다)
    for (const answer of [
      "레굴루스",
      "입찰로 사서 완성할 수 있어요",
      "✦130",
      "✦164",
      "사들이지 못해요",
      "사들여도 완성하지 못해요",
      "✦42",
      "완성하지 못해요",
    ]) {
      await page
        .getByRole("button", { name: answer, exact: true })
        .last()
        .click();
      await expect(page.getByText("정답이에요!")).toBeVisible();
      await next();
    }
    await page.getByRole("button", { name: "미션 시작" }).click();
    // 맡기지 않고 굴려 내 별 마르카브에 멈춘 뒤 차례를 마치면, 고수 컴퓨터가 리겔에 멈춰 사들인다
    await rollButton(page).click();
    await endTurn(page).click();
    await expect(page.getByRole("dialog", { name: "미션 실패" })).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole("button", { name: "다시 하기" }).click();
    // 굴리기 전에 정거장 관리에서 리겔을 맡긴다
    await page.getByText("정거장 관리").click();
    await page
      .locator("li", { hasText: "리겔" })
      .locator('[data-manage="mortgage"]')
      .click();
    if (SAVE_SCREENSHOTS)
      await page.screenshot({
        path: info.outputPath("galaxy-learn-block-mission.png"),
      });
    await rollButton(page).click();
    await endTurn(page).click();
    await expect(page.getByRole("dialog", { name: "미션 성공" })).toBeVisible({
      timeout: 20_000,
    });
  },
);

/** 여섯 단원을 마친 채 배우기 목록을 연다 */
async function openLearn(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem(
      "galaxy-tutorial",
      JSON.stringify({
        state: {
          completed: ["goal", "dice", "buy", "link", "notice", "auction"],
        },
        version: 0,
      }),
    );
  });
  await page.goto("/galaxy");
  await ready(page);
  await page.getByRole("button", { name: /은하 한 바퀴 배우기/ }).click();
  await expect(page.getByText(`6/${GALAXY_LESSONS.length}`)).toBeVisible();
}

test("은하 한 바퀴 배우기 화면: 단원 목록, 별자리 그림 퀴즈, 공문 퀴즈, 실전 이용료 퀴즈 장면, 별자리 퀴즈", async ({
  page,
}, info) => {
  await openLearn(page);
  expect(await noOverflow(page)).toBe(false);
  await page.screenshot({ path: info.outputPath("galaxy-learn-home.png") });

  // 7단원: 선 그림을 보고 별자리 이름 고르기
  await page.getByRole("button", { name: /별자리 익히기 ①/ }).click();
  await page.getByRole("button", { name: "다음", exact: true }).click();
  await expect(page.locator('[data-scene-sky="Ori"]')).toBeVisible();
  await page.getByRole("button", { name: "오리온자리" }).click();
  await expect(page.getByText("정답이에요!")).toBeVisible();
  expect(await noOverflow(page)).toBe(false);
  await page.screenshot({ path: info.outputPath("galaxy-learn-sky.png") });
  await page.getByRole("button", { name: "단원 나가기" }).click();

  // 5단원(끝낸 단원 다시 보기): 공문 퀴즈의 판 그림과 공문 종이
  await page.getByRole("button", { name: /우주국 공문과 소행성대/ }).click();
  await page.getByRole("button", { name: "다음", exact: true }).click();
  await expect(page.locator("[data-scene-card]")).toBeVisible();
  await expect(page.locator("[data-galaxy-board]")).toBeVisible();
  expect(await noOverflow(page)).toBe(false);
  await page.screenshot({ path: info.outputPath("galaxy-learn-card.png") });
  await page.getByRole("button", { name: "단원 나가기" }).click();

  // 9단원 실전: 이용료 퀴즈 장면이 계절·달·유성우·공문을 판 그림에 보인다
  await page.getByRole("button", { name: /입문 컴퓨터와 짧은 판/ }).click();
  await page.getByRole("button", { name: "다음", exact: true }).click();
  await expect(page.getByText("이용료 셈 모두")).toBeVisible();
  await page.getByRole("button", { name: "다음", exact: true }).click();
  const board = page.locator("[data-galaxy-board]");
  const rentQuizzes: [string, (b: typeof board) => Promise<void>][] = [
    ["✦50", (b) => expect(b.getByText("겨울 하늘")).toBeVisible()],
    ["✦30", (b) => expect(b.getByText("가을 하늘")).toBeVisible()],
    ["✦70", (b) => expect(b.locator("[data-moon]")).toBeVisible()],
    ["✦10", (b) => expect(b.locator("[data-moon]")).toBeVisible()],
    ["✦60", (b) => expect(b.locator("[data-moon]")).toBeVisible()],
    ["✦60", (b) => expect(b.getByText("유성우의 밤")).toBeVisible()],
    ["✦150", () => expect(page.locator("[data-scene-card]")).toBeVisible()],
  ];
  for (const [i, [answer, sceneShows]] of rentQuizzes.entries()) {
    await sceneShows(board);
    await page.getByRole("button", { name: answer, exact: true }).click();
    await expect(page.getByText("정답이에요!")).toBeVisible();
    expect(await noOverflow(page)).toBe(false);
    if (SAVE_SCREENSHOTS)
      await page.screenshot({
        path: info.outputPath(`galaxy-learn-rent-${i + 3}.png`),
        fullPage: true,
      });
    await page.getByRole("button", { name: "다음", exact: true }).click();
  }
  await expect(page.getByRole("button", { name: "미션 시작" })).toBeVisible();
  await page.getByRole("button", { name: "단원 나가기" }).click();

  // 별자리 퀴즈: 하나 풀면 이 기기 기록이 쌓인다. 첫 문제는 온도가 나오고 풀이가 가장 긴 것으로 정한다
  const longest = longestHotterQuestion();
  await page.evaluate((question) => {
    (window as { __galaxyStarQuiz?: unknown }).__galaxyStarQuiz = question;
  }, longest);
  await page.locator("[data-tutorial-extra]").click();
  await expect(page.locator("[data-star-quiz] h2")).toHaveText(
    longest.question.replaceAll("**", ""),
  );
  await expect(page.locator("[data-star-quiz-score]")).toContainText("0/0");
  await page.locator("[data-star-option]").first().click();
  await expect(page.locator("[data-star-quiz-score]")).toContainText("/1");
  expect(await noOverflow(page)).toBe(false);
  await page.screenshot({ path: info.outputPath("galaxy-star-quiz.png") });
  // 좁은 휴대폰에서도 낱말 중간이나 온도의 숫자와 K 사이에서 갈리지 않는다
  if (info.project.name === "phone-portrait") {
    // 최대 폭을 줄여 가며 재므로 창이 넓을 때 먼저 잰다
    const kelvin = await kelvinSplits(
      page.locator("[data-star-quiz] div:has(> p.font-bold)"),
      everyPixel(200, 330),
    );
    expect(kelvin.checked).toBeGreaterThan(0);
    expect(kelvin.split).toEqual([]);
    await page.setViewportSize({ width: 320, height: 640 });
    const texts = page.locator(
      "[data-star-quiz] :is(h2, p, [data-star-option], div:has(> p.font-bold))",
    );
    const { checked, broken } = await brokenWords(texts);
    expect(checked).toBeGreaterThan(5);
    expect(broken).toEqual([]);
  }
});

// 배우기 상자는 512px까지라 PC와 휴대폰 가로의 배치가 같다. 크기마다 처음부터 풀지 않고 한 번 풀며 쪽마다 폭 둘을 잰다(docs/38 24절)
test(
  "은하 한 바퀴 셈과 전략 단원: 설명 글은 PC와 휴대폰 폭에서 낱말 중간에서 끊기지 않고, 첫 퀴즈는 판 장면을 보고 푼다",
  {
    tag: "@only-desktop",
  },
  async ({ page }, info) => {
    await openLearn(page);
    const sizes = [
      { width: 1280, height: 720 },
      { width: 412, height: 839 },
    ];
    /** 지금 창 크기부터 재고, 다른 크기로 바꿔 한 번 더 잰다 */
    const atBothWidths = async (check: (width: number) => Promise<void>) => {
      const now = page.viewportSize()?.width;
      for (const size of now === sizes[0]?.width ? sizes : sizes.toReversed()) {
        if (page.viewportSize()?.width !== size.width)
          await page.setViewportSize(size);
        await check(size.width);
      }
    };
    const board = page.locator("[data-galaxy-board]");
    // 설명 글이 낱말 중간에서 끊기지 않고, 첫 퀴즈의 판 장면(우주선 수, 판 없는 퀴즈는 null)과 정답.
    // 「무엇을 살까」부터 셋은 넷이서 하는 판 장면(컴퓨터 셋)
    const strategy: [RegExp, string[], string, string, number | null][] = [
      [
        /우주국 지원금이 줄어든다/,
        ["우주국 지원금", "우주국을 지나는 여러 길"],
        "✦120",
        "galaxy-learn-salary",
        2,
      ],
      [
        /어느 칸에 멈출지 확률/,
        ["두 눈의 합", "더블과 한 번 더"],
        "6가지",
        "galaxy-learn-sums",
        null,
      ],
      [
        /모퉁이 셋에만 많이 멈춘다/,
        ["모퉁이 셋에 많이 멈춰요", "자주 멈추기보다 값"],
        "소행성대",
        "galaxy-learn-where",
        2,
      ],
      [
        /사서 이득인 별과/,
        ["기대 자산", "외톨이 별·잇는 별·완성하는 별"],
        "✦34",
        "galaxy-learn-what",
        4,
      ],
      [
        /남의 별을 사 와서/,
        ["이긴 사람은 대개 완성했어요", "사들이기", "사들일 수 없는 별"],
        "✦270",
        "galaxy-learn-complete",
        4,
      ],
      [
        /정거장 올리기의 득실/,
        ["올리면 자산이 줄어요", "본전 차례"],
        "약 13번",
        "galaxy-learn-when",
        4,
      ],
      [
        /가장 큰 이용료를 셈해/,
        [
          "다음 굴림에 낼 수 있는 이용료",
          "별빛이 모자라면",
          "공문으로 내는 별빛",
        ],
        "✦60",
        "galaxy-learn-reserve",
        2,
      ],
      [
        /남이 멈출 차례의 계절과 달/,
        ["계절이 바뀌는 차례", "달의 길과 유성우의 밤"],
        "✦120",
        "galaxy-learn-seasons",
        2,
      ],
      [
        /공문에서 받을 값과 의뢰 덤/,
        ["별 사실로 셈하는 공문", "별자리 공문과 관측 의뢰"],
        "✦90",
        "galaxy-learn-cards",
        2,
      ],
      [
        /봉투에 적을 값을 정한다/,
        ["본전 값", "적을 수 있는 값과 같은 값"],
        "✦256",
        "galaxy-learn-bid",
        4,
      ],
      [
        /남의 별자리 완성을/,
        ["막는 별", "사들이기와 맡겨 막기"],
        "레굴루스",
        "galaxy-learn-block",
        4,
      ],
      [
        /자산을 줄이는 일/,
        ["판 끝 순위는 자산으로", "마지막 차례에 하면 손해인 일"],
        "✦44 줄어요",
        "galaxy-learn-endgame",
        2,
      ],
    ];
    // 쪽을 넘기기만 하는 누르기는 단추가 멈췄는지 화면을 두 번 그려 보는 일을 하지 않고 바로 보낸다. 마우스로 누르는 것은
    // 앞의 「은하 한 바퀴 배우기 화면」 시험이 보고, 여기서는 문제 답만 마우스로 누른다
    const turnTo = (name: string | RegExp) =>
      page
        .getByRole("button", { name, exact: typeof name === "string" })
        .dispatchEvent("click");
    let signsChecked = 0;
    for (const [lesson, titles, answer, shot, ships] of strategy) {
      await turnTo(lesson);
      // 설명 둘: 문단마다 낱말 경계에서만 줄이 바뀐다
      for (const [i, title] of titles.entries()) {
        const paragraphs = page
          .getByRole("heading", { name: title, exact: true })
          .locator("xpath=following-sibling::p");
        await expect(paragraphs.first()).toBeVisible();
        const words = (s: string) => s.split(/\s+/).filter(Boolean);
        await atBothWidths(async (width) => {
          for (const { lines, text } of await renderedLinesAll(paragraphs))
            expect(
              lines.flatMap(words),
              `${width}px 화면 줄 ${JSON.stringify(lines)}이 낱말 중간에서 끊겼다`,
            ).toEqual(words(text));
          await page.screenshot({
            path: info.outputPath(`${shot}-explain-${i + 1}-${width}.png`),
            fullPage: true,
          });
        });
        await turnTo("다음");
      }
      if (ships === null) await expect(board).toHaveCount(0);
      else {
        await expect(board).toBeVisible();
        await expect(board.locator("[data-ship]")).toHaveCount(ships);
      }
      // 판 칸 단추(「소행성대」 등)와 이름이 같을 수 있어, 판 그림 아래 보기 단추(마지막)를 누른다
      await page
        .getByRole("button", { name: answer, exact: true })
        .last()
        .click();
      await expect(page.getByText("정답이에요!")).toBeVisible();
      // 풀이의 셈식(「✦520 − ✦300 = ✦220」)도 좁은 칸에서 기호가 줄 끝에 남지 않는다
      const solution = page
        .locator("main [data-live-box]")
        .filter({ hasText: "정답이에요!" });
      const signs = await signSplits(solution, SIGN_WIDTHS);
      expect(signs.split, `${shot} 줄 끝에 남은 셈 기호`).toEqual([]);
      // 단원마다 따로 본다: 풀이에 셈식이 있으면 적어도 그 등호는 모두 쟀다
      const equals = (await solution.innerText()).match(/\s=\s/g) ?? [];
      expect(signs.checked, `${shot}에서 잰 셈 기호`).toBeGreaterThanOrEqual(
        equals.length * SIGN_WIDTHS.length,
      );
      signsChecked += signs.checked;
      await atBothWidths(async (width) => {
        expect(await noOverflow(page), `${width}px`).toBe(false);
        await page.screenshot({
          path: info.outputPath(`${shot}-quiz-${width}.png`),
          fullPage: true,
        });
      });
      await turnTo("단원 나가기");
    }
    expect(signsChecked).toBeGreaterThan(0);
  },
);
