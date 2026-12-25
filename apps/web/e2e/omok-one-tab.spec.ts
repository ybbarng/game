import { type BrowserContext, expect, type Page, test } from "./test";

const board = (page: Page) => page.getByRole("img", { name: /오목 판/ });
const myTurn = (page: Page) =>
  page.getByRole("img", { name: "오목 판, 내 차례" });

/** 방장과 친구가 게임을 시작했다 */
async function started(context: BrowserContext) {
  const host = await context.newPage();
  const guest = await context.newPage();
  await host.goto("/omok?net=local");
  await host.getByRole("button", { name: /다함께 오목/ }).click();
  await host.getByPlaceholder("친구에게 보일 이름").fill("영희");
  await host.getByRole("button", { name: "방 만들기", exact: true }).click();
  await guest.goto(await host.locator("input[readonly]").inputValue());
  await guest.getByPlaceholder("친구에게 보일 이름").fill("철수");
  await guest.getByRole("button", { name: "들어가기" }).click();
  await expect(host.getByText("철수")).toBeVisible();
  await host.getByRole("button", { name: "시작하기" }).click();
  await expect(board(guest)).toBeVisible();
  await expect(board(host)).toBeVisible();
  return { host, guest };
}

/** 시작한 게임이 탭에 남고 번호가 `after`를 넘어 맞을 때까지 기다린다. 다음 돌까지는 더 남길 것이 없다. 그 번호를 돌려준다 */
async function kept(host: Page, after = 0): Promise<number> {
  const no = await host.waitForFunction((after) => {
    const { room } = JSON.parse(
      sessionStorage.getItem("mighty-hosting") ?? "{}",
    );
    const saved = sessionStorage.getItem(`mighty-host-${room}`) ?? "";
    const { no } = JSON.parse(
      localStorage.getItem(`mighty-hosted-${room}`) ?? "{}",
    );
    return (
      no > after &&
      saved.includes('"match":{') &&
      saved.includes(`"no":${no},`) &&
      no
    );
  }, after);
  return no.jsonValue();
}

/** 둘 가운데 차례인 쪽이 판 가운데에 돌을 놓고, 두 화면에 모두 보인다 */
async function playOne(host: Page, guest: Page) {
  await expect
    .poll(
      async () => (await myTurn(host).count()) + (await myTurn(guest).count()),
    )
    .toBe(1);
  const mover = (await myTurn(host).count()) > 0 ? host : guest;
  await mover.bringToFront();
  await board(mover).click();
  for (const page of [host, guest])
    await expect(page.locator("[data-stone]")).toHaveCount(1);
}

/** 탭을 복제한다. `url`을 연다 */
async function copyTab(context: BrowserContext, page: Page, url: string) {
  const opened = context.waitForEvent("page");
  await page.evaluate((url) => {
    window.open(url);
  }, url);
  return opened;
}

/** 이 탭에 남은 참가자 자리의 번호 */
const seatNumber = (page: Page, room: string | null) =>
  page.evaluate((room) => {
    const saved = sessionStorage.getItem(`mighty-seat-no-${room}`) ?? "{}";
    return (JSON.parse(saved).no ?? 0) as number;
  }, room);

/** 복제한 참가자 탭에서 들어간다. 제 자리가 아니라 새 손님이라 시작한 방에 앉지 못하고, 그 까닭 `why`를 본다 */
async function entersAsNewcomer(copy: Page, why: string) {
  await copy.getByRole("button", { name: "들어가기" }).click();
  // 다른 탭이 자리를 쓰고 있으면 놓기를 5초 기다린 뒤에 들어간다
  await expect(copy.getByText(why)).toBeVisible({ timeout: 20_000 });
}

test("방 하나는 한 탭에서만 열고, 방을 연 탭은 새로고침해도 이어 간다", {
  tag: "@only-desktop",
}, async ({ context }) => {
  const { host, guest } = await started(context);
  await kept(host);
  const copy = await copyTab(context, host, host.url());
  // 방을 열지 못하고 돌아왔을 때 지운다. 그 전에 잠깐 보이는 첫 화면과 가른다
  await copy.waitForFunction(
    () => sessionStorage.getItem("mighty-hosting") === null,
  );
  await expect(copy.getByRole("button", { name: /다함께 오목/ })).toBeVisible();

  await host.reload();
  await expect(board(host)).toBeVisible();
  await playOne(host, guest);
});

test("복제한 탭은 원래 탭이 더 나아간 방을 그 탭이 닫힌 뒤에도 열지 않는다", {
  tag: "@only-desktop",
}, async ({ context }) => {
  const { host, guest } = await started(context);
  const before = await kept(host);
  const copy = await copyTab(context, host, "about:blank");
  // 복제한 탭에도 방을 연 표시가 있어야 이 시험이 뜻이 있다
  expect(
    await copy.evaluate(() => sessionStorage.getItem("mighty-hosting")),
  ).toContain("omok");
  await playOne(host, guest);
  await kept(host, before);
  const { origin } = new URL(host.url());
  await host.close();

  await copy.goto(`${origin}/omok?net=local`);
  // 방을 이어 열지 않고 첫 화면에 머물러, 새 방을 만들 수 있다
  await copy.getByRole("button", { name: /다함께 오목/ }).click();
  await expect(
    copy.getByRole("button", { name: "방 만들기", exact: true }),
  ).toBeVisible();
  await expect(guest.locator("[data-stone]")).toHaveCount(1);
});

test("참가자 자리 하나는 한 탭에서만 쓰고, 쓰던 탭은 새로고침해도 이어 간다", {
  tag: "@only-desktop",
}, async ({ context }) => {
  const { host, guest } = await started(context);
  const copy = await copyTab(context, guest, guest.url());
  await entersAsNewcomer(copy, "이 자리는 다른 탭에서 쓰고 있어요.");

  await guest.reload();
  await guest.getByRole("button", { name: "들어가기" }).click();
  await expect(board(guest)).toBeVisible();
  await playOne(host, guest);
});

test("복제한 탭은 원래 탭이 더 나아간 참가자 자리에 그 탭이 닫힌 뒤에도 앉지 않는다", {
  tag: "@only-desktop",
}, async ({ context }) => {
  const { host, guest } = await started(context);
  const url = guest.url();
  const room = new URL(url).searchParams.get("room");
  const copy = await copyTab(context, guest, "about:blank");
  const copied = await seatNumber(copy, room);
  // 복제한 탭에도 자리가 남아 있어야 이 시험이 뜻이 있다
  expect(copied).toBeGreaterThan(0);
  await playOne(host, guest);
  // 첫 돌을 방장이 놓았으면 참가자가 이어 둔다
  if ((await myTurn(guest).count()) > 0) {
    await guest.bringToFront();
    await board(guest).click({ position: { x: 40, y: 40 } });
    await expect(guest.locator("[data-stone]")).toHaveCount(2);
  }
  await expect.poll(() => seatNumber(guest, room)).toBeGreaterThan(copied);
  await guest.close();

  await copy.goto(url);
  await entersAsNewcomer(copy, "자리가 다 찼거나 이미 시작한 방이에요.");
});
