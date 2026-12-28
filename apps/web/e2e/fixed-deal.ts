import type { BrowserContext, Page } from "@playwright/test";

import { expect } from "./test";

/** 카드 섞는 차례를 하나 뽑을 때 쓰는 난수의 크기(`@game/fair-play` `randomBelow`, 카드 255장까지 1 + 8바이트) */
const SHUFFLE_DRAW_BYTES = 9;

declare global {
  interface Window {
    __fixedDealDraws?: number;
  }
}

/**
 * 암호화방에서 나눠 받는 패를 정한다. 패가 무작위면 판 길이가 몇 배씩 달라져 시험 시간도 그만큼 흔들린다. 기기마다 카드를
 * 섞는 차례만 `value`로 뽑고, 열쇠·증명·비밀 값은 진짜 난수 그대로라 함께 섞고 확인하는 길은 실제와 같다. 같은 값을 늘 돌려줘
 * 한 판 더 해도 같은 패다. 선(먼저 하는 사람)은 비밀 값으로 정해 여전히 무작위다. 탭을 열기 전에 부르고, 패를 받은 뒤
 * `expectFixedDeal`로 정말 정해졌는지 본다
 */
export async function fixDeal(
  context: BrowserContext,
  value: number,
): Promise<void> {
  await context.addInitScript(
    ({ bytes, value }) => {
      const real = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = (<T extends ArrayBufferView | null>(a: T): T => {
        if (!(a instanceof Uint8Array) || a.length !== bytes)
          return real(a as never) as T;
        window.__fixedDealDraws = (window.__fixedDealDraws ?? 0) + 1;
        a.fill(0);
        new DataView(a.buffer, a.byteOffset).setUint32(bytes - 4, value);
        return a;
      }) as typeof crypto.getRandomValues;
    },
    { bytes: SHUFFLE_DRAW_BYTES, value },
  );
}

/**
 * 이 기기가 지금까지 `games`판의 화투 48장을 정해 둔 차례로 섞었다(판마다 47번 뽑는다). 난수 뽑는 법이 바뀌어 패가 다시
 * 무작위가 되거나, 한 판 더 할 때 섞지 않으면 여기서 실패한다
 */
export async function expectFixedDeal(page: Page, games = 1): Promise<void> {
  expect(await page.evaluate(() => window.__fixedDealDraws)).toBe(47 * games);
}
