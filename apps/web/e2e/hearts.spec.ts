import { HEARTS_LESSONS } from "../src/hearts/tutorial";
import { prepareFast } from "./fast";
import {
  playCard,
  playTogether,
  pressUntilTaken,
  ROUND_SETTINGS,
} from "./online-round";
import {
  expect,
  fastForwardUntil,
  type Locator,
  leaveOnline,
  type Page,
  ready,
  speedUpAnimations,
  test,
} from "./test";
import { expectDragPlays, expectSecondTapPlays, firstCard } from "./touch-hand";
import { tableSpills } from "./word-wrap";

/** 하트: 숨은 입구, 혼자 한 판, 친구와 한 판 */
async function prepare(page: Page, storage: Record<string, unknown> = {}) {
  // 고수는 생각이 길어 시험에서는 중수와 한다.
  await prepareFast(page, {
    "hearts-settings": { state: { level: 1 }, version: 0 },
    ...storage,
  });
}

/** 내 손패에서 지금 낼 수 있는(밝은) 카드 */
function myCards(page: Page) {
  return page
    .locator("button[data-card]:not([disabled]):not([class*='brightness'])")
    .filter({ hasNotText: /^$/ });
}

const roundEnd = (page: Page) => page.getByRole("button", { name: "다음 판" });
const passButton = (page: Page) =>
  page.getByRole("button", { name: "넘기기", exact: true });
const myTurn = (page: Page) => page.getByText(/낼 카드를 고르세요/);
/** `stepOnce`가 할 일이나 판 끝 표시 */
const todo = (page: Page) =>
  roundEnd(page).or(passButton(page)).or(myTurn(page));

/** 지금 할 일을 하나 한다. 판이 끝났으면 true */
async function stepOnce(page: Page): Promise<boolean> {
  if (await roundEnd(page).isVisible()) return true;
  const pass = passButton(page);
  if (await pass.isVisible()) {
    for (let k = 0; k < 3 && (await pass.isDisabled()); k++)
      await myCards(page)
        .nth(k)
        .click({ position: { x: 8, y: 8 } });
    await pressUntilTaken(pass);
    return false;
  }
  if (await myTurn(page).isVisible()) await playCard(myCards(page).first());
  return false;
}

test("하트: 손가락으로 한 번 누르면 골라지고 다시 누르면 나가며, 위로 끌어 놓아도 나간다", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  await prepare(page);
  await page.goto("/hearts?seed=7");
  await page.getByRole("button", { name: /나홀로 하트/ }).click();
  await expect(passButton(page)).toBeVisible();
  await stepOnce(page);
  await expect(myTurn(page)).toBeVisible({ timeout: 20_000 });
  await expectSecondTapPlays(await firstCard(page, myCards(page)));
  await expect(myTurn(page)).toBeVisible({ timeout: 20_000 });
  await expectDragPlays(page, await firstCard(page, myCards(page)));
});

test("게임 목록에서 하트를 고르면 하트로 간다", async ({ page }) => {
  await prepare(page);
  await page.goto("/");
  await page.getByRole("link", { name: /하트/ }).first().click();
  await expect(page).toHaveURL(/\/hearts$/);
  await expect(page.getByRole("button", { name: /나홀로 하트/ })).toBeVisible();
  // 안드로이드 아래 막대에 비치는 색도 하트 색으로 바뀐다.
  const colors = () =>
    page.evaluate(() => ({
      theme: document
        .querySelector('meta[name="theme-color"]')
        ?.getAttribute("content"),
      html: getComputedStyle(document.documentElement).backgroundColor,
    }));
  await expect
    .poll(colors)
    .toEqual({ theme: "#3b0a0a", html: "rgb(59, 10, 10)" });
  await page.goto("/mighty");
  await expect(
    page.getByRole("button", { name: /나홀로 마이티/ }),
  ).toBeVisible();
  await expect
    .poll(colors)
    .toEqual({ theme: "#0a3622", html: "rgb(10, 54, 34)" });
});

