/** 같은 카드가 두 장 들어가게 섞은 사람이 섞기 증명의 약속을 한 사람에게만 보내지 않아도, 정직한 사람은 짚이지 않는다 */
import { expect, it } from "vitest";

import {
  TEST_DECK as DECK,
  network,
  TEST_OWNERS as OWNERS,
  passWaits,
} from "./device-fixture";

const IDS = [0, 1, 2];

/**
 * `cheat`번이 같은 카드가 두 장 들어가게 섞은 판에서, 정직한 두 기기가 증명을 기다린 뒤 짚은 기기. `withheld`번에게는
 * `cheat`번이 섞기 증명의 약속을 보내지 않는다
 */
async function culpritsAfter(cheat: number, withheld?: number) {
  const net = network(IDS, {
    rewrite: (message, from) =>
      from === cheat && message.k === "chain" && message.stage === "shuffle"
        ? {
            ...message,
            deck: [message.deck[1] as string, ...message.deck.slice(1)],
          }
        : message,
  });
  const honest = net.devices.filter((d) => d.id !== cheat);
  let dropped = 0;
  for (const d of net.devices) {
    const receive = d.receive.bind(d);
    d.receive = (message, from, relayed) => {
      if (
        from === cheat &&
        d.id === withheld &&
        message.k === "sproof" &&
        message.commit
      )
        dropped++;
      else receive(message, from, relayed);
    };
    d.start(1, IDS, DECK);
    d.assign(1, OWNERS);
  }
  await passWaits(net);
  const culprits = honest.map((d) => d.shuffleCulprit(1));
  await passWaits(net);
  const found = (await Promise.all(culprits)).map((c) => c?.device ?? null);
  return { found, dropped };
}

it.each(IDS)(
  "%i번이 같은 카드가 두 장 들어가게 섞으면, 정직한 두 기기가 모두 그 기기를 짚는다",
  async (cheat) => {
    const { found } = await culpritsAfter(cheat);
    expect(found).toEqual([cheat, cheat]);
  },
);

it.each(IDS)(
  "%i번이 같은 카드가 두 장 들어가게 섞고 증명의 약속을 다음 사람에게만 보내지 않아도, 정직한 두 기기는 서로를 짚지 않는다",
  async (cheat) => {
    const { found, dropped } = await culpritsAfter(
      cheat,
      (cheat + 1) % IDS.length,
    );
    expect(dropped).toBe(1);
    expect(found.filter((id) => id !== null && id !== cheat)).toEqual([]);
  },
);
