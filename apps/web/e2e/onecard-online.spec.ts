import { lookAway } from "./lobby-start";
import { expect, type Page, ready, speedUpAnimations, test } from "./test";
import { brokenWords } from "./word-wrap";

/*
 * 원카드 친구와 하기(docs/42 16절): 탭 둘(방장 + 참가자)을 BroadcastChannel로 잇는다(?net=local).
 * 일반방은 기본으로 돌리고(대기실 → 시작 → 참가자가 더미 치기 → 방장 화면에 외침 사건 → 카드 내기 몇 번),
 * 암호화방(멘탈 포커)은 섞기 계산이 무거워 FAIR_MULTI=1일 때만 시작과 카드 내기까지 본다.
 * 규칙·청구 판정·판 끝 검증은 단위·방 시험(onecard/room.test.ts, fair-room.test.ts)이 본다.
 */
test.use({ serviceWorkers: "block" });

const hand = (page: Page) => page.getByRole("region", { name: "내 손패" });
const pile = (page: Page) => page.locator("[data-pile]");

async function prepare(page: Page) {
  await speedUpAnimations(page);
  await page.addInitScript(() => {
    sessionStorage.setItem("mighty-splash-seen", "1");
    localStorage.removeItem("onecard-save");
    // 방장 기기의 컴퓨터가 바로 둔다(탭 여럿이라 page.clock으로 감을 수 없다)
    (window as { __onecardPace?: number }).__onecardPace = 0;
  });
}

/** 방장이 방을 만들고 참가자가 링크로 들어와 시작한다. `beforeStart`는 대기실에서 시작하기 바로 앞에 하는 일 */
async function openRoom(
  host: Page,
  guest: Page,
  fair: boolean,
  shots: string,
  beforeStart = async () => {},
) {
  await host.goto("/onecard?net=local");
  await ready(host);
  await host.getByRole("button", { name: /다함께 원카드/ }).click();
  await host.getByPlaceholder("친구에게 보일 이름").fill("방장");
  await host.getByRole("radio", { name: fair ? /암호화방/ : /일반방/ }).check();
  await host.getByRole("button", { name: "방 만들기", exact: true }).click();
  const link = await host.locator("input[readonly]").inputValue();
  expect(link).toContain("room=");
  await guest.goto(link);
  await guest.getByPlaceholder("친구에게 보일 이름").fill("철수");
  await guest.getByRole("button", { name: "들어가기" }).click();
  await expect(host.getByText("철수")).toBeVisible();
  await expect(guest.getByText("방장이 시작하기를 기다리는 중")).toBeVisible();
  // 대기실 띠: 암호화방인지 일반방인지(FairLine)
  await expect(
    host.getByText(fair ? /암호화방/ : /일반방/).first(),
  ).toBeVisible();
  await host.screenshot({ path: test.info().outputPath(`${shots}-lobby.png`) });
  await beforeStart();
  await host.getByRole("button", { name: "시작하기" }).click();
  for (const p of [host, guest])
    await expect(hand(p).locator("[data-card]").first()).toBeVisible({
      timeout: 60_000,
    });
}

// 마이티와 화면 틀이 다른 게임에서도 알림이 뜨는지 본다(마이티는 online.spec.ts)
test("원카드: 방장이 일반방으로 바꾸고 곧바로 시작하면, 다른 탭을 보던 참가자의 첫 화면에 알린다", {
  tag: "@only-desktop",
}, async ({ context }) => {
  const host = await context.newPage();
  const guest = await context.newPage();
  for (const p of [host, guest]) await prepare(p);
  await guest.setViewportSize({ width: 320, height: 640 });
  await openRoom(host, guest, true, "onecard-late", async () => {
    await lookAway(guest);
    await host.getByRole("button", { name: "일반방으로" }).click();
  });
  const late = guest.getByText(
    "방장이 시작 직전에 일반방으로 바꿨어요. 방장 기기에 모든 패가 있어요.",
  );
  await expect(late).toBeInViewport({ ratio: 1 });
  expect((await brokenWords(late)).broken).toEqual([]);
  await guest.screenshot({ path: test.info().outputPath("late-onecard.png") });
});

const myTurn = async (page: Page) =>
  (await hand(page).getAttribute("data-turn")) !== null;

/** 내 손패와 차례 표시(바뀌었으면 내 수가 들어갔다) */
const handState = async (page: Page) =>
  `${await myTurn(page)}:${(
    await hand(page)
      .locator("[data-card]")
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-card")))
  ).join(",")}`;

/**
 * `n`수 둔다: 누구든 차례가 올 때까지 기다렸다가(조건), 낼 수 있는 첫 카드를 내거나(7이면 무늬도) 먹고,
 * 그 수가 들어가 내 손패·차례가 바뀔 때까지 기다린다
 */
async function playMoves(pages: Page[], n: number) {
  for (let k = 0; k < n; k++) {
    let page: Page | undefined;
    await expect
      .poll(
        async () => {
          for (const p of pages)
            if (await myTurn(p)) {
              page = p;
              return true;
            }
          return false;
        },
        { timeout: 60_000 },
      )
      .toBe(true);
    const p = page as Page;
    const before = await handState(p);
    const card = hand(p).locator("[data-playable]").first();
    if ((await card.count()) > 0) {
      await card.click();
      const suit = p.locator("[data-pick-suit]").first();
      if (await suit.isVisible()) await suit.click();
    } else await p.getByRole("button", { name: /먹기$/ }).click();
    await expect.poll(() => handState(p), { timeout: 30_000 }).not.toBe(before);
  }
}