test("하트 점수판: 가장 좁은 휴대폰에서 가장 긴 이름도 잘리지 않는다", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await prepare(page);
  await page.goto("/hearts");
  await page.getByRole("button", { name: /나홀로 하트/ }).click();
  await page.getByRole("button", { name: "점수판" }).click();
  const table = page.getByRole("dialog", { name: "점수판" }).locator("table");
  await expect(table).toBeVisible();
  // 방 이름은 12자까지다. 컴퓨터 이름은 짧아 칸 글만 바꿔 잰다
  await table.evaluate((el) => {
    const long = [
      "가나다라마바사아자차카타",
      "WWWWWWWWWWWW",
      "하늘 보는 별지기 하나",
      "서연이네고양이두마리째",
    ];
    const heads = el.querySelectorAll("thead th");
    long.forEach((name, i) => {
      (heads[i + 1] as Element).textContent = name;
    });
  });
  expect(await tableSpills(table)).toEqual([]);
});

test("하트: 카드를 넘기고 한 판을 끝까지 둔다", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await prepare(page, ROUND_SETTINGS);
  await page.goto("/hearts");
  await page.getByRole("button", { name: /나홀로 하트/ }).click();
  await expect(page.getByText(/넘길 카드 3장/)).toBeVisible({
    timeout: 20_000,
  });
  await page.screenshot({ path: info.outputPath("hearts-1-pass.png") });

  let shot = false;
  await playTogether([page], todo, async () => {
    if (!shot && (await page.getByText(/2\/13턴/).isVisible())) {
      await page.screenshot({ path: info.outputPath("hearts-2-trick.png") });
      shot = true;
    }
    return stepOnce(page);
  });
  await expect(page.getByRole("button", { name: "다음 판" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("hearts-3-result.png") });
  await page.getByRole("button", { name: "점수판" }).click();
  await expect(page.getByRole("dialog", { name: "점수판" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("hearts-4-score.png") });
  await page.getByRole("button", { name: "닫기" }).click();
  await page.getByRole("button", { name: "다음 판" }).click();
  // 둘째 판은 오른쪽으로 넘긴다.
  await expect(page.getByText(/오른쪽\(.+\)에게 넘길 카드/)).toBeVisible({
    timeout: 20_000,
  });
  // 끝낸 판은 내 기록에 쌓인다(하트에서 들어가면 하트 기록부터).
  await page.goto("/profile?game=hearts");
  await expect(page.getByRole("tab", { name: "♥ 하트" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByText("판 평균 점수")).toBeVisible();
  await expect(page.getByText(/1판 · 게임 0번/)).toBeVisible();
  await page.screenshot({
    path: info.outputPath("hearts-4-profile.png"),
    fullPage: true,
  });
  // 복기: 하트 게임을 열어 판 한눈에 보기와 다시 보기를 확인한다.
  await page.getByRole("link", { name: /지난 게임 복기/ }).click();
  await page.getByRole("button", { name: /하트 · 혼자/ }).click();
  await expect(page.getByText("넘긴 카드").first()).toBeVisible();
  await page.getByRole("button", { name: "▶ 이 판 다시 보기" }).first().click();
  const forward = page.getByRole("button", { name: "한 걸음 앞으로" });
  for (let k = 0; k < 8; k++) await forward.click();
  const boardButton = page.getByRole("button", { name: "상황판" });
  // 상황판 단추는 판을 여닫는 단추라 열렸는지를 aria-expanded로 알린다(켜고 끄는 스위치가 아님)
  await expect(boardButton).toHaveAttribute("aria-expanded", "false");
  await boardButton.click();
  await expect(boardButton).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.getByRole("complementary", { name: "상황판" }),
  ).toBeVisible();
  await expect(page.getByText("해설을 계산하는 중…")).toHaveCount(0, {
    timeout: 15_000,
  });
  // 세로 휴대폰은 상황판을 열 때 이미 펼친다.
  const reveal = page.getByRole("switch", { name: "모든 패 보기" });
  if ((await reveal.getAttribute("aria-checked")) === "false")
    await reveal.click();
  await expect(reveal).toHaveAttribute("aria-checked", "true");
  await page.screenshot({ path: info.outputPath("hearts-5-replay.png") });
  expect(errors).toEqual([]);
});

/** 카드가 움직임을 멈춘 뒤의 자리(차례가 오면 손패가 0.3초 동안 내려앉는다) */
async function settledBox(card: Locator) {
  let last = await card.boundingBox();
  for (let i = 0; i < 20; i++) {
    await card.page().waitForTimeout(100);
    const now = await card.boundingBox();
    if (now && last && now.x === last.x && now.y === last.y) return now;
    last = now;
  }
  return last;
}

/** 카드가 손패를 떠나 판 가운데로 갔는지(다 모아 가면 사라진다) */
async function expectPlayed(page: Page, card: string, fromY: number) {
  const button = page.locator(`button[data-card="${card}"]`);
  await expect
    .poll(async () => (await button.boundingBox())?.y ?? -1, {
      timeout: 5_000,
    })
    .toBeLessThan(fromY - 40);
}

test("하트: 키보드로 넘기고 내며, 터치로 끌어 낸다", async ({ page }) => {
  await prepare(page);
  await page.goto("/hearts");
  await page.getByRole("button", { name: /나홀로 하트/ }).click();
  await expect(page.getByText(/넘길 카드 3장/)).toBeVisible({
    timeout: 20_000,
  });
  for (let k = 0; k < 3; k++)
    await myCards(page)
      .nth(k)
      .click({ position: { x: 8, y: 8 } });
  // 카드 단추에서 손을 떼고 Enter를 누르면 패널의 넘기기 단추가 눌린다.
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: "넘기기", exact: true }),
  ).toBeHidden();

  // 키보드: → 로 첫 카드를 고르고 Enter로 낸다.
  const turn = page.getByText(/낼 카드를 고르세요/);
  await expect(turn).toBeVisible({ timeout: 20_000 });
  const first = myCards(page).first();
  const card = (await first.getAttribute("data-card")) as string;
  const y = (await settledBox(first))?.y ?? 0;
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expectPlayed(page, card, y);

  // 터치: 다음 내 차례에 카드를 짚고 위로 끌어 올려 놓는다.
  await expect(turn).toBeHidden();
  await expect(turn).toBeVisible({ timeout: 20_000 });
  const target = myCards(page).last();
  const dragged = (await target.getAttribute("data-card")) as string;
  const box = await settledBox(target);
  if (!box) throw new Error("카드 자리를 모른다");
  await target.evaluate(
    async (el, { x, y, h }) => {
      // 실제 손가락처럼 동작 사이에 화면이 한 번씩 그려진다(한꺼번에 보내면 끌기 시작이 반영되기 전에
      // 나머지가 닿아 "고르기"로 처리될 때가 있다)
      const frame = () => new Promise((r) => requestAnimationFrame(r));
      const fire = async (type: string, cy: number) => {
        el.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            pointerType: "touch",
            isPrimary: true,
            clientX: x,
            clientY: cy,
          }),
        );
        await frame();
      };
      // 손패 위쪽 끝보다 카드 반 장 넘게 올려야 낸다. 손패가 두 줄로 겹치면 아래 줄 카드는 제 자리에서
      // 1.5장 올려도 모자라므로, 손패보다 확실히 위(카드 두 장 높이 위쪽)까지 올린다
      const above = Math.max(4, y - h * 1.5 - h * 2);
      await fire("pointerdown", y);
      await fire("pointermove", y - 20);
      await fire("pointermove", above);
      await fire("pointerup", above);
    },
    { x: box.x + 6, y: box.y + 10, h: box.height },
  );
  await expectPlayed(page, dragged, box.y);
});

