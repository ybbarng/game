import { expect, type Locator, type Page } from "./test";

/** 카드가 움직임을 멈춘 뒤의 자리(차례가 오면 손패가 잠깐 움직인다) */
async function settledBox(card: Locator) {
  let last = "";
  await expect
    .poll(
      async () => {
        const now = JSON.stringify(await card.boundingBox());
        const still = now === last && now !== "null";
        last = now;
        return still;
      },
      { message: "손패가 멈춘다", intervals: [50] },
    )
    .toBe(true);
  return JSON.parse(last) as { x: number; y: number; height: number };
}

/**
 * 손패 카드를 손가락으로 짚어 위로 끌어 올린 뒤 놓는다. 만든 이벤트를 단추에 보내지 않고 브라우저에 터치를 넣는다. 그래야
 * 브라우저가 끌기를 화면 밀기로 가져가 끊는 것(`touch-action`)까지 본다. 겹친 손패는 카드의 보이는 왼쪽 위를 짚는다
 */
export async function dragUp(page: Page, card: Locator): Promise<void> {
  const box = await settledBox(card);
  const x = box.x + 8;
  const from = box.y + 10;
  const to = Math.max(4, box.y - box.height * 1.5);
  const cdp = await page.context().newCDPSession(page);
  const touch = (
    type: "touchStart" | "touchMove" | "touchEnd",
    touchPoints: { x: number; y: number }[],
  ) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  await touch("touchStart", [{ x, y: from }]);
  const steps = 8;
  for (let i = 1; i <= steps; i++)
    await touch("touchMove", [{ x, y: from + ((to - from) * i) / steps }]);
  await touch("touchEnd", []);
  await cdp.detach();
}

/** 손패 카드를 한 번 누르면 들어 올려질 뿐 나가지 않고, 다시 누르면 나간다. `played`는 카드가 나갔는지 기다려 본다 */
export async function tapTwice(
  card: Locator,
  played: () => Promise<void>,
): Promise<void> {
  const { y } = await settledBox(card);
  const position = { x: 8, y: 10 };
  await card.tap({ position });
  await expect
    .poll(async () => (await card.boundingBox())?.y ?? y, {
      message: "한 번 누른 카드가 들어 올려진다",
      intervals: [20],
    })
    .toBeLessThan(y - 3);
  const raised = await settledBox(card);
  expect(raised.y, "한 번 누른 카드는 손패에 남는다").toBeGreaterThan(
    y - raised.height,
  );
  await card.tap({ position });
  await played();
}
