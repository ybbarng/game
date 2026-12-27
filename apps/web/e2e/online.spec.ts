import { prepareFast } from "./fast";
import { hiddenBehindStart, lookAway, startSticks } from "./lobby-start";
import {
  playCard,
  playTogether,
  pressUntilTaken,
  ROUND_SETTINGS,
} from "./online-round";
import { expect, leaveOnline, type Page, test } from "./test";
import { brokenWords, renderedLinesAll } from "./word-wrap";

/**
 * 친구와 하기: 같은 브라우저의 두 탭(방장, 참가자)을 BroadcastChannel로 이어(?net=local)
 * 방 만들기 → 링크로 들어가기 → 대기실 → 시작 → 한 판 끝까지를 확인한다.
 */
const prepare = (page: Page) => prepareFast(page);

const roundEnd = (page: Page) =>
  page.getByRole("heading", { name: /승리|패배/ });
/** 조커로 부를 무늬 */
const jokerSuit = (page: Page) =>
  page.locator("button[title='스페이드']").and(page.locator(".h-12"));
/** 은어(기본으로 켜짐)면 "그냥 내기"가 "쪼콜 아님"으로 보인다 */
const noCall = (page: Page) =>
  page.getByRole("button", { name: /^(그냥 내기|쪼콜 아님)$/ });
/** 지금 낼 수 있는 카드 */
const playable = (page: Page) =>
  page
    .locator("button[aria-label]:not([disabled]):not([class*='brightness'])")
    .filter({ hasText: /[0-9AJQK]|JOKER/ });

const passButton = (page: Page) =>
  page.getByRole("button", { name: "포기", exact: true });

/** `stepOnce`가 할 일이나 판 끝 표시 */
const todo = (page: Page) =>
  roundEnd(page)
    .or(passButton(page))
    .or(page.getByText(/낼 카드를 고르세요|당선을 축하해요|프렌드를 정하세요/));

/** 지금 필요한 단추나 낼 수 있는 카드를 하나 누른다. 판이 끝났으면 true. `bid`면 포기하지 않고 출마한다 */
async function stepOnce(page: Page, bid = false): Promise<boolean> {
  if (await roundEnd(page).isVisible()) return true;
  if (await passButton(page).isVisible()) {
    const stand = page.getByRole("button", { name: /^출마/ });
    // 앞사람이 가장 높은 공약을 부르면 출마할 수 없다
    await pressUntilTaken(
      bid && (await stand.isEnabled()) ? stand : passButton(page),
    );
    return false;
  }
  if (await page.getByText("당선을 축하해요").isVisible()) {
    for (
      let k = 0;
      k < 6 && !(await page.getByText(/\(3\/3\)/).isVisible());
      k++
    ) {
      await page
        .locator("button[aria-label]:not([disabled]):not([class*='0_0_0_3px'])")
        .filter({ hasText: /[0-9AJQK]/ })
        .first()
        .click({ position: { x: 8, y: 8 } });
    }
    await pressUntilTaken(page.getByRole("button", { name: /로 확정$/ }));
    return false;
  }
  if (await page.getByText("프렌드를 정하세요").isVisible()) {
    await pressUntilTaken(
      page.getByRole("button", { name: "확정", exact: true }),
    );
    return false;
  }
  const card = playable(page).first();
  if (await card.isVisible())
    await playCard(card, noCall(page).or(jokerSuit(page)));
  return false;
}