test(
  "하트: 방장이 방을 만들고 친구가 들어와 한 판을 둔다",
  { tag: "@only-desktop" },
  async ({ context }, info) => {
    // 데스크톱에서만 돌린다
    const host = await context.newPage();
    const guest = await context.newPage();
    const errors: string[] = [];
    for (const p of [host, guest]) {
      p.on("pageerror", (e) => errors.push(e.message));
      await prepare(p, ROUND_SETTINGS);
    }
    await host.goto("/hearts?net=local");
    await host.getByRole("button", { name: /다함께 하트/ }).click();
    await host.getByPlaceholder("친구들에게 보일 이름").fill("방장");
    await host.getByRole("button", { name: "방 만들기", exact: true }).click();
    const link = await host.locator("input[readonly]").inputValue();
    expect(link).toContain("/hearts");
    expect(link).toContain("room=");
    // 링크 복사가 기본 단추다.
    await host
      .context()
      .grantPermissions(["clipboard-read", "clipboard-write"]);
    await host.getByRole("button", { name: "복사", exact: true }).click();
    await expect(host.getByRole("button", { name: "복사됨" })).toBeVisible();
    expect(await host.evaluate(() => navigator.clipboard.readText())).toBe(
      link,
    );

    await guest.goto(link);
    await guest.getByPlaceholder("친구들에게 보일 이름").fill("철수");
    await guest.getByRole("button", { name: "들어가기" }).click();
    await expect(
      guest.getByText("방장이 시작하기를 기다리는 중"),
    ).toBeVisible();
    await expect(host.getByText("철수")).toBeVisible();
    await host.getByRole("button", { name: "시작하기" }).click();
    await expect(guest.getByRole("button", { name: "점수판" })).toBeVisible();

    // 방장이 먼저 넘기면, 넘긴 세 장은 손패에서 빠져 "넘김" 표를 달고 모여 있다.
    // 암호화 방은 함께 섞고 나누는 데 시간이 걸린다.
    await expect(
      host.getByRole("button", { name: "넘기기", exact: true }),
    ).toBeVisible({ timeout: 60_000 });
    await stepOnce(host);
    await expect(host.getByText("다른 사람이 카드를 고르는 중")).toBeVisible();
    await expect(host.getByText("넘김", { exact: true })).toHaveCount(3);
    await host.screenshot({ path: info.outputPath("hearts-passed.png") });

    await playTogether([host, guest], todo, stepOnce);
    await expect(host.getByRole("button", { name: "다음 판" })).toBeVisible();
    await expect(guest.getByRole("button", { name: "다음 판" })).toBeVisible();
    await guest.screenshot({
      path: info.outputPath("hearts-online-guest.png"),
    });

    // 방장이 나가면 기록이 공개되고 참가자가 공정성을 확인한다.
    await leaveOnline(host, "나가기");
    await expect(
      guest.getByText("공정성 확인: 섞기와 진행에 문제가 없어요"),
    ).toBeVisible({ timeout: 10_000 });
    expect(errors).toEqual([]);
  },
);

