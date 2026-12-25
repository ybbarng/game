import type { Card } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { KEY_ASK_MS } from "./clock";
import type { FairWire } from "./device";
import { onecardNet } from "./onecard-fixture";
import { ONECARD_SHOWN_ASKS } from "./onecard-table";

/** 방장이 다시 섞기를 알렸는데, 그 앞에 방장이 낸 카드의 열쇠가 참가자에게 아직 닿지 않은 판 */
async function reshuffledBeforeKeys() {
  let holding = false;
  let asks = 0;
  const held: FairWire[] = [];
  const net = onecardNet({
    drop: (message, from) => {
      if (!holding || from !== 0) return false;
      held.push(message);
      return true;
    },
    onKeysMissing: () => {
      asks++;
    },
  });
  await net.settle();
  net.draw(0, 3);
  await net.settle();
  holding = true;
  net.play(0, [5, 6, 7]);
  await net.settle();
  const known = net.decks[0]?.knownCards(1) as Map<number, Card>;
  net.reshuffle(
    1,
    [4, 5, 6].map((g) => known.get(g) as Card),
  );
  await net.settle();
  return {
    ...net,
    asks: () => asks,
    /** 붙잡힌 것이 이제 닿는다 */
    arrive: async () => {
      holding = false;
      for (const message of held.splice(0)) net.devices[1]?.receive(message, 0);
      await net.settle();
    },
    pass: async (ms: number) => {
      net.clock.advance(ms);
      await net.settle();
    },
  };
}

/** 메시지 순서가 바뀌는 망(열쇠는 방장을 거치지 않고 직접 온다)에서 정직한 방장을 잘못 짚지 않는다 */
describe("원카드 다시 섞기: 메시지 순서", () => {
  it("카드를 낸 사람의 열쇠가 다시 섞기 알림보다 늦게 닿아도 정직한 방장을 짚지 않는다", async () => {
    const net = await reshuffledBeforeKeys();
    expect(net.decks[1]?.publicCards(1).has(5)).toBe(false);
    expect(net.incidents).toEqual([[], []]);

    await net.arrive();
    net.decks[1]?.heardHost();
    for (let i = 0; net.clock.pending() > 0; i++) {
      if (i > 10) throw new Error("기다림이 끝나지 않는다");
      await net.pass(KEY_ASK_MS);
    }

    expect(net.incidents).toEqual([[], []]);
    expect(net.decks[1]?.segmentReady(1, 1)).toBe(true);
  });

  it("열쇠가 오지 않으면 방장에게 다시 청하고, 받으면 방장을 짚지 않는다", async () => {
    const net = await reshuffledBeforeKeys();
    await net.pass(KEY_ASK_MS);
    expect(net.asks()).toBe(1);

    await net.arrive();
    for (let i = 0; i < 5; i++) {
      net.decks[1]?.heardHost();
      await net.pass(KEY_ASK_MS);
    }

    expect(net.incidents).toEqual([[], []]);
    expect(net.asks()).toBe(1);
  });

  it("다시 청한 뒤 방장의 화면이 오지 않는 동안은 아무리 지나도 방장을 짚지 않는다", async () => {
    const net = await reshuffledBeforeKeys();
    net.decks[1]?.heardHost();
    await net.pass(KEY_ASK_MS);
    await net.pass(600_000);
    expect(net.incidents).toEqual([[], []]);

    net.decks[1]?.heardHost();
    await net.arrive();
    await net.pass(600_000);
    expect(net.incidents).toEqual([[], []]);
  });

  it("방장의 화면이 한꺼번에 밀려와도 한 번 들은 것으로 보고, 다시 청해 답을 기다린다", async () => {
    const net = await reshuffledBeforeKeys();
    net.decks[1]?.heardHost();
    await net.pass(KEY_ASK_MS);
    await net.pass(600_000);
    expect(net.asks()).toBe(1);

    for (let i = 0; i < 5; i++) net.decks[1]?.heardHost();
    await net.settle();
    expect(net.asks()).toBe(ONECARD_SHOWN_ASKS);
    await net.pass(KEY_ASK_MS - 1);
    expect(net.incidents).toEqual([[], []]);
  });

  it("쉬는 동안 놓친 열쇠와 화면이 함께 오면, 다시 청하지 않고 마친다", async () => {
    const net = await reshuffledBeforeKeys();
    await net.pass(KEY_ASK_MS);
    await net.pass(600_000);
    expect(net.asks()).toBe(1);

    const arriving = net.arrive();
    net.decks[1]?.heardHost();
    await arriving;
    expect(net.asks()).toBe(1);
    expect(net.decks[1]?.unshown).toBe(false);
  });

  it("방장의 화면이 청할 때마다 뒤늦게 하나씩 와도, 정한 횟수를 청하면 방장을 짚는다", async () => {
    const net = await reshuffledBeforeKeys();
    await net.pass(KEY_ASK_MS);
    for (let ask = 1; ask <= ONECARD_SHOWN_ASKS; ask++) {
      expect(net.asks()).toBe(ask);
      expect(net.incidents).toEqual([[], []]);
      await net.pass(KEY_ASK_MS + 1_000);
      net.decks[1]?.heardHost();
      await net.settle();
    }
    expect(net.incidents[1]).toEqual([
      {
        seat: 0,
        reason: "방장이 아직 모두에게 열리지 않은 카드를 다시 섞으려 했어요.",
      },
    ]);
  });

  it("탭이 멈췄다 깨어나 기다림을 한꺼번에 지나도, 먼저 청하고 나서 본다", async () => {
    const net = await reshuffledBeforeKeys();
    for (let i = 0; i < 3; i++) net.decks[1]?.heardHost();
    await net.pass(600_000);
    expect(net.asks()).toBe(1);
    expect(net.incidents).toEqual([[], []]);
  });
});