test("방장이 방을 만들고 친구가 링크로 들어와 한 판을 끝까지 둔다", {
  tag: "@only-desktop",
}, async ({ context }) => {
  // 데스크톱에서만 돌린다
  const host = await context.newPage();
  const guest = await context.newPage();
  const errors: string[] = [];
  for (const p of [host, guest]) {
    p.on("pageerror", (e) => errors.push(e.message));
    await prepareFast(p, ROUND_SETTINGS);
  }

  await host.goto("/mighty?net=local");
  await host.getByRole("button", { name: /다함께 마이티/ }).click();
  await host.getByPlaceholder("친구들에게 보일 이름").fill("방장");
  // 방 종류: 기본은 암호화방이다.
  await expect(host.getByRole("radio", { name: /암호화방/ })).toBeChecked();
  await host.screenshot({ path: test.info().outputPath("room-kind.png") });
  await host.getByRole("button", { name: "방 만들기", exact: true }).click();
  await expect(host.getByText(/암호화방 — 멘탈 포커로/)).toBeVisible();
  const link = await host.locator("input[readonly]").inputValue();
  expect(link).toContain("room=");
  expect(link).toContain("net=local");

  await guest.goto(link);
  await guest.getByPlaceholder("친구들에게 보일 이름").fill("철수");
  await guest.getByRole("button", { name: "들어가기" }).click();
  await expect(guest.getByText("방장이 시작하기를 기다리는 중")).toBeVisible();
  await expect(host.getByText("철수")).toBeVisible();
  await host.screenshot({
    path: test.info().outputPath("online-1-host-lobby.png"),
  });

  await host.getByRole("button", { name: "시작하기" }).click();
  await expect(host.getByRole("button", { name: "점수판" })).toBeVisible();
  await expect(guest.getByRole("button", { name: "점수판" })).toBeVisible();
  // 서로의 이름이 자리 판에 보인다.
  await expect(host.getByText("철수").first()).toBeVisible();
  await expect(guest.getByText("방장").first()).toBeVisible();

  let shot = false;
  // 모두 포기하면 새 패로 다시 섞는다. 둘이 늘 포기하면 그 일이 몇 번 되풀이될지 몰라, 방장은 첫 공약 차례에 출마한다
  let hostBid = false;
  await playTogether([host, guest], todo, async (page) => {
    if (
      page === guest &&
      !shot &&
      (await guest.getByText(/턴 · 남은 점수/).isVisible())
    ) {
      await guest.screenshot({
        path: test.info().outputPath("online-2-guest-trick.png"),
      });
      shot = true;
    }
    const bid =
      page === host && !hostBid && (await passButton(host).isVisible());
    if (bid) hostBid = true;
    return stepOnce(page, bid);
  });
  await expect(roundEnd(host)).toBeVisible();
  await expect(roundEnd(guest)).toBeVisible();
  await guest.screenshot({
    path: test.info().outputPath("online-3-guest-result.png"),
  });

  // 방장이 나가면 기록이 공개되고 참가자가 공정성을 확인한다.
  await leaveOnline(host, "나가기");
  await expect(
    guest.getByText("공정성 확인: 섞기와 진행에 문제가 없어요"),
  ).toBeVisible({ timeout: 10_000 });
  await expect(guest.getByText("방장이 방을 나가 게임이 끝났어요")).toBeVisible(
    { timeout: 10_000 },
  );
  expect(errors).toEqual([]);
});

