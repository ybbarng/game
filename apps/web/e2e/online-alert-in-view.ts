import type { BrowserContext, Page, TestInfo } from "@playwright/test";

import { expect, fastForwardUntil, leaveOnline, ready } from "./test";

/**
 * 방장이 방을 만들고 참가자가 링크로 들어와 게임을 시작한다. `timed`면 개인 시간을 재는 판이고, `clockOn` 쪽의 시계를
 * 시험이 감는다
 */
export async function startTogether(
  context: BrowserContext,
  path: string,
  title: string,
  {
    timed = false,
    guestName = "철수",
    clockOn = "guest",
  }: {
    timed?: boolean;
    guestName?: string;
    clockOn?: "host" | "guest";
  } = {},
): Promise<{ host: Page; guest: Page }> {
  const host = await context.newPage();
  const guest = await context.newPage();
  await (clockOn === "host" ? host : guest).clock.install();
  if (timed)
    await host.addInitScript(
      (key) =>
        localStorage.setItem(
          key,
          JSON.stringify({ state: { time: "fast" }, version: 0 }),
        ),
      `${path.slice(1)}-settings`,
    );
  await host.goto(`${path}?net=local`);
  await ready(host);
  await host
    .getByRole("button", { name: new RegExp(`다함께 ${title}`) })
    .click();
  await host.getByPlaceholder("친구에게 보일 이름").fill("방장");
  await host.getByRole("button", { name: "방 만들기", exact: true }).click();
  await guest.goto(await host.locator("input[readonly]").inputValue());
  await guest.getByPlaceholder("친구에게 보일 이름").fill(guestName);
  await guest.getByRole("button", { name: "들어가기" }).click();
  await expect(host.getByText(guestName)).toBeVisible();
  await host.getByRole("button", { name: "시작하기" }).click();
  // 「기권」은 내 차례에만 나오는 게임이 있어 게임 화면으로 본다(대기실은 `center`)
  await expect(
    guest.locator(`main[data-game="${path.slice(1)}"]`),
  ).toBeVisible();
  return { host, guest };
}

/**
 * 두 칸으로 나누는 게임 화면(윷놀이·숫자야구)에서 온라인 알림이 판 아래로 밀리지 않는지 본다. 두는 중에 방장이 나가
 * 참가자에게 알림이 뜨면, 알림도 끝난 화면의 「처음으로」도 굴리지 않고 보여야 한다
 */
export async function expectAlertInView(
  context: BrowserContext,
  info: TestInfo,
  path: string,
  title: string,
): Promise<void> {
  const { host, guest } = await startTogether(context, path, title);
  await leaveOnline(host, `← ${title}`);
  const alert = guest
    .locator("[data-alert-box]")
    .getByText("게임이 도중에 끝났어요.");
  const home = guest.getByRole("button", { name: "처음으로" });
  for (const [width, height] of [
    [1280, 720],
    [844, 390],
  ] as const) {
    await guest.setViewportSize({ width, height });
    await expect(alert).toBeInViewport({ ratio: 1, timeout: 15_000 });
    await expect(home).toBeInViewport({ ratio: 1 });
    await guest.screenshot({ path: info.outputPath(`alert-${width}.png`) });
  }
}

/**
 * 방장의 창이 닫혀 게임이 끝나면, 누가 둘 차례라는 안내와 표시가 남지 않고 시계도 멈추는지 본다. `play`로 창이 닫힐
 * 차례까지 둔다. 참가자 화면을 돌려준다
 */
export async function expectNoTurnAfterHostGone(
  context: BrowserContext,
  info: TestInfo,
  path: string,
  title: string,
  play: (host: Page, guest: Page) => Promise<void>,
): Promise<Page> {
  const { host, guest } = await startTogether(context, path, title, {
    timed: true,
  });
  await play(host, guest);
  const turnNotes = guest
    .locator("main")
    .getByText(/차례|고르세요|던져|공격 중|▶/);
  await expect(turnNotes).not.toHaveCount(0);

  await host.close();
  const notice = guest.locator("[data-host-left]");
  // 다시 이어지기를 기다리는 시간은 시계를 감아 넘긴다
  await fastForwardUntil(guest, async () => (await notice.count()) > 0, {
    step: 1000,
  });
  await guest.screenshot({ path: info.outputPath("host-gone.png") });
  await expect(turnNotes).toHaveCount(0);
  const clocks = guest.locator("[data-clock]");
  const left = await clocks.allTextContents();
  expect(left).toHaveLength(2);
  await guest.clock.fastForward(5000);
  await expect(clocks).toHaveText(left);
  return guest;
}
