import { expect, type Locator, type Page } from "@playwright/test";

/*
 * 온라인 방의 두 탭이 한 판을 끝까지 두게 하는 도우미. 고정 시간을 기다리며 두 탭을 번갈아 훑지 않고, 탭마다 누를 것이
 * 나올 때만 움직인다. 패가 무작위라 누구 차례가 언제 올지 미리 정하지 않는다
 */

/**
 * 판을 끝까지 두고 결과를 보는 방 시험의 속도. 장면 사이 쉼을 거의 없앤다(진행 순서는 같다). 카드 한 장마다 쉬는 시간이
 * 시험 속도(`TEST_SPEED`)로도 한 판에 6초쯤 쌓였다. 장면을 보는 시험은 쓰지 않는다
 */
export const ROUND_SETTINGS = {
  "mighty-settings": { state: { speed: 100, sound: false }, version: 0 },
};

/**
 * 보일 때까지 기다린다. `waitFor`는 다시 보는 간격을 0.5초까지 벌려, 차례를 기다릴 때마다 그만큼 늦게 알았다. 상한은
 * 멈춘 시험을 잡는 안전장치(암호화방은 함께 섞는 데 시간이 걸린다)
 */
async function seen(locator: Locator): Promise<void> {
  const one = locator.filter({ visible: true }).first();
  await expect
    .poll(() => one.isVisible(), { intervals: [20], timeout: 60_000 })
    .toBe(true);
}

/** 탭마다 `todo`(할 일이나 판 끝 표시) 가운데 하나가 보일 때까지 기다렸다가 `step`을 한다. `step`이 참이면 그 탭은 끝 */
export async function playTogether(
  pages: Page[],
  todo: (page: Page) => Locator,
  step: (page: Page) => Promise<boolean>,
): Promise<void> {
  await Promise.all(
    pages.map(async (page) => {
      do await seen(todo(page));
      while (!(await step(page)));
    }),
  );
}

/**
 * 손패의 카드를 누르고, 받아들여질 때까지 기다린다: 그 카드를 더 낼 수 없거나, 이어 고를 것(`next`)이 뜬다. 기다리지 않으면
 * 답이 오기 전에 같은 카드를 또 누른다
 */
export async function playCard(card: Locator, next?: Locator): Promise<void> {
  const id = await card.getAttribute("data-card");
  await card.click({ position: { x: 8, y: 8 } });
  const played = card
    .page()
    .locator(
      `body:not(:has(button[data-card="${id}"]:not([disabled]):not([class*="brightness"])))`,
    );
  await seen(next ? played.or(next) : played);
}