test("대기실: 참가자도 표준과 다른 규칙을 보고, 방장이 바꾸면 따라 바뀌며, 게임 중에는 설정에서 다시 본다", {
  tag: "@only-desktop",
}, async ({ context }) => {
  const host = await context.newPage();
  const guest = await context.newPage();
  for (const p of [host, guest]) {
    await prepare(p);
    // 목록이 가장 길게 접히는 가장 좁은 휴대폰
    await p.setViewportSize({ width: 320, height: 568 });
  }
  const list = (p: Page) => p.locator("[data-rule-list]");
  const rule = (p: Page, label: string) =>
    list(p)
      .locator("div")
      .filter({ has: p.locator("dt", { hasText: label }) })
      .locator("dd");

  await host.goto("/mighty?net=local");
  await host.getByRole("button", { name: /다함께 마이티/ }).click();
  await host.getByPlaceholder("친구들에게 보일 이름").fill("방장");
  await host.getByRole("button", { name: "방 만들기", exact: true }).click();
  const link = await host.locator("input[readonly]").inputValue();
  await guest.goto(link);
  await guest.getByPlaceholder("친구들에게 보일 이름").fill("철수");
  await guest.getByRole("button", { name: "들어가기" }).click();

  // 표준이면 이름만 보인다
  await expect(list(guest)).toHaveText("표준 5마 · 5명");

  await host.getByRole("button", { name: "신촌 5마", exact: true }).click();
  // 바뀐 것을 밝혀 두는 3초 안에 찍는다
  await expect(list(guest)).toContainText("신촌 5마 · 5명");
  await guest.screenshot({
    path: test.info().outputPath("rules-changed.png"),
    fullPage: true,
  });
  for (const p of [host, guest]) {
    await expect(list(p)).toContainText("신촌 5마 · 5명");
    await expect(list(p).getByRole("heading")).toHaveText(
      "표준 5마와 다른 규칙",
    );
    await expect(rule(p, "최소 공약")).toHaveText("14");
    await expect(rule(p, "마이티로 대신 내기")).toHaveText("켬");
    const words = await brokenWords(list(p).locator("dt, dd"));
    expect(words.broken).toEqual([]);
    // 목록이 길어도 옆으로 넘치지 않는다
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
  }
  // 바뀐 것은 참가자의 화면 낭독기에만 알린다
  const told = (p: Page, text: string) =>
    p.getByRole("status").filter({ hasText: text });
  await expect(told(guest, "방장이 규칙을 신촌 5마로 바꿨어요.")).toHaveCount(
    1,
  );
  // 옵션 하나만 고치면 무엇이 바뀌었는지 짚어 준다
  await host.getByRole("button", { name: "자세히 고치기" }).click();
  await host.getByRole("switch", { name: /^첫 턴에 조커 내기/ }).click();
  await host.getByRole("button", { name: "이 규칙으로" }).click();
  await expect(told(guest, "첫 턴에 조커 내기: 켬.")).toHaveCount(1);
  await guest.screenshot({
    path: test.info().outputPath("rule-changed.png"),
    fullPage: true,
  });
  await host.getByRole("button", { name: "신촌 5마", exact: true }).click();
  await host.getByRole("button", { name: "일반방으로" }).click();
  await expect(told(guest, "방장이 일반방으로 바꿨어요.")).toHaveCount(1);
  await expect(told(host, "방장이")).toHaveCount(0);
  await guest.screenshot({
    path: test.info().outputPath("kind-changed.png"),
    fullPage: true,
  });
  // 긴 목록 위에서도 「시작하기」가 창 아래에 붙어 보이고, Tab으로 옮긴 것이 그 뒤에 숨지 않는다
  const start = host.getByRole("button", { name: "시작하기" });
  await host.evaluate(() => scrollTo(0, 0));
  expect(await startSticks(start)).toBe(true);
  await expect(start).toBeInViewport({ ratio: 1 });
  const tabbed = await hiddenBehindStart(host, start);
  expect(tabbed.visited).toContain("철수 내보내기");
  expect(tabbed.visited).toContain("시작하기");
  expect(tabbed.hidden).toEqual([]);
  // 낮은 창(휴대폰 가로)에서는 QR·채팅을 가리지 않게 붙지 않는다
  await host.setViewportSize({ width: 568, height: 320 });
  expect(await startSticks(start)).toBe(false);
  expect((await hiddenBehindStart(host, start)).hidden).toEqual([]);
  await host.setViewportSize({ width: 320, height: 568 });
  await host.screenshot({
    path: test.info().outputPath("rules-host.png"),
    fullPage: true,
  });
  await guest.screenshot({
    path: test.info().outputPath("rules-guest.png"),
    fullPage: true,
  });

  await host.getByRole("button", { name: "시작하기" }).click();
  await guest.getByRole("button", { name: "설정", exact: true }).click();
  await expect(list(guest)).toContainText("신촌 5마 · 5명");
  await expect(rule(guest, "최소 공약")).toHaveText("14");
  await list(guest).scrollIntoViewIfNeeded();
  await guest.screenshot({ path: test.info().outputPath("rules-playing.png") });
});