test(
  "하트: 친구가 돌아오지 않아 한 판 더가 멈추면, 가장 좁은 휴대폰에서도 까닭이 보이고 「한 판 더」가 점수를 덮지 않는다",
  { tag: "@only-desktop" },
  async ({ context }, info) => {
    const host = await context.newPage();
    const guest = await context.newPage();
    for (const p of [host, guest]) await prepare(p);
    await host.clock.install();
    await host.setViewportSize({ width: 320, height: 568 });
    // 친구가 끊기면 끝내기를 바로 고를 수 있다
    await host.goto("/hearts?net=local&voteDelay=1");
    await host.getByRole("button", { name: /다함께 하트/ }).click();
    await host.getByPlaceholder("친구들에게 보일 이름").fill("방장");
    await host.getByRole("button", { name: "방 만들기", exact: true }).click();
    await guest.goto(await host.locator("input[readonly]").inputValue());
    await guest.getByPlaceholder("친구들에게 보일 이름").fill("철수");
    await guest.getByRole("button", { name: "들어가기" }).click();
    await expect(host.getByText("철수")).toBeVisible();
    await host.getByRole("button", { name: "시작하기" }).click();
    await expect(
      host.getByRole("button", { name: "넘기기", exact: true }),
    ).toBeVisible({ timeout: 60_000 });
    await guest.close();
    await host.getByRole("button", { name: "바로 끝내기" }).click();

    const again = host.getByRole("button", { name: "한 판 더" });
    await again.click();
    const why = host.getByText(
      "철수가 돌아오지 않아 게임을 시작하지 못했어요.",
    );
    await fastForwardUntil(host, () => why.isVisible(), { step: 5_000 });
    // 친구 줄과 까닭이 나올 때 보이는 곳으로 굴러온다
    await expect(why).toBeInViewport({ ratio: 1 });
    await host.screenshot({ path: info.outputPath("hearts-alone.png") });
    // 점수표를 볼 때 단추 줄이 그 위에 떠 있지 않다
    const scores = host.locator(".panel table").last();
    await scores.scrollIntoViewIfNeeded();
    const boxOf = async (part: Locator) => {
      const { y = 0, height = 0 } = (await part.boundingBox()) ?? {};
      return { top: y, bottom: y + height };
    };
    expect((await boxOf(again)).top).toBeGreaterThanOrEqual(
      (await boxOf(scores)).bottom,
    );
    await again.scrollIntoViewIfNeeded();
    await expect(again).toBeInViewport({ ratio: 1 });

    await host.getByRole("button", { name: "철수 내보내기" }).click();
    await expect(why).toHaveCount(0);
    await again.click();
    await fastForwardUntil(host, async () => (await again.count()) === 0);
  },
);

