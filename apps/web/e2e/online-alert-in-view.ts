import type { BrowserContext, TestInfo } from "@playwright/test";

import { expect, leaveOnline, ready } from "./test";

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
  const host = await context.newPage();
  const guest = await context.newPage();
  await host.goto(`${path}?net=local`);
  await ready(host);
  await host
    .getByRole("button", { name: new RegExp(`다함께 ${title}`) })
    .click();
  await host.getByPlaceholder("친구에게 보일 이름").fill("방장");
  await host.getByRole("button", { name: "방 만들기", exact: true }).click();
  await guest.goto(await host.locator("input[readonly]").inputValue());
  await guest.getByPlaceholder("친구에게 보일 이름").fill("철수");
  await guest.getByRole("button", { name: "들어가기" }).click();
  await expect(host.getByText("철수")).toBeVisible();
  await host.getByRole("button", { name: "시작하기" }).click();
  await expect(guest.getByRole("button", { name: "기권" })).toBeVisible();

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