/** 가운데 더미 치기(원카드!). PC 스페이스도 누르고 있기와 같은 시간(150ms) 뒤 확정한다(실제 시계) */
async function slap(page: Page) {
  await pile(page).focus();
  await page.keyboard.press("Space");
}

test("원카드 일반방: 참가자가 더미를 치면 청구가 방장 화면에도 외침 사건으로 들어가고, 둘이 카드를 낸다", {
  tag: "@only-desktop",
}, async ({ context }) => {
  // 데스크톱에서만 돌린다
  const host = await context.newPage();
  const guest = await context.newPage();
  const errors: string[] = [];
  for (const p of [host, guest]) {
    p.on("pageerror", (e) => errors.push(e.message));
    await prepare(p);
  }
  await openRoom(host, guest, false, "onecard-online-normal");
  await expect(host.getByText("철수").first()).toBeVisible();
  await expect(guest.getByText("방장").first()).toBeVisible();

  // 판 시작 직후, 참가자가 아무것도 먹기 전에 더미를 친다. 몇 수 둔 뒤에 치면 컴퓨터가 쌓은 공격을 먹고
  // 파산(20장)한 판에서 청구가 받아들여지지 않아 섞기 운에 따라 실패했다(CI run 41707050814).
  // 7장에서 치면 헛외침(벌칙 1장)이고 파산할 수 없다.
  // 청구가 모두에게 가고, 방장이 모으는 시간 뒤 겨루기 순서로 엔진에 넣는다(헛외침이든 외침이든).
  // 말풍선은 1.5초만 떠서 부하 아래 놓칠 수 있으므로, 남는 상태(화면이 받은 자리별 외침 사건 수 `data-shouts-by`)로
  // 참가자 자리의 외침·잡기·헛외침이 방장·참가자 두 화면에서 늘었는지 기다린다(빈 자리 컴퓨터의 외침은 세지 않는다)
  const root = (p: Page) => p.locator('[data-game="onecard"]');
  const guestSeat = Number(await root(guest).getAttribute("data-my-seat"));
  expect(guestSeat).toBeGreaterThan(0);
  const shoutsOfGuest = async (p: Page) => {
    const by = (await root(p).getAttribute("data-shouts-by")) ?? "";
    return Number(by.split(",")[guestSeat] || 0);
  };
  const before = [await shoutsOfGuest(host), await shoutsOfGuest(guest)];
  await slap(guest);
  for (const [i, p] of [host, guest].entries())
    await expect
      .poll(() => shoutsOfGuest(p), { timeout: 30_000 })
      .toBeGreaterThan(before[i] as number);
  await host.screenshot({
    path: test.info().outputPath("onecard-online-normal-host.png"),
  });

  // 몇 수 둔다(누구 차례든 낸다, 컴퓨터 자리는 방장 기기가 둔다)
  await playMoves([host, guest], 2);
  await guest.screenshot({
    path: test.info().outputPath("onecard-online-normal-guest.png"),
  });
  expect(errors).toEqual([]);
});

test("원카드 암호화방: 섞고 나눈 뒤 둘이 카드를 낸다", {
  tag: "@only-desktop",
}, async ({ context }) => {
  test.skip(!process.env.FAIR_MULTI, "FAIR_MULTI=1 일 때만 돌린다");
  // 데스크톱에서만 돌린다
  test.setTimeout(180_000);
  const host = await context.newPage();
  const guest = await context.newPage();
  const errors: string[] = [];
  for (const p of [host, guest]) {
    p.on("pageerror", (e) => errors.push(e.message));
    await prepare(p);
  }
  await openRoom(host, guest, true, "onecard-online-fair");
  await playMoves([host, guest], 3);
  await guest.screenshot({
    path: test.info().outputPath("onecard-online-fair-guest.png"),
  });
  // 남의 손패는 뒷면뿐이다(참가자 화면에 자리 표가 보이지 않는다)
  expect(await guest.locator('[data-card^="?_"]').count()).toBe(0);
  expect(errors).toEqual([]);
});

test("원카드 암호화방: 끊긴 사람의 열쇠가 없어 먹은 카드를 못 연 채 끝내도, 끝 화면에 내 손패가 그대로 보인다", {
  tag: "@only-desktop",
}, async ({ context }) => {
  test.skip(!process.env.FAIR_MULTI, "FAIR_MULTI=1 일 때만 돌린다");
  test.setTimeout(180_000);
  const host = await context.newPage();
  const guest = await context.newPage();
  for (const p of [host, guest]) await prepare(p);
  await openRoom(host, guest, true, "onecard-online-quit");
  // 방장 차례까지 참가자만 둔다
  while (!(await myTurn(host))) {
    if (await myTurn(guest)) await playMoves([guest], 1);
    await expect
      .poll(async () => (await myTurn(host)) || (await myTurn(guest)))
      .toBe(true);
  }
  const cards = () =>
    hand(host)
      .locator("[data-card]")
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-card")));
  const before = await cards();
  expect(before.length).toBeGreaterThan(0);
  await guest.close();
  const quit = host.getByRole("button", { name: "그만하기", exact: true });
  await expect(quit).toBeVisible();
  await host.getByRole("button", { name: /먹기$/ }).click();
  await quit.click();
  await expect(host.getByRole("button", { name: "처음으로" })).toBeVisible();
  await host.screenshot({
    path: test.info().outputPath("onecard-online-quit-end.png"),
  });
  expect(await cards()).toEqual(before);
  // 장 수는 못 연 카드까지 센다(결과 표와 같다). 먹은 장 수는 쌓인 공격에 따라 다르다
  const total = await host
    .locator('[data-game="onecard"]')
    .getByText(/^나 \d+장$/)
    .innerText();
  expect(Number(total.replace(/\D/g, ""))).toBeGreaterThan(before.length);
});