test(
  "하트 배우기: 설명·퀴즈·미션으로 단원을 끝낸다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 배우기 진행은 크기와 상관없다(공통 배우기 화면의 배치는 tutorial.spec이 세 크기로 본다)
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await prepare(page);
    await page.goto("/hearts");
    await page.getByRole("button", { name: /하트 배우기/ }).click();
    await expect(page.getByText(`0/${HEARTS_LESSONS.length}`)).toBeVisible();
    await page.screenshot({ path: info.outputPath("hearts-learn-1-home.png") });

    const next = () =>
      page.getByRole("button", { name: "다음", exact: true }).click();
    /** 퀴즈마다 정답 보기를 누르고 다음으로(답은 tutorial-tricks.test.ts가 엔진으로 확인한다) */
    const answer = async (options: string[]) => {
      for (const option of options) {
        // 무늬 기호는 그림으로 그려져 읽는 이름에서 「·」 뒤에 빈칸이 붙는다
        const name = new RegExp(
          `^${option.replace(/[()]/g, "\\$&").replaceAll("·", "· ?")}$`,
        );
        await page.getByRole("button", { name }).click();
        await expect(page.getByText("정답이에요!")).toBeVisible();
        await next();
      }
    };

    // 1단원: 설명(누가 먹나까지 네 쪽), 누가 먹나·점수 퀴즈, 첫 턴, 낼 수 있는 카드, 버리기 설명, 하트 떠넘기기 미션
    await page.getByRole("button", { name: /하트는 어떤 게임/ }).click();
    for (let i = 0; i < 2; i++) await next();
    await answer(["나와 서연"]);
    for (let i = 0; i < 2; i++) await next();
    // 누가 먹나 첫 퀴즈: 선부터 낸 카드 네 장과 낸 사람이 그림으로 보인다
    const scene = page.locator("[data-scene]");
    await expect(scene.locator("[data-scene-play]")).toHaveCount(4);
    await expect(scene.getByText("민준 (선)")).toBeVisible();
    await page.getByRole("button", { name: "서연", exact: true }).click();
    await expect(page.getByText(/◆K를 낸 서연이 먹어요/)).toBeVisible();
    await page.screenshot({
      path: info.outputPath("hearts-learn-1b-quiz.png"),
    });
    await next();
    await answer(["지호", "서연", "나", "16점", "2점", "13점", "14점"]);
    await next();
    await answer(["클로버 2"]);
    await next();
    await answer(["◆4·◆10", "셋 모두", "◆3·◆8·♠4", "13장 모두"]);
    await next();
    await page.getByRole("button", { name: "미션 시작" }).click();
    await expect(page.getByText(/하트를 남에게 떠넘기세요/)).toBeVisible();
    await expect(page.getByText(/낼 카드를 고르세요/)).toBeVisible({
      timeout: 20_000,
    });
    await page.screenshot({
      path: info.outputPath("hearts-learn-2-mission.png"),
    });
    await page
      .getByRole("button", { name: "♥A", exact: true })
      .click({ position: { x: 8, y: 8 } });
    await expect(page.getByRole("dialog", { name: "미션 성공" })).toBeVisible({
      timeout: 20_000,
    });
    await page.screenshot({
      path: info.outputPath("hearts-learn-3-success.png"),
    });
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await expect(page.getByText("단원 완료!")).toBeVisible();
    await page.getByRole("button", { name: "단원 목록으로" }).click();
    await expect(page.getByText(`1/${HEARTS_LESSONS.length}`)).toBeVisible();

    // 2단원: 넘기기 미션
    await page.getByRole("button", { name: /카드 넘기기/ }).click();
    await next();
    // 두·네·일곱·다섯·여덟 번째 판의 방향
    await answer([
      "오른쪽",
      "넘기지 않아요",
      "맞은편",
      "왼쪽",
      "넘기지 않아요",
    ]);
    await next();
    await answer(["왼쪽 사람", "내 손에 들고 판을 시작해요"]);
    // 정석 설명 두 쪽
    for (let i = 0; i < 2; i++) await next();
    await page.getByRole("button", { name: "미션 시작" }).click();
    const pass = page.getByRole("button", { name: "넘기기", exact: true });
    await expect(pass).toBeVisible({ timeout: 20_000 });
    // 고르는 도중 새 화면이 늦게 와 고른 카드가 비워질 수 있다(느린 CI). 카드마다 골라졌는지 보고, 안 골라졌으면 다시 누른다.
    await expect(async () => {
      for (const card of ["♠Q", "♠K", "♠A"]) {
        const button = page.getByRole("button", { name: card, exact: true });
        if ((await button.getAttribute("aria-pressed")) !== "true")
          await button.click({ position: { x: 8, y: 8 } });
      }
      await expect(pass).toBeEnabled({ timeout: 2_000 });
    }).toPass({ intervals: [50], timeout: 20_000 });
    await pass.click();
    await expect(page.getByRole("dialog", { name: "미션 성공" })).toBeVisible({
      timeout: 20_000,
    });
    await next();
    await page.getByRole("button", { name: "단원 목록으로" }).click();

    // 3단원: 선일 때 낼 수 있는 카드 다섯, 하트 턴 점수, 아래로 피하기 설명과 퀴즈 다섯(미션 앞까지)
    await page.getByRole("button", { name: /스페이드 Q와 하트 깨기/ }).click();
    await next();
    await answer(["◆4·◆6", "4장 모두", "5장 모두", "♠Q", "◆6·◆J", "4점"]);
    for (let i = 0; i < 3; i++) await next();
    // 마지막 자리 퀴즈: 내 손패도 그림에 보인다
    await expect(page.getByText("내 손패 4장")).toBeVisible();
    await answer(["◆2·◆6", "♥9", "없어요", "0점", "◆4·◆7"]);
    await expect(page.getByRole("button", { name: "미션 시작" })).toBeVisible();
    expect(errors).toEqual([]);
  },
);

