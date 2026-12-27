import type { Locator } from "@playwright/test";

import { bannerPassed } from "./round-banner";
import {
  expect,
  fastForwardUntil,
  holdClock,
  type Page,
  ready,
  speedUpAnimations,
  test,
} from "./test";
import { expectDragPlays, firstCard } from "./touch-hand";
import { linesBreakAtSpaces, widenText } from "./word-wrap";

/*
 * 원카드 화면 시험(docs/42 14절). 혼자 하기는 `?seed=`로 패를 정한다(씨앗 10: 둘이서 5장, 첫 차례에 7을 낼 수 있다).
 * 컴퓨터 대기·외침 창·누르고 있는 시간은 모두 타이머라 `page.clock`으로 감는다(실제 시간으로 기다리지 않는다).
 * 규칙·외침 판정·컴퓨터는 단위 시험(onecard/match.test.ts, bots.test.ts)이 본다. 여기서는 화면으로만 보이는 것을
 * 확인할 지점까지만 본다: 시작 → 7 무늬 고르기 → 먹기 → 더미 치기(말풍선) → 기권으로 판 끝 화면
 */

const hand = (page: Page) => page.getByRole("region", { name: "내 손패" });
const pile = (page: Page) => page.locator("[data-pile]");
const drawButton = (page: Page) => page.getByRole("button", { name: /먹기$/ });

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
}

const myTurn = async (page: Page) =>
  (await hand(page).getAttribute("data-turn")) !== null;

/** 내 차례가 될 때까지 컴퓨터 대기 시계를 감는다 */
const waitTurn = (page: Page) => fastForwardUntil(page, () => myTurn(page));

/** 가운데 더미를 150ms 넘게 누르고 있다 떼기(원카드!). 누르는 시간은 시계를 옮겨 만든다 */
async function slap(page: Page, { clickOnly = false } = {}) {
  // 지금 판을 그린 프레임이 적힌 뒤에 친다(앞 판 청구가 되지 않게)
  await fastForwardUntil(
    page,
    () =>
      pile(page).evaluate(
        (el) =>
          el.getAttribute("data-shown-turn") ===
          el.getAttribute("data-turn-no"),
      ),
    { step: 16 },
  );
  if (clickOnly) {
    await pile(page).evaluate((el: HTMLElement) => el.click());
    return;
  }
  await pile(page).dispatchEvent("pointerdown", {
    pointerId: 1,
    button: 0,
    isPrimary: true,
  });
  await page.clock.fastForward(200);
  await pile(page).dispatchEvent("pointerup", { pointerId: 1, button: 0 });
}

/** 손패 카드 하나를 낸다. 휴대폰은 한 번 겨누고 다시 눌러 낸다 */
async function playCard(page: Page, card: string, touch: boolean) {
  const button = hand(page).locator(`[data-card="${card}"]`);
  if (touch) {
    await button.tap();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await button.tap();
  } else await button.click();
}

test.beforeEach(async ({ page }) => {
  await page.clock.install();
  await speedUpAnimations(page);
  await page.addInitScript(() => {
    sessionStorage.setItem("mighty-splash-seen", "1");
    localStorage.removeItem("onecard-save");
  });
});

test("원카드: 손패를 손가락으로 위로 끌어 놓으면 나간다", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  await page.goto("/onecard?seed=7");
  await page.getByRole("button", { name: /나홀로 원카드/ }).click();
  await waitTurn(page);
  // 7은 내기 전에 무늬를 묻는다
  const cards = hand(page).locator('[data-playable]:not([data-card$="7"])');
  await expectDragPlays(page, await firstCard(hand(page), cards));
});

