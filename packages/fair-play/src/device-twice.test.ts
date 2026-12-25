/** 연결이 늦게 이어진 상대에게는 보낸 것을 다시 보내므로, 기기는 같은 메시지를 여러 번 받을 수 있다 */
import { expect, it } from "vitest";

import {
  TEST_DECK as DECK,
  network,
  TEST_OWNERS as OWNERS,
  passWaits,
} from "./device-fixture";

const IDS = [0, 1, 2];

it("한 판에서 받은 메시지를 모두 한 번 더 받아도, 카드와 섞기 증명이 그대로이고 아무도 의심받지 않는다", async () => {
  const sent: Parameters<(typeof net.devices)[0]["receive"]>[] = [];
  const net = network(IDS, {
    rewrite: (message, from) => {
      sent.push([message, from]);
      return message;
    },
  });
  const problems: string[] = [];
  for (const d of net.devices) {
    d.on("problem", (_deal, reason) => problems.push(`${d.id}: ${reason}`));
    d.start(1, IDS, DECK);
    d.assign(1, OWNERS);
  }
  await net.settle();
  // 1번이 카드 한 장을 모두에게 연다
  net.devices[1]?.reveal(1, [4], "play");
  await passWaits(net);
  const cards = () => net.devices.map((d) => [d.open(1, 4), [...d.myCards(1)]]);
  const before = cards();

  for (const [message, from] of [...sent])
    for (const d of net.devices) if (d.id !== from) d.receive(message, from);
  await passWaits(net);

  // 섞은 덱, 카드를 여는 값, 섞기 증명이 모두 있었다
  expect(new Set(sent.map(([m]) => m.k))).toEqual(
    new Set(["chain", "keys", "sproof"]),
  );
  expect(cards()).toEqual(before);
  expect(problems).toEqual([]);
  for (const d of net.devices) expect(await d.shuffleCulprit(1)).toBeNull();
});
