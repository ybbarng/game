import { expect, type Page, test } from "./test";

const board = (page: Page) => page.getByRole("img", { name: /오목 판/ });

test("방 하나는 한 탭에서만 열고, 방을 연 탭은 새로고침해도 이어 간다", {
  tag: "@only-desktop",
}, async ({ context }) => {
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
  // 시작한 게임이 탭에 남고 번호까지 맞을 때까지 기다린다. 그 뒤로는 돌을 놓기 전까지 남길 것이 없다
  await host.waitForFunction(() => {
    const { room } = JSON.parse(
      sessionStorage.getItem("mighty-hosting") ?? "{}",
    );
    const kept = sessionStorage.getItem(`mighty-host-${room}`) ?? "";
    const shared = localStorage.getItem(`mighty-hosted-${room}`) ?? "{}";
    return (
      kept.includes('"match":{') &&
      kept.includes(`"no":${JSON.parse(shared).no},`)
    );
  });

  const opened = context.waitForEvent("page");
  await host.evaluate(() => {
    window.open(location.href);
  });
  const copy = await opened;
  // 방을 열지 못하고 돌아왔을 때 지운다. 그 전에 잠깐 보이는 첫 화면과 가른다
  await copy.waitForFunction(
    () => sessionStorage.getItem("mighty-hosting") === null,
  );
  await expect(copy.getByRole("button", { name: /다함께 오목/ })).toBeVisible();

  await host.reload();
  await expect(board(host)).toBeVisible();
  // 둘 가운데 차례인 쪽이 둔 돌이 두 화면에 모두 보인다
  const turn = (page: Page) =>
    page.getByRole("img", { name: "오목 판, 내 차례" });
  await expect
    .poll(async () => (await turn(host).count()) + (await turn(guest).count()))
    .toBe(1);
  const mover = (await turn(host).count()) > 0 ? host : guest;
  await mover.bringToFront();
  await board(mover).click();
  for (const page of [host, guest])
    await expect(page.locator("[data-stone]")).toHaveCount(1);
});