test("하트 배우기 넘기기 설명: 정석 네 가지(♠Q를 쥐었거나 낮은 ♠가 적으면 ♠A·K)가 화면 크기마다 보인다", async ({
  page,
}, info) => {
  await prepare(page);
  await page.goto("/hearts");
  await page.getByRole("button", { name: /하트 배우기/ }).click();
  await page.getByRole("button", { name: /카드 넘기기/ }).click();
  const next = page.getByRole("button", { name: "다음", exact: true });
  // 앞의 설명 둘과 퀴즈 일곱을 지나 「무엇을 넘길까」 쪽으로 간다
  for (const option of [
    null,
    "오른쪽",
    "넘기지 않아요",
    "맞은편",
    "왼쪽",
    "넘기지 않아요",
    null,
    "왼쪽 사람",
    "내 손에 들고 판을 시작해요",
  ]) {
    if (option)
      await page.getByRole("button", { name: option, exact: true }).click();
    await next.click();
  }
  await expect(page.getByText("무엇을 넘길까")).toBeVisible();
  await expect(
    page.getByText(/스페이드 Q를 쥐었거나 낮은 스페이드가 적으면 넘겨요/),
  ).toBeVisible();
  await page.screenshot({
    path: `test-results/hearts-pass-explain-${info.project.name}.png`,
    fullPage: true,
  });
});

test("무늬 표기: 기본은 그림, 옵션에서 이름·첫 글자로 바꾼다", async ({
  page,
}) => {
  await prepare(page);
  await page.goto("/hearts");
  await ready(page);
  await page.getByRole("button", { name: "옵션" }).click();
  const sample = page.locator("[data-suit-sample]");
  // 그림이어도 읽을 때는 기호로 읽힌다.
  await expect(sample.locator("svg")).toHaveCount(4);
  await expect(sample).toHaveText("♠13 · ♣A · ♥Q · ◆K");
  await page.getByRole("button", { name: "이름", exact: true }).click();
  await expect(sample).toHaveText(
    "스페이드 13 · 클로버 A · 하트 Q · 다이아몬드 K",
  );
  await page.getByRole("button", { name: "첫 글자", exact: true }).click();
  await expect(sample).toHaveText("스13 · 클A · 하Q · 다K");
  await page.getByRole("button", { name: "기호", exact: true }).click();
  await expect(sample).toHaveText("♠13 · ♧A · ♥Q · ♢K");
});

