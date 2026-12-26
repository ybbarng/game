import type { BrowserContext, Locator, Page, TestInfo } from "@playwright/test";

import { startTogether } from "./online-alert-in-view";
import { expect, fastForwardUntil } from "./test";
import { widenText } from "./word-wrap";

/** 이름 칸에 들어가는 가장 긴 이름(열두 자) */
const LONGEST = "가나다라마바사아자차카타";

/** 상대 자리 판에서 서로 겹친 글과, 두 글자도 보이지 않는 이름. 없으면 빈 목록 */
function seatProblems(seat: Locator, name: string): Promise<string[]> {
  return seat.evaluate((el, name) => {
    const texts = [...el.querySelectorAll("*")].filter((e) =>
      [...e.childNodes].some(
        (n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim(),
      ),
    );
    const found: string[] = [];
    const nameBox = texts.find((e) => e.textContent === name);
    const twoLetters =
      2 * parseFloat(getComputedStyle(nameBox ?? el).fontSize) * 0.9;
    if (!nameBox || nameBox.clientWidth < twoLetters)
      found.push(`이름 ${nameBox?.clientWidth ?? 0}px`);
    const boxes = texts.map((e) => ({
      text: e.textContent ?? "",
      box: e.getBoundingClientRect(),
      e,
    }));
    const outer = el.getBoundingClientRect();
    boxes.forEach((a, i) => {
      if (a.box.right > outer.right || a.box.left < outer.left)
        found.push(`「${a.text}」 자리 판 밖`);
      for (const b of boxes.slice(i + 1)) {
        if (a.e.contains(b.e)) continue;
        const across =
          Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
        const down =
          Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
        if (across > 0.5 && down > 0.5)
          found.push(`「${a.text}」과 「${b.text}」`);
      }
    });
    return found;
  }, name);
}

/**
 * 초읽기에 든 상대가 끊겨 자리 판에 글이 가장 많이 놓일 때도, 좁은 휴대폰에서 이름이 보이고 글끼리 겹치지 않는지 본다.
 * `play`로 상대가 둘 차례까지 둔다
 */
export async function expectSeatFits(
  context: BrowserContext,
  info: TestInfo,
  path: string,
  title: string,
  play: (host: Page, guest: Page) => Promise<void>,
): Promise<void> {
  const { host, guest } = await startTogether(context, path, title, {
    timed: true,
    guestName: LONGEST,
    clockOn: "host",
  });
  await play(host, guest);
  const seat = host.locator('[data-seat="opponent"]');
  // 기본 시간 3분을 다 쓰면 초읽기다
  await host.clock.fastForward(181_000);
  await expect(seat.locator("[data-clock]")).toContainText("초읽기");
  await guest.close();
  await fastForwardUntil(
    host,
    async () => (await seat.getByText("연결 끊김").count()) > 0,
    { step: 1000 },
  );
  for (const [width, height] of [
    [320, 568],
    [568, 320],
  ] as const) {
    await host.setViewportSize({ width, height });
    await seat.screenshot({ path: info.outputPath(`seat-${width}.png`) });
    await host.screenshot({ path: info.outputPath(`away-${width}.png`) });
    expect.soft(await seatProblems(seat, LONGEST), `${width}px`).toEqual([]);
  }
  await widenText(seat);
  for (const width of [320, 568]) {
    await host.setViewportSize({ width, height: 888 - width });
    expect
      .soft(await seatProblems(seat, LONGEST), `넓은 글꼴 ${width}px`)
      .toEqual([]);
  }
}