test("방장이 규칙과 방 종류를 바꾸고 곧바로 시작하면, 다른 탭을 보던 참가자의 첫 화면에 알린다", {
  tag: "@only-desktop",
}, async ({ context }) => {
  const host = await context.newPage();
  const guest = await context.newPage();
  for (const p of [host, guest]) await prepare(p);
  await host.goto("/mighty?net=local");
  await host.getByRole("button", { name: /다함께 마이티/ }).click();
  await host.getByPlaceholder("친구들에게 보일 이름").fill("방장");
  await host.getByRole("button", { name: "방 만들기", exact: true }).click();
  await guest.setViewportSize({ width: 320, height: 640 });
  await guest.goto(await host.locator("input[readonly]").inputValue());
  await guest.getByPlaceholder("친구들에게 보일 이름").fill("철수");
  await guest.getByRole("button", { name: "들어가기" }).click();
  await expect(host.getByText("철수")).toBeVisible();

  // 다른 탭을 보는 동안은 읽는 시간도 보이는 시간도 세지 않아, 시험 기기가 느려도 결과가 같다
  await lookAway(guest);
  await host.getByRole("button", { name: "신촌 5마" }).click();
  await host.getByRole("button", { name: "일반방으로" }).click();
  await host.getByRole("button", { name: "시작하기" }).click();
  const late = guest.locator("[data-late-notice]");
  await expect(late).toHaveText(
    /^방장이 시작 직전에 규칙을 신촌 5마로 바꿨어요\. 달라진 규칙은 \d+개예요\. 지금 규칙은 「설정」에서 볼 수 있어요\. 방 종류도 일반방으로 바꿨어요\. 방장 기기에 모든 패가 있어요\.$/,
  );
  await expect(late).toBeInViewport({ ratio: 1 });
  const words = await brokenWords(late);
  expect(words).toEqual({ checked: 1, broken: [] });
  await guest.screenshot({ path: test.info().outputPath("late-change.png") });
});

test("게임 중에 참가자가 새로고침해도 같은 자리로 돌아온다", {
  tag: "@only-desktop",
}, async ({ context }) => {
  // 데스크톱에서만 돌린다
  const host = await context.newPage();
  const guest = await context.newPage();
  for (const p of [host, guest]) await prepare(p);

  await host.goto("/mighty?net=local");
  await host.getByRole("button", { name: /다함께 마이티/ }).click();
  await host.getByPlaceholder("친구들에게 보일 이름").fill("방장");
  await host.getByRole("button", { name: "방 만들기", exact: true }).click();
  const link = await host.locator("input[readonly]").inputValue();

  await guest.goto(link);
  await guest.getByPlaceholder("친구들에게 보일 이름").fill("철수");
  await guest.getByRole("button", { name: "들어가기" }).click();
  await expect(host.getByText("철수")).toBeVisible();
  await host.getByRole("button", { name: "시작하기" }).click();
  await expect(guest.getByRole("button", { name: "점수판" })).toBeVisible();

  // 새로고침하면 방장 화면에 연결이 끊겼다고 보인다. 멘탈 포커 판이라 컴퓨터가 대신하지 않고 기다린다.
  await guest.reload();
  await expect(host.getByText("연결 끊김 · 기다리는 중")).toBeVisible();
  await host.screenshot({
    path: test.info().outputPath("online-4-host-offline.png"),
  });

  // 같은 탭이라 토큰이 남아 있어, 다시 들어가면 같은 자리로 게임을 이어 간다.
  // 참가자는 새로고침하면 늘 이름 화면으로 돌아온다(바로 다시 여는 것은 방장뿐). 방 화면은 따로 불러와
  // 단추가 늦게 뜰 수 있으니 그 순간 보이는지(`isVisible`)로 고르지 않고 뜰 때까지 기다려 누른다.
  await guest.getByRole("button", { name: "들어가기" }).click();
  await expect(guest.getByRole("button", { name: "점수판" })).toBeVisible();
  await expect(host.getByText("연결 끊김 · 기다리는 중")).toBeHidden();

  // 시작할 때 들은 값이 탭에 남아 있어, 방장이 나가 기록을 공개하면 끝까지 확인한다.
  await leaveOnline(host, "나가기");
  await expect(
    guest.getByText("공정성 확인: 섞기와 진행에 문제가 없어요."),
  ).toBeVisible({ timeout: 20_000 });
});

