/** 방장이 전해 준 2번의 것이 틀렸으면, 2번이 틀리게 냈는지 방장이 다르게 전했는지 몰라 아무도 짚지 않는다 */
import { expect, it } from "vitest";

import type { FairDevice, FairWire } from "./device";
import {
  TEST_DECK as DECK,
  network,
  TEST_OWNERS as OWNERS,
  passWaits,
} from "./device-fixture";

const IDS = [0, 1, 2];

/** 바꾸지 않는 것은 null */
type Change = (message: FairWire) => FairWire | null;

/**
 * 셋이 나눠 받는다. 1번은 2번의 것 가운데 `change`가 바꾼 것을 방장에게 전해 받고, 나머지는 직접 받는다. `relayed`가
 * false면 바꾼 것도 직접 받는다
 */
async function dealTelling(change: Change, relayed = true) {
  const net = network(IDS);
  const named: [device: number, culprit: number | null][] = [];
  const listener = net.devices[1] as FairDevice;
  const receive = listener.receive.bind(listener);
  const changed: FairWire[] = [];
  listener.receive = (message, from) => {
    const wrong = from === 2 ? change(message) : null;
    if (wrong) changed.push(wrong);
    receive(wrong ?? message, from, wrong !== null && relayed);
  };
  for (const d of net.devices) {
    d.on("problem", (_deal, _reason, culprit) => named.push([d.id, culprit]));
    d.start(1, IDS, DECK);
    d.assign(1, OWNERS);
  }
  await passWaits(net);
  return { ...net, listener, named, changed };
}

const wrongDeck: Change = (m) =>
  m.k === "chain" && m.stage === "relock"
    ? { ...m, deck: [...m.deck].reverse() }
    : null;

const wrongKeys: Change = (m) =>
  m.k === "keys"
    ? {
        ...m,
        keys: m.keys.map(([slot, key]) => [
          slot,
          (BigInt(`0x${key}`) + 1n).toString(16),
        ]),
      }
    : null;

const wrongConvert: Change = (m) =>
  m.k === "cproof" ? { ...m, proof: { ...m.proof, z: "1" } } : null;

it.each([
  ["다시 잠근 덱", wrongDeck],
  ["카드를 여는 값", wrongKeys],
])(
  "전해 받은 %s 때문에 내 카드가 열리지 않으면, 누구인지 가릴 수 없다고 알린다",
  async (_name, change) => {
    const { listener, named } = await dealTelling(change);
    expect(listener.myCards(1).size).toBe(0);
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter(([, culprit]) => culprit !== null)).toEqual([]);
  },
);

it.each([
  ["직접 받은 바꾸기 증명이 틀렸으면 2번을 짚는다", false, 2],
  ["전해 받은 바꾸기 증명이 틀렸으면 아무도 짚지 않는다", true, undefined],
])(
  "다시 섞은 판에서 조작이 드러났을 때, %s",
  async (_name, relayed, expected) => {
    const net = await dealTelling(wrongConvert, relayed);
    for (const d of net.devices) d.reshuffle(1, [0, 4, 6]);
    await passWaits(net);
    for (const d of net.devices) d.revealAll(1);
    await passWaits(net);
    expect(net.changed).toHaveLength(1);
    const culprit = net.listener.shuffleCulprit(1);
    await passWaits(net);
    expect((await culprit)?.device).toBe(expected);
  },
);
