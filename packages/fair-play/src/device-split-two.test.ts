/** 둘이 하는 판에서는 증명이 틀리면 상대를 짚고, 내가 전에 섞은 덱을 모르거나 상대가 아직 섞는 중이면 짚지 않는다 */
import { expect, it } from "vitest";

import { FairDevice, type FairWire } from "./device";
import {
  TEST_DECK as DECK,
  network,
  passWaits,
  TEST_OWNERS,
} from "./device-fixture";

const IDS = [0, 1];
const OWNERS = new Map(
  [...TEST_OWNERS].map(([slot, owner]) => [slot, owner === 0 ? 0 : 1]),
);

type Found = [device: number, reason: string, culprit: number | null];

function begin(device: FairDevice, found: Found[] = []): void {
  device.on("problem", (_deal, reason, culprit) =>
    found.push([device.id, reason, culprit]),
  );
  device.start(1, IDS, DECK);
  device.assign(1, OWNERS);
}

it.each([
  [0, 1],
  [1, 0],
])("%i번의 섞기 증명이 틀리면 %i번이 이름을 말한다", async (wrong, me) => {
  const net = network(IDS, {
    rewrite: (message, from) =>
      from === wrong && message.k === "sproof" && message.answers
        ? { ...message, answers: [] }
        : message,
  });
  const found: Found[] = [];
  for (const d of net.devices) begin(d, found);
  await passWaits(net);
  expect(found).toEqual([
    [me, "섞기 증명이 맞지 않아요(섞을 때 카드를 바꿨어요).", wrong],
  ]);
});

it("아직 다시 섞지 않은 상대는 섞기 증명을 내지 않았다고 짚지 않는다", async () => {
  let shuffling = false;
  const net = network(IDS, {
    drop: (message, from) => {
      if (
        from === 1 &&
        message.k === "chain" &&
        message.stage === "poolShuffle"
      )
        shuffling = true;
      return from === 1 && shuffling;
    },
  });
  const [host] = net.devices as [FairDevice, FairDevice];
  for (const d of net.devices) begin(d);
  await passWaits(net);
  for (const d of net.devices) d.reshuffle(1, [0, 4, 6]);
  await net.settle();
  expect(host.shufflingAt(1)).toBe(1);
  const culprit = host.shuffleCulprit(1);
  await passWaits(net);
  expect(await culprit).toBeNull();
});

it("새로고침한 참가자에게 저장한 것이 없어 다시 섞었으면, 예전 덱으로 이어 한 방장을 짚지 않는다", async () => {
  const said: [FairWire, number][] = [];
  const net = network(IDS, {
    drop: (message, from) => {
      said.push([message, from]);
      return false;
    },
  });
  for (const d of net.devices) begin(d);
  await net.settle();
  const found: Found[] = [];
  const fresh = new FairDevice({
    id: 1,
    group: "r255",
    clock: net.clock,
    send: () => {},
  });
  begin(fresh, found);
  for (const [message, from] of said) fresh.receive(message, from, true);
  await passWaits({ clock: net.clock, settle: () => fresh.idle() });
  expect(found.length).toBeGreaterThan(0);
  expect(found.map(([, , culprit]) => culprit)).toEqual(found.map(() => null));
});
