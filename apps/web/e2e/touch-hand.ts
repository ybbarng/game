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

/** 지금 `cards`의 첫 카드를 그 카드 이름으로 붙든다(`first()`는 카드가 나간 뒤 다음 카드를 가리킨다) */
export async function firstCard(
  scope: Page | Locator,
  cards: Locator,
): Promise<Locator> {
  const id = await cards.first().getAttribute("data-card");
  return scope.locator(`[data-card="${id}"]`);
}

/** 카드가 손패(`handY`)를 떠났다. 서양 카드는 판 가운데로 옮겨 가고, 화투는 손패에서 빠진다 */
const expectPlayed = (card: Locator, handY: number, height: number) =>
  expect
    .poll(
      async () =>
        (await card.count()) === 0
          ? "나갔다"
          : ((await card.boundingBox())?.y ?? -height) < handY - height
            ? "나갔다"
            : "손패에 있다",
      {
        message:
          "카드가 손패를 떠난다(카드를 내며 묻는 판이면 다른 씨앗을 쓴다)",
        intervals: [20],
      },
    )
    .toBe("나갔다");

/**
 * 손패 카드를 손가락으로 짚어 위로 끌어 올린 뒤 놓으면 나간다. 만든 이벤트를 단추에 보내지 않고 브라우저에 터치를 넣는다. 그래야
 * 브라우저가 끌기를 화면 밀기로 가져가 끊는 것(`touch-action`)까지 본다. 겹친 손패는 카드의 보이는 왼쪽 위를 짚는다
 */
export async function expectDragPlays(page: Page, card: Locator) {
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
  await expectPlayed(card, box.y, box.height);
}

/** 손패 카드를 손가락으로 한 번 누르면 들어 올려질 뿐 나가지 않고, 다시 누르면 나간다 */
export async function expectSecondTapPlays(card: Locator) {
  const { y, height } = await settledBox(card);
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
    y - height,
  );
  await card.tap({ position });
  await expectPlayed(card, y, height);
}