test("원카드: 들어가 단계를 고르고 7·먹기·더미 치기를 한 뒤 기권으로 판 끝 화면을 본다", async ({
  page,
}, info) => {
  const touch = info.project.name.startsWith("phone");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  await page
    .getByRole("link", { name: /원카드/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/onecard$/);
  await ready(page);
  await expect(page.getByRole("heading", { name: "원카드" })).toBeVisible();
  await noOverflow(page);
  await page.screenshot({ path: info.outputPath("onecard-home.png") });

  await page.getByRole("button", { name: "옵션" }).click();
  await page.getByRole("button", { name: "2명", exact: true }).click();
  await page.getByRole("button", { name: "5장", exact: true }).click();
  await page.getByRole("button", { name: "한 명이 다 내면 끝" }).click();
  for (const name of ["입문", "중수", "고수"])
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "중수", exact: true }).click();
  await expect(page.getByText(/받아칠 때 쓰려고 아끼고/)).toBeVisible();
  await noOverflow(page);
  await page.screenshot({ path: info.outputPath("onecard-options.png") });
  await page.getByRole("button", { name: "처음으로" }).click();

  await page.goto("/onecard?seed=10");
  await expect(page.getByText(/컴퓨터 1명과 · 5장 · 중수/)).toBeVisible();
  await page.getByRole("button", { name: /나홀로 원카드/ }).click();
  await expect(hand(page)).toBeVisible();
  await expect(page.locator("[data-seat]")).toHaveCount(1);
  await expect(page.getByText("꾹 치면 원카드!")).toHaveCount(0);
  await waitTurn(page);
  await noOverflow(page);
  await page.screenshot({ path: info.outputPath("onecard-table.png") });

  // 7을 내고 무늬를 고른다.
  const seven = await hand(page)
    .locator('[data-playable][data-card$="7"]')
    .first()
    .getAttribute("data-card");
  expect(seven).not.toBeNull();
  // 엎어 둔 카드는 배우기·규칙과 같은 이름(「버린 더미를 치세요」에서 이쪽을 치지 않게)
  await expect(page.locator("[data-deck]")).toContainText(/가져올 더미 \d+장/);
  await playCard(page, seven as string, touch);
  // 무늬를 고르는 동안은 「낼 카드를 누르세요」가 함께 뜨지 않는다(두 안내가 어긋난다)
  await expect(page.getByText("7을 내요. 바꿀 무늬를 고르세요.")).toBeVisible();
  await expect(page.getByText(/낼 카드를 누르세요/)).toHaveCount(0);
  const suits = page.getByRole("group", { name: "바꿀 무늬" });
  await expect(suits.getByRole("button", { name: "스페이드" })).toBeFocused();
  await page.screenshot({ path: info.outputPath("onecard-suits.png") });
  if (!touch) {
    // 「취소」를 Enter로 누른 채 있어도, 초점이 돌아온 7이 다시 눌려 상자가 열리지 않는다
    await suits.getByRole("button", { name: "취소" }).focus();
    await page.keyboard.down("Enter");
    await expect(suits).toHaveCount(0);
    await expect(hand(page).locator(`[data-card="${seven}"]`)).toBeFocused();
    await page.keyboard.down("Enter");
    await expect(suits).toHaveCount(0);
    await page.keyboard.up("Enter");
    await playCard(page, seven as string, touch);
    await expect(suits).toBeVisible();
  }
  const heart = suits.getByRole("button", { name: "하트", exact: true });
  // PC는 초점이 무늬 단추에 있는 채로 숫자 키로 고른다
  if (touch) await heart.click();
  else await page.keyboard.press("3");
  await expect(hand(page).locator(`[data-card="${seven}"]`)).toHaveCount(0);
  await expect(suits).toHaveCount(0);

  // 다음 차례에는 먹는다(낼 카드가 있어도 먹을 수 있다).
  await waitTurn(page);
  const before = await hand(page).getByRole("button").count();
  await drawButton(page).click();
  await expect
    .poll(() => hand(page).getByRole("button").count(), { intervals: [50] })
    .toBeGreaterThan(before);

  // 아무도 한 장이 아닐 때 더미를 치면 헛외침: 말풍선이 잠깐 뜨고 한 장 먹는다.
  // 말풍선은 1.5초뿐이라, 볼 때까지는 시계를 멈추고 감을 때만 가게 한다
  await waitTurn(page);
  const count = await hand(page).getByRole("button").count();
  await holdClock(page);
  await slap(page);
  const bubble = hand(page).locator('[data-bubble="false"]');
  await fastForwardUntil(page, async () => (await bubble.count()) > 0, {
    step: 50,
  });
  await expect(bubble).toBeVisible();
  await expect(hand(page).getByRole("button")).toHaveCount(count + 1);
  await page.screenshot({ path: info.outputPath("onecard-bubble.png") });
  // 말풍선이 떠 있는 동안 다음 걸음이 와도 제때 사라진다
  await drawButton(page).click();
  await expect(hand(page).getByRole("button")).toHaveCount(count + 2);
  await expect(bubble).toBeVisible();
  await page.clock.fastForward(1_500);
  await expect(bubble).toHaveCount(0);

  // 판 끝 화면은 기권으로(docs/21 10절). 판을 끝까지 두지 않는다. 결과 띠도 2.6초뿐이라 시계를 멈춘 채 본다
  await page.getByRole("button", { name: "기권", exact: true }).click();
  await expect(page.getByText("정말 기권할까요?")).toBeVisible();
  await page.getByRole("button", { name: "기권하기" }).click();
  // 결과 띠가 먼저 뜨고, 띠가 사라진 뒤에야 결과 상자가 뜬다(한꺼번에 뜨지 않는다)
  await expect(page.locator("[data-result-banner]")).toBeVisible();
  await expect(page.locator("[data-outcome]")).toHaveCount(0);
  await bannerPassed(page);
  await expect(page.locator("[data-outcome]")).toBeVisible();
  // 기권하면 남은 장수와 상관없이 꼴찌다. 이겼다고 읽히는 글을 쓰지 않는다
  await expect(page.locator("[data-outcome]")).toContainText("기권했어요.");
  await expect(
    page.getByRole("table", { name: "순위표" }).getByRole("row").last(),
  ).toContainText("2등 나 (기권)");
  await expect(page.getByRole("button", { name: "다시 하기" })).toBeVisible();
  await noOverflow(page);
  await page.screenshot({ path: info.outputPath("onecard-end.png") });
  expect(errors).toEqual([]);
});

