import { expect, type Page, test } from "./test";

const players = (page: Page) => page.locator("[data-cube-players] li");

test("큐브 대결 방 하나는 한 탭에서만 열고, 방을 연 탭은 새로고침해도 이어 간다", {
  tag: "@only-desktop",
}, async ({ context }) => {
  const host = await context.newPage();
  const guest = await context.newPage();
  await host.goto("/cube/online?net=local");
  await host.getByRole("textbox", { name: "이름" }).fill("영희");
  await host.getByRole("button", { name: "방 만들기" }).click();
  await guest.goto(await host.locator("input[readonly]").inputValue());
  await guest.getByRole("textbox", { name: "이름" }).fill("철수");
  await guest.getByRole("button", { name: "들어가기" }).click();
  for (const page of [host, guest]) await expect(players(page)).toHaveCount(2);

  const opened = context.waitForEvent("page");
  await host.evaluate(() => {
    window.open(location.href);
  });
  const copy = await opened;
  await copy.waitForLoadState();
  // 복제한 탭에도 방을 연 표시가 있어야 아래에서 지워진 것을 볼 수 있다
  expect(
    await copy.evaluate(() => sessionStorage.getItem("cube.online.hosting")),
  ).not.toBeNull();
  // 새로고침한 화면만 이 탭이 연 방을 이어 간다
  await copy.reload();
  // 방을 열지 못했을 때 지운다. 그 전에 잠깐 보이는 이름 화면과 가른다
  await copy.waitForFunction(
    () => sessionStorage.getItem("cube.online.hosting") === null,
  );
  await expect(copy.getByRole("button", { name: "방 만들기" })).toBeVisible();

  await host.reload();
  for (const page of [host, guest]) await expect(players(page)).toHaveCount(2);
  // 방장이 고친 것이 참가자에게 간다
  await host.getByLabel("살펴보기").selectOption("0");
  await expect(guest.getByLabel("살펴보기")).toHaveValue("0");

  // 손님 자리도 한 탭에서만 쓴다. 복제한 탭은 이름 화면을 거쳐 새 손님으로 들어간다
  const openedGuest = context.waitForEvent("page");
  await guest.evaluate(() => {
    window.open(location.href);
  });
  const guestCopy = await openedGuest;
  await guestCopy.getByRole("button", { name: "들어가기" }).click();
  await expect(players(guestCopy)).toHaveCount(3);
  await expect(players(host)).toHaveCount(3);
  await guest.reload();
  for (const page of [host, guest]) await expect(players(page)).toHaveCount(3);
});
