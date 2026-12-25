import { type BrowserContext, expect, type Page, test } from "./test";

const players = (page: Page) => page.locator("[data-cube-players] li");

/** 방장과 친구가 대기실에 있다 */
async function together(context: BrowserContext) {
  const host = await context.newPage();
  const guest = await context.newPage();
  await host.goto("/cube/online?net=local");
  await host.getByRole("textbox", { name: "이름" }).fill("영희");
  await host.getByRole("button", { name: "방 만들기" }).click();
  await guest.goto(await host.locator("input[readonly]").inputValue());
  await guest.getByRole("textbox", { name: "이름" }).fill("철수");
  await guest.getByRole("button", { name: "들어가기" }).click();
  for (const page of [host, guest]) await expect(players(page)).toHaveCount(2);
  return { host, guest };
}

/** 이 탭이 연 방 */
const hosting = (page: Page) =>
  page.evaluate(() => sessionStorage.getItem("cube.online.hosting"));

/** 방장이 고친 것이 참가자에게 간다 */
async function hostLeads(host: Page, guest: Page) {
  await host.getByLabel("살펴보기").selectOption("0");
  await expect(guest.getByLabel("살펴보기")).toHaveValue("0");
}

test("큐브 대결 방 하나는 한 탭에서만 열고, 방을 연 탭은 새로고침해도 이어 간다", {
  tag: "@only-desktop",
}, async ({ context }) => {
  const { host, guest } = await together(context);
  const room = await hosting(host);
  const opened = context.waitForEvent("page");
  await host.evaluate(() => {
    window.open(location.href);
  });
  const copy = await opened;
  // 새로 연 탭은 새 방을 만든다. 그 화면이 뜬 뒤, 복제한 탭처럼 연 방의 표시를 두고 새로고침한다
  await expect(copy.getByRole("button", { name: "방 만들기" })).toBeVisible();
  await copy.evaluate((room) => {
    sessionStorage.setItem("cube.online.hosting", room ?? "");
  }, room);
  await copy.reload();
  // 방을 열지 못했을 때 지운다. 그 전에 잠깐 보이는 이름 화면과 가른다
  await copy.waitForFunction(
    () => sessionStorage.getItem("cube.online.hosting") === null,
  );
  await expect(copy.getByRole("button", { name: "방 만들기" })).toBeVisible();

  await host.reload();
  for (const page of [host, guest]) await expect(players(page)).toHaveCount(2);
  await hostLeads(host, guest);

  // 손님 자리도 한 탭에서만 쓴다. 복제한 탭은 이름 화면을 거쳐 새 손님으로 들어간다
  const openedGuest = context.waitForEvent("page");
  await guest.evaluate(() => {
    window.open(location.href);
  });
  const guestCopy = await openedGuest;
  // 원래 탭이 자리를 놓기를 5초 기다린 뒤에 나온다
  await expect(
    guestCopy.getByText("이 자리는 다른 탭에서 쓰고 있어요."),
  ).toBeVisible({ timeout: 20_000 });
  await guestCopy.getByRole("button", { name: "들어가기" }).click();
  await expect(players(guestCopy)).toHaveCount(3);
  await expect(players(host)).toHaveCount(3);
  await guest.reload();
  for (const page of [host, guest]) await expect(players(page)).toHaveCount(3);
});

test("「← 큐브」로 나간 큐브 대결 방은 뒤로 가면 이어지고, 새로 들어오면 새 방이다", {
  tag: "@only-desktop",
}, async ({ context }) => {
  const { host, guest } = await together(context);
  await host.getByRole("link", { name: "← 큐브" }).click();
  await expect(host).toHaveURL(/\/cube\/?$/);
  await host.goBack();
  for (const page of [host, guest]) await expect(players(page)).toHaveCount(2);
  await hostLeads(host, guest);

  await host.getByRole("link", { name: "← 큐브" }).click();
  await host.getByRole("link", { name: "친구와 대결" }).click();
  await expect(host.getByRole("button", { name: "방 만들기" })).toBeVisible();
  await host.reload();
  await expect(host.getByRole("button", { name: "방 만들기" })).toBeVisible();
  expect(await hosting(host)).toBeNull();
});