test("화면을 돌리면 카드를 날리지 않고 가렸다가 다시 보인다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  // 데스크톱에서만 돌린다
  await prepare(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/hearts");
  await page.getByRole("button", { name: /나홀로 하트/ }).click();
  await expect(page.getByText(/넘길 카드 3장/)).toBeVisible({
    timeout: 20_000,
  });
  // 가리는 순간이 짧아 class가 붙는지를 지켜본다.
  await page.evaluate(() => {
    const w = window as unknown as { relayoutSeen: boolean };
    w.relayoutSeen = false;
    new MutationObserver(() => {
      if (document.querySelector(".relayout")) w.relayoutSeen = true;
    }).observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
    });
  });
  await page.setViewportSize({ width: 844, height: 390 });
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { relayoutSeen: boolean }).relayoutSeen,
      ),
    )
    .toBe(true);
  await expect(page.locator(".relayout")).toHaveCount(0);
  // 넘기기 패널이 새 화면에서도 보인다.
  await expect(page.getByText(/넘길 카드 3장/)).toBeVisible();
});

test(
  "하트 연출: 섞고 나눠 준 뒤 넘기고, 낸 카드가 손패에서 판 가운데로 날아가 내려앉는다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 데스크톱에서만 돌린다
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await prepare(page);
    // 다른 시험은 움직임 줄이기로 연출을 건너뛴다. 이 시험만 켠다
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.clock.install();
    await speedUpAnimations(page);
    await page.goto("/hearts");
    await page.getByRole("button", { name: /나홀로 하트/ }).click();

    // 섞기·나눠 주기가 돌고, 끝나면 사라진다
    await expect(page.locator("[data-dealing]")).toHaveCount(1);
    await fastForwardUntil(
      page,
      async () => (await page.locator("[data-dealing]").count()) === 0,
      { step: 100 },
    );
    await fastForwardUntil(page, () =>
      page.getByText(/넘길 카드 3장/).isVisible(),
    );
    const pass = page.getByRole("button", { name: "넘기기", exact: true });
    for (let k = 0; k < 3; k++)
      await myCards(page)
        .nth(k)
        .click({ position: { x: 8, y: 8 } });
    await pass.click();

    // 내 차례가 올 때까지 컴퓨터 대기를 감는다
    await fastForwardUntil(
      page,
      () => page.getByText(/낼 카드를 고르세요/).isVisible(),
      { step: 100 },
    );
    const card = myCards(page).first();
    const id = (await card.getAttribute("data-card")) as string;
    const fromY = (await card.boundingBox())?.y ?? 0;
    // 낸 카드가 손패 자리에서 움직이기 시작하는지는 그 카드의 움직임 시작 신호(transitionrun·animationstart)로 본다.
    // 「날아가는 중」을 시각으로 잡으려 하면, 날아가는 CSS 연출은 실제 시간으로 돌고 컴퓨터 차례·걷어 가기는 page.clock으로
    // 돌아 바쁜 CI에서 그 순간을 놓친다(2026-11-05: 늦춰도 걷어 간 뒤라 영영 오지 않았다). 신호는 지나가도 남는다
    await card.evaluate((el) => {
      const w = window as { __heartsFlew?: boolean };
      w.__heartsFlew = false;
      const flew = () => {
        w.__heartsFlew = true;
      };
      el.addEventListener("transitionrun", flew);
      el.addEventListener("animationstart", flew);
    });
    await card.click({ position: { x: 8, y: 8 } });
    /**
     * 낸 카드의 상태: 판 쪽으로 날아가는 중(마우스를 올려 살짝 뜨는 것보다 훨씬 위, 움직임이 도는 중), 판 위에
     * 내려앉음, 또는 걷어 감(한 바퀴가 다 돌아 내려앉은 뒤에만 사라진다)
     */
    const state = () =>
      page.evaluate(
        ([card, y]) => {
          const el = document.querySelector(`button[data-card="${card}"]`);
          if (!el) return "collected";
          if (el.getBoundingClientRect().y >= (y as number) - 40) return "hand";
          return el.getAnimations().length > 0 ? "flying" : "landed";
        },
        [id, fromY] as const,
      );
    // 손패 자리를 떠나며 움직임이 시작됐다(그 뒤 내려앉거나 걷어 가도 신호는 남는다)
    await fastForwardUntil(
      page,
      async () =>
        (await state()) !== "hand" &&
        (await page.evaluate(
          () => (window as { __heartsFlew?: boolean }).__heartsFlew === true,
        )),
      { step: 16 },
    );
    await page.screenshot({ path: info.outputPath("hearts-fx-play.png") });
    // 판 가운데에 내려앉는다(이어 컴퓨터가 내서 걷어 갔어도 내려앉은 뒤다)
    await fastForwardUntil(
      page,
      async () => ["landed", "collected"].includes(await state()),
      { step: 16 },
    );
    expect(errors).toEqual([]);
  },
);