test("원카드 키보드: 카드를 고른 뒤 Tab으로 간 단추에서 Enter·Space를 누르면 그 단추가 눌리고, 카드를 내거나 외치지 않는다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  await page.goto("/onecard?seed=10");
  await page.getByRole("button", { name: /나홀로 원카드/ }).click();
  await expect(hand(page)).toBeVisible();
  await waitTurn(page);
  const count = await hand(page).getByRole("button").count();
  await page.keyboard.press("ArrowRight");
  const picked = hand(page).locator('[aria-pressed="true"]');
  await expect(picked).toHaveCount(1);
  const card = await picked.getAttribute("data-card");

  const settings = page.getByRole("button", { name: "설정", exact: true });
  const dialog = page.getByRole("dialog", { name: "설정" });
  // 바로 앞에서 Tab으로 들어온다
  await settings.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(settings).toBeFocused();
  for (const key of ["Enter", "Space"]) {
    await page.keyboard.press(key);
    await expect(dialog, key).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(settings).toBeFocused();
    // 외침은 누른 뒤 150ms에 확정된다
    await page.clock.fastForward(200);
    await expect(hand(page).getByRole("button")).toHaveCount(count);
    expect(await myTurn(page)).toBe(true);
  }

  // 단추에 초점이 있어도 화살표로 카드를 다시 고르면 Enter는 그 카드를 낸다
  await page.keyboard.press("ArrowRight");
  await expect(picked).not.toHaveAttribute("data-card", card as string);
  const next = await picked.getAttribute("data-card");
  await page.keyboard.press("Enter");
  await expect(hand(page).locator(`[data-card="${next}"]`)).toHaveCount(0);

  // 화면 읽기 도구처럼 포인터 없이 click만 보내도 더미를 친다
  await waitTurn(page);
  await holdClock(page);
  await slap(page, { clickOnly: true });
  const bubble = hand(page).locator("[data-bubble]");
  await fastForwardUntil(page, async () => (await bubble.count()) > 0, {
    step: 50,
  });
  await expect(bubble).toBeVisible();
});

