/** 둘이 하는 판에서는 덱의 지문이 어떻든 증명이 틀린 상대를 짚고, 상대가 아직 섞는 중이면 짚지 않는다 */
import { expect, it } from "vitest";

import type { FairDevice, FairWire } from "./device";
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

const wrongPrints = (message: FairWire): FairWire => {
  if (message.k === "chain" && message.in) return { ...message, in: "0" };
  return message.k === "sproof" && message.ncs
    ? { ...message, ncs: "0" }
    : message;
};

const noNonces = (message: FairWire): FairWire => {
  if (message.k !== "sproof") return message;
  const { ncs: _ncs, ...rest } = message;
  return rest;
};

/** 다시 잠근 덱에만 지문을 남긴다 */
const noShufflePrint = (message: FairWire): FairWire => {
  if (message.k !== "chain" || message.stage !== "shuffle") return message;
  const { in: _in, ...rest } = message;
  return rest;
};

it.each([
  ["지문은 맞고", 0, 1, (message: FairWire) => message],
  ["지문은 맞고", 1, 0, (message: FairWire) => message],
  ["지문도 틀리고", 0, 1, wrongPrints],
  ["지문도 틀리고", 1, 0, wrongPrints],
  ["응답에 지문이 없고", 0, 1, noNonces],
  ["응답에 지문이 없고", 1, 0, noNonces],
  ["섞은 덱에 지문이 없고", 1, 0, noShufflePrint],
])(
  "%s %i번의 섞기 증명이 틀리면 %i번이 이름을 말한다",
  async (_name, wrong, me, change) => {
    const net = network(IDS, {
      rewrite: (message, from) =>
        from !== wrong
          ? message
          : change(
              message.k === "sproof" && message.answers
                ? { ...message, answers: [] }
                : message,
            ),
    });
    const found: Found[] = [];
    for (const d of net.devices) begin(d, found);
    await passWaits(net);
    expect(found).toEqual([
      [me, "섞기 증명이 맞지 않아요(섞을 때 카드를 바꿨어요).", wrong],
    ]);
  },
);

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