test("일반방 방장이 내 차례에 나가면 게임이 도중에 끝났다고 보이고, 낼 수 있는 단추가 남지 않는다", {
  tag: "@only-desktop",
}, async ({ context }) => {
  const host = await context.newPage();
  const guest = await context.newPage();
  for (const p of [host, guest]) await prepare(p);
  await guest.setViewportSize({ width: 320, height: 640 });

  await host.goto("/mighty?net=local");
  await host.getByRole("button", { name: /다함께 마이티/ }).click();
  await host.getByPlaceholder("친구들에게 보일 이름").fill("방장");
  await host.getByRole("radio", { name: /일반방/ }).check();
  await host.getByRole("button", { name: "방 만들기", exact: true }).click();
  const link = await host.locator("input[readonly]").inputValue();
  await guest.goto(link);
  await guest.getByPlaceholder("친구들에게 보일 이름").fill("철수");
  await guest.getByRole("button", { name: "들어가기" }).click();
  await expect(host.getByText("철수")).toBeVisible();
  await host.getByRole("button", { name: "시작하기" }).click();

  // 공약을 부를 차례가 올 때까지 방장만 둔다
  const pass = guest.getByRole("button", { name: "포기", exact: true });
  await expect(async () => {
    if (!(await pass.isVisible())) await stepOnce(host);
    await expect(pass).toBeVisible({ timeout: 100 });
  }).toPass();
  await leaveOnline(host, "나가기");

  const verdict = guest.locator("[data-unchecked-banner]");
  await expect(verdict).toHaveText(
    "게임이 도중에 끝났어요. 여기까지의 기록에는 문제가 없어요.",
  );
  await expect(guest.getByText("게임을 중간에 끝냈어요")).toBeVisible();
  await expect(pass).toHaveCount(0);
  // 방장이 나갔다는 알림은 확인 결과 아래에 놓여 덮지 않고, 단추가 눌린다
  const left = guest.locator("[data-host-left]");
  await expect(left).toBeInViewport({ ratio: 1 });
  await expect
    .poll(async () => {
      const [above, below] = [
        await verdict.boundingBox(),
        await left.boundingBox(),
      ];
      return above && below && below.y >= above.y + above.height;
    })
    .toBe(true);
  await left.getByRole("button", { name: "처음으로" }).click({ trial: true });
  await guest.screenshot({
    path: test.info().outputPath("ended-midway-320.png"),
  });
});

test("시작을 알리고 새로고침한 방장은 규칙과 방 종류를 바꾸지 못하고, 다시 시작해 이어 간다", {
  tag: "@only-desktop",
}, async ({ context }) => {
  const host = await context.newPage();
  const guest = await context.newPage();
  for (const p of [host, guest]) await prepare(p);
  await host.setViewportSize({ width: 320, height: 640 });
  // 시작을 알린 뒤 첫 화면을 만들기 전에 새로고침한 탭: 남긴 방에 시작을 알렸다는 표시만 있고 대국이 없다.
  await host.addInitScript(() => {
    for (const key of Object.keys(sessionStorage)) {
      const saved = sessionStorage.getItem(key) ?? "";
      if (/^mighty-host-(?!.*-fp-)/.test(key) && !saved.includes('"told"'))
        sessionStorage.setItem(key, saved.replace("{", '{"told":true,'));
    }
  });

  await host.goto("/mighty?net=local");
  await host.getByRole("button", { name: /다함께 마이티/ }).click();
  await host.getByPlaceholder("친구들에게 보일 이름").fill("방장");
  await host.getByRole("button", { name: "방 만들기", exact: true }).click();
  const link = await host.locator("input[readonly]").inputValue();
  await guest.goto(link);
  await guest.getByPlaceholder("친구들에게 보일 이름").fill("철수");
  await guest.getByRole("button", { name: "들어가기" }).click();
  await expect(host.getByText("철수")).toBeVisible();
  await expect(host.getByRole("button", { name: "일반방으로" })).toBeEnabled();

  await host.reload();
  const notice = host.getByText("이미 시작을 알린 게임이라");
  await expect(notice).toBeVisible();
  await expect(host.getByRole("button", { name: "일반방으로" })).toBeDisabled();
  await expect(
    host.getByRole("button", { name: "자세히 고치기" }),
  ).toBeDisabled();
  await notice.scrollIntoViewIfNeeded();
  await host.screenshot({
    path: test.info().outputPath("lobby-told-320.png"),
  });

  await expect(host.getByText("들어옴")).toHaveCount(2);
  await host.getByRole("button", { name: "시작하기" }).click();
  await expect(guest.getByRole("button", { name: "점수판" })).toBeVisible();
});