/** 먹기 단추 아래 끝에서 차례 안내 띠 위 끝까지(px). 겹치면 음수 */
async function drawToStatus(page: Page, status: string | RegExp) {
  await expect(drawButton(page)).toBeVisible();
  // 글 바로 바깥이 띠다
  const line = await page.getByText(status).locator("..").boundingBox();
  const button = await drawButton(page).boundingBox();
  if (!button || !line) throw new Error("단추나 차례 안내가 없다");
  return line.y - (button.y + button.height);
}

test.describe("원카드: 눕힌 좁은 휴대폰", { tag: "@only-desktop" }, () => {
  test.use({ viewport: { width: 568, height: 320 } });

  test("먹기 단추가 차례 안내에 가리지 않는다", async ({ page }, info) => {
    // 씨앗 27: 한 장 먹고 나면 다음 차례에 공격을 받는다(공격 표시까지 있을 때 칸이 가장 높다)
    await page.goto("/onecard?seed=27");
    await page.getByRole("button", { name: /나홀로 원카드/ }).click();
    await expect(hand(page)).toBeVisible();
    await waitTurn(page);
    expect(
      await drawToStatus(page, /낼 카드를 누르세요/),
    ).toBeGreaterThanOrEqual(0);
    await page.screenshot({ path: info.outputPath("onecard-low.png") });

    await drawButton(page).click();
    const attacked = page.getByText(/받아치거나/);
    await fastForwardUntil(page, async () => (await attacked.count()) === 1);
    expect(await drawToStatus(page, /받아치거나/)).toBeGreaterThanOrEqual(0);
    await page.screenshot({ path: info.outputPath("onecard-low-attack.png") });

    // 세운 가장 좁은 휴대폰까지, 글이 가장 길고 글꼴이 넓어도 더미 이름과 공격 줄이 화면 옆으로 잘리지 않는다
    const middle = page.getByRole("region", { name: "가운데" });
    const fits = async (what: string) => {
      for (const [width, height] of [
        [568, 320],
        [320, 568],
      ] as const) {
        await page.setViewportSize({ width, height });
        await expect
          .poll(() => middleProblems(middle), `${what} ${width}px`)
          .toEqual([]);
        const path = info.outputPath(`onecard-${what}-${width}.png`);
        await page.screenshot({ path });
      }
    };
    await fits("공격");
    await fillWidest(middle);
    await fits("가장 긴 글");
    await widenText(middle);
    await fits("넓은 글꼴");
  });
});

/** 가운데 칸의 글을 가장 긴 경우로 바꾼다: 두 자리 장수와 공격, 7로 바꾼 다이아몬드 */
function fillWidest(middle: Locator): Promise<void> {
  return middle.evaluate((el) => {
    const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const node = texts.currentNode as Text;
      node.data = node.data.replace(/^\d+/, "48");
    }
    const suit = el.querySelector("[data-suit]");
    if (!suit) throw new Error("맞출 무늬가 없다");
    suit.textContent = "◆ 다이아몬드";
    if (el.querySelector("[data-changed-suit]")) return;
    const changed = document.createElement("span");
    changed.dataset.changedSuit = "";
    changed.textContent = "7로 바뀜";
    suit.after(changed);
  });
}

/** 가운데 칸에서 화면 양옆 4px 안쪽을 벗어난 것과, 더미·버린 더미·오른쪽 줄끼리 겹친 것. 없으면 빈 목록 */
function middleProblems(middle: Locator): Promise<string[]> {
  return middle.evaluate((el) => {
    const rect = (selector: string) => {
      const found = el.querySelector(selector);
      if (!found) throw new Error(`${selector}가 없다`);
      return found.getBoundingClientRect();
    };
    const problems: string[] = [];
    for (const e of el.querySelectorAll("*")) {
      const { left, right, width } = e.getBoundingClientRect();
      // 그리지 않는 요소는 폭이 0이다
      if (width > 0 && (left < 4 || right > window.innerWidth - 4))
        problems.push(`${e.textContent} ${left}~${right}`);
    }
    const pile = rect("[data-pile]");
    if (rect("[data-deck]").right > pile.left)
      problems.push("가져올 더미와 버린 더미");
    if (pile.right > rect("[data-suit]").left)
      problems.push("버린 더미와 맞출 무늬");
    return problems;
  });
}

/** 글이 낱말(띄어쓰기) 경계에서만 줄이 바뀌었는지 본다 */
async function breaksAtSpaces(locator: Locator, what: string) {
  const { lines, words, lineWords } = await linesBreakAtSpaces(locator);
  expect(
    lineWords,
    `${what} 줄 ${JSON.stringify(lines)}이 낱말 중간에서 끊겼다`,
  ).toEqual(words);
}

test("원카드 규칙·옵션: 설명 글이 낱말 중간에서 줄이 바뀌지 않고, 규칙은 더미를 잠깐 누르고 있어야 한다고 알린다", async ({
  page,
}, info) => {
  await page.goto("/onecard");
  await ready(page);
  await page.getByRole("button", { name: "원카드는?" }).click();
  const rules = page.locator("dd:not([data-rule-table])");
  await expect(rules).toHaveCount(11);
  await expect(
    page.getByText(/더미는 손을 떼기 전에 잠깐 누르고 있어야 쳐져요/),
  ).toBeVisible();
  for (const [i, dd] of (await rules.all()).entries())
    await breaksAtSpaces(dd, `규칙 ${i + 1}번`);
  // 「공격」 아래 받아치기 표: 맨 위 2·A·조커 세 줄 × 받아칠 카드 2·A·조커·그 밖 네 칸(값은 단위 시험이 엔진과 맞춘다)
  const table = page.getByRole("table", { name: "받아치기 표" });
  await expect(table).toBeVisible();
  await expect(table.locator("tbody tr")).toHaveCount(3);
  await expect(table.locator("td[data-verdict]")).toHaveCount(12);
  await expect(
    table.locator("tbody tr").first().locator("td").nth(1),
  ).toHaveText("같은 무늬만");
  await table.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("onecard-counter-table.png") });
  await noOverflow(page);
  await page.getByRole("button", { name: "처음으로" }).click();

  // 옵션의 컴퓨터 단계 설명(공통 옵션 틀)
  await page.getByRole("button", { name: "옵션" }).click();
  await page.getByRole("button", { name: "입문", exact: true }).click();
  await breaksAtSpaces(page.getByText(/헛외침도 해요/), "단계 설명");
  await page.getByRole("button", { name: "처음으로" }).click();

  // 친구와 하기 첫 화면(공통 방 화면)의 방 종류 설명. 방은 만들지 않는다
  await page.getByRole("button", { name: /다함께 원카드/ }).click();
  const kind = page.getByText(/방장 기기도 남의 패를 볼 수 없고/);
  await expect(kind).toBeVisible();
  await breaksAtSpaces(kind, "방 종류 설명");
});

const flights = async (page: Page) =>
  Number((await page.locator("[data-fx]").getAttribute("data-fx")) ?? 0);