test("꽉 찬 방에 초대 링크로 온 사람은 자리가 없다는 말을 본다", {
  tag: "@only-desktop",
}, async ({ context }) => {
  const [host, guest, late] = await Promise.all([
    context.newPage(),
    context.newPage(),
    context.newPage(),
  ]);
  for (const p of [host, guest, late]) await prepare(p);
  await late.setViewportSize({ width: 320, height: 640 });

  await host.goto("/omok?net=local");
  await host.getByRole("button", { name: /다함께 오목/ }).click();
  await host.getByPlaceholder("친구에게 보일 이름").fill("방장");
  await host.getByRole("button", { name: "방 만들기", exact: true }).click();
  const link = await host.locator("input[readonly]").inputValue();
  const enter = async (page: Page, name: string) => {
    await page.goto(link);
    await page.getByPlaceholder("친구에게 보일 이름").fill(name);
    await page.getByRole("button", { name: "들어가기" }).click();
  };
  await enter(guest, "철수");
  await expect(host.getByText("철수")).toBeVisible();
  await enter(late, "영희");

  const refused = late.getByText("자리가 다 찼거나 이미 시작한 방이에요.");
  await expect(refused).toBeVisible();
  await expect(late.getByText("방장을 찾는 중")).toHaveCount(0);
  expect(await brokenWords(refused)).toEqual({ checked: 1, broken: [] });
  await late.screenshot({
    path: test.info().outputPath("room-full-320.png"),
  });
});

test("시작하지 못하면 까닭이 대기실에 보이고, 친구까지 없으면 방을 새로 만들라고 알린다", {
  tag: "@only-desktop",
}, async ({ context }) => {
  const host = await context.newPage();
  const guest = await context.newPage();
  for (const p of [host, guest]) await prepare(p);
  await host.setViewportSize({ width: 320, height: 640 });

  await host.goto("/omok?net=local");
  await host.getByRole("button", { name: /다함께 오목/ }).click();
  await host.getByPlaceholder("친구에게 보일 이름").fill("방장");
  await host.getByRole("button", { name: "방 만들기", exact: true }).click();
  const link = await host.locator("input[readonly]").inputValue();
  await guest.goto(link);
  // 가장 긴 이름(12자)이어도 옆의 「들어옴」·「내보내기」가 낱말 중간에서 갈리지 않는다
  const long = "가나다라마바사아자차카타";
  await guest.getByPlaceholder("친구에게 보일 이름").fill(long);
  await guest.getByRole("button", { name: "들어가기" }).click();
  await expect(host.getByText(long)).toBeVisible();
  const states = host.locator("[data-lobby-seat] > span:last-child");
  expect((await renderedLinesAll(states)).map(({ lines }) => lines)).toEqual([
    ["들어옴"],
    ["들어옴내보내기"],
  ]);

  // 모두의 값을 모아 시드를 만드는 계산만 실패하게 한다. 시작은 이미 알린 뒤다.
  await host.evaluate(() => {
    const digest = crypto.subtle.digest.bind(crypto.subtle);
    crypto.subtle.digest = (algorithm, data) =>
      new TextDecoder().decode(data).startsWith("mighty-seed:")
        ? Promise.reject(new Error("첫 판을 나누다 멈췄어요."))
        : digest(algorithm, data);
  });
  const start = host.getByRole("button", { name: "시작하기" });
  await start.click();
  const failed = host.getByText("게임을 시작하지 못했어요.");
  await expect(failed).toHaveText(
    "게임을 시작하지 못했어요. 첫 판을 나누다 멈췄어요.",
  );
  await expect(start).toBeEnabled();
  expect(await brokenWords(failed)).toEqual({ checked: 1, broken: [] });
  await failed.scrollIntoViewIfNeeded();
  await host.screenshot({
    path: test.info().outputPath("lobby-start-failed-320.png"),
  });

  await host.getByRole("button", { name: "내보내기" }).click();
  const alone = host.getByText("방을 새로 만들어 주세요.");
  await expect(alone).toHaveText(
    "이미 시작을 알린 게임인데 함께할 친구가 없어요. 방을 새로 만들어 주세요.",
  );
  expect(await brokenWords(alone)).toEqual({ checked: 1, broken: [] });
  await alone.scrollIntoViewIfNeeded();
  await host.screenshot({
    path: test.info().outputPath("lobby-told-alone-320.png"),
  });
});