/** 지금 판을 그린 프레임이 적힐 때까지(한 프레임씩) 감는다 */
const untilShown = (page: Page) =>
  fastForwardUntil(
    page,
    () =>
      pile(page).evaluate(
        (el) =>
          el.getAttribute("data-shown-turn") ===
          el.getAttribute("data-turn-no"),
      ),
    { step: 16 },
  );

test("원카드 연출: 섞고 나눠 준 뒤, 낸 카드는 더미로·먹은 카드는 손패로 날고 맨 위 카드는 판이 온 프레임에 그린다", async ({
  page,
}, info) => {
  const touch = info.project.name.startsWith("phone");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // 화면 시험은 기본으로 움직임 줄이기라 연출이 없다. 이 시험만 켠다
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/onecard");
  await ready(page);
  await page.getByRole("button", { name: "옵션" }).click();
  await page.getByRole("button", { name: "2명", exact: true }).click();
  await page.getByRole("button", { name: "5장", exact: true }).click();
  await page.getByRole("button", { name: "처음으로" }).click();
  await page.goto("/onecard?seed=10");
  await page.getByRole("button", { name: /나홀로 원카드/ }).click();

  // 섞고 나눠 주는 동안은 손패를 가리고 내 차례도 아니다
  await expect(page.locator("[data-dealing]")).toBeAttached();
  await expect(hand(page).locator("[data-card]")).toHaveCount(0);
  await page.clock.fastForward(2200);
  await page.screenshot({ path: info.outputPath("onecard-fx-deal.png") });
  // 다 나눠 주고 손패가 펼쳐질 때까지
  await fastForwardUntil(
    page,
    async () =>
      (await page.locator("[data-dealing], [data-spreading]").count()) === 0,
    { step: 100 },
  );
  await waitTurn(page);
  await expect(hand(page).locator("[data-card]")).toHaveCount(5);

  // 카드를 내면 맨 위 카드는 판이 온 프레임에 이미 그려져 있고(반응 시간의 기준),
  // 낸 카드의 겉그림은 그 뒤에도 손패 자리에서 더미로 날고 있다
  // 손패는 오른쪽 카드가 왼쪽 카드를 덮으므로 맨 오른쪽 낼 수 있는 카드를 낸다
  const card = (await hand(page)
    .locator("[data-playable]")
    .last()
    .getAttribute("data-card")) as string;
  expect(card).not.toBeNull();
  await speedUpAnimations(page, 0); // 스크린샷용으로 날기를 멈춰 둔다
  await playCard(page, card, touch);
  const suit = page.locator("[data-pick-suit]").first();
  if (await suit.isVisible()) await suit.click();
  await untilShown(page);
  await expect(
    pile(page).getByRole("img", { name: "맨 위 카드" }),
  ).toHaveAttribute("data-card", card);
  expect(await flights(page)).toBeGreaterThan(0);
  await page.clock.fastForward(50);
  await page.screenshot({ path: info.outputPath("onecard-fx-play.png") });
  await speedUpAnimations(page);
  await fastForwardUntil(page, async () => (await flights(page)) === 0, {
    step: 50,
  });

  // 먹은 카드는 덱에서 날아와 내려앉은 뒤에야 손패에 보인다
  await waitTurn(page);
  const before = await hand(page).locator("[data-card]").count();
  await speedUpAnimations(page, 0);
  await drawButton(page).click();
  await untilShown(page);
  await expect(hand(page).locator("[data-card]")).toHaveCount(before + 1);
  expect(await flights(page)).toBeGreaterThan(0);
  const hidden = () =>
    hand(page)
      .locator("[data-card]")
      .evaluateAll((els) => els.filter((e) => e.style.opacity === "0").length);
  expect(await hidden()).toBe(1);
  await page.clock.fastForward(50);
  await page.screenshot({ path: info.outputPath("onecard-fx-draw.png") });
  await speedUpAnimations(page);
  await fastForwardUntil(page, async () => (await flights(page)) === 0, {
    step: 50,
  });
  expect(await hidden()).toBe(0);
  expect(errors).toEqual([]);
});
