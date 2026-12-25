/** 틀린 것이 나왔을 때 이름을 말하는 것은 그 판단에 쓴 것을 모두 본인에게 직접 받은 때다 */
import { describe, expect, it } from "vitest";

import type { FairDevice, FairWire } from "./device";
import {
  TEST_DECK as DECK,
  network,
  TEST_OWNERS as OWNERS,
  passWaits,
} from "./device-fixture";

const IDS = [0, 1, 2];
const NOT_NUMBER = "덱 값이 숫자가 아니에요.";

type Found = [device: number, reason: string, culprit: number | null];

const isChain = (message: FairWire, stage: string) =>
  message.k === "chain" && message.stage === stage;

/**
 * 1번이 보낸 것 가운데 `relayed`가 고른 것을 2번은 방장에게 전해 받는다. `twice`면 본인에게도 받는다. 돌려준 함수를 부르면
 * 그 뒤로는 받은 그대로 둔다
 */
function relayTo(
  device: FairDevice,
  relayed: (message: FairWire) => boolean,
  twice = false,
): () => void {
  const receive = device.receive.bind(device);
  device.receive = (message, from) => {
    const told = from === 1 && relayed(message);
    if (told) receive(message, from, true);
    if (!told || twice) receive(message, from);
  };
  return () => {
    device.receive = receive;
  };
}

function begin(device: FairDevice, found: Found[]): void {
  device.on("problem", (_deal, reason, culprit) =>
    found.push([device.id, reason, culprit]),
  );
  device.start(1, IDS, DECK);
  device.assign(1, OWNERS);
}

/** 1번이 보낸 덱의 값이 숫자가 아니다 */
const brokenDeck = (stage: string) => ({
  rewrite: (message: FairWire, from: number) =>
    from === 1 && message.k === "chain" && message.stage === stage
      ? { ...message, deck: message.deck.map((card) => `${card}번`) }
      : message,
});

/** 1번이 나눠 줄 때 내는 카드를 여는 값이 잠글 때 쓴 값과 다르다 */
const wrongKeys = {
  rewrite: (message: FairWire, from: number): FairWire =>
    from === 1 && message.k === "keys"
      ? {
          ...message,
          keys: message.keys.map(([slot, key]) => [
            slot,
            (BigInt(`0x${key}`) + 1n).toString(16),
          ]),
        }
      : message,
};

it.each(["shuffle", "relock"])(
  "%s 단계에서 직접 받은 덱의 값이 숫자가 아니면, 받은 기기가 모두 보낸 기기를 짚는다",
  async (stage) => {
    const { devices, settle } = network(IDS, brokenDeck(stage));
    const found: Found[] = [];
    for (const d of devices) begin(d, found);
    await settle();
    expect(found.sort(([a], [b]) => a - b)).toEqual([
      [0, NOT_NUMBER, 1],
      [2, NOT_NUMBER, 1],
    ]);
  },
);

it("시작하기 전에 방장이 전해 준 덱도 직접 받은 것으로 치지 않는다", async () => {
  const { devices, settle } = network(IDS, brokenDeck("shuffle"));
  const [host, sender, late] = devices as [FairDevice, FairDevice, FairDevice];
  const found: Found[] = [];
  const stop = relayTo(late, (message) => isChain(message, "shuffle"));
  begin(host, found);
  begin(sender, found);
  await settle();
  stop();
  begin(late, found);
  await settle();
  expect(found).toEqual([
    [0, NOT_NUMBER, 1],
    [2, NOT_NUMBER, null],
  ]);
});

it.each([
  ["확인에 쓰지 않는 덱을 방장에게 전해 받았어도", "shuffle", false],
  ["방장에게 전해 받은 덱을 본인도 똑같이 보냈으면", "relock", true],
])(
  "%s, 카드를 여는 값을 틀리게 낸 기기를 짚는다",
  async (_name, stage, twice) => {
    const { devices, settle } = network(IDS, wrongKeys);
    const found: Found[] = [];
    relayTo(
      devices[2] as FairDevice,
      (message) => isChain(message, stage),
      twice,
    );
    for (const d of devices) begin(d, found);
    await settle();
    const mine = found.filter(([device]) => device === 2);
    expect(mine.map(([, , culprit]) => culprit)).toEqual([1, 1]);
  },
);

/** `from`번이 냈다는 섞기 증명의 약속 */
const proofOf = (
  from: number,
  round: number,
  stage: "shuffle" | "poolShuffle",
): FairWire => ({
  t: "fp",
  k: "sproof",
  deal: 1,
  from,
  round,
  stage,
  commit: { z: [], d: [] },
});

describe("그 판에서 하지 않은 섞기의 증명은 누구를 짚을지에 쓰지 않는다", () => {
  /**
   * 0번이 `extra`를 받은 판의 증명을 모두 주고받은 뒤 조작이 드러났을 때 짚는 기기. 더 기다려야 답이 나오면 undefined.
   * `silent`번은 섞기 증명을 내지 않는다
   */
  async function culpritWith(
    ids: number[],
    extra: FairWire,
    from: number,
    relayed: boolean,
    silent?: number,
  ): Promise<number | null | undefined> {
    const net = network(ids, {
      drop: (message, sender) => sender === silent && message.k === "sproof",
    });
    for (const d of net.devices) {
      d.start(1, ids, DECK);
      d.assign(
        1,
        new Map([...OWNERS].map(([slot, owner]) => [slot, owner % ids.length])),
      );
    }
    const device = net.devices[0] as FairDevice;
    device.receive(extra, from, relayed);
    await passWaits(net);
    let culprit: number | null | undefined;
    void device.shuffleCulprit(1).then((found) => {
      culprit = found?.device ?? null;
    });
    await net.settle();
    return culprit;
  }

  it.each([
    ["다시 섞지 않은 판의 다시 섞기 증명", proofOf(1, 1, "poolShuffle"), 1],
    ["그 섞기에 없는 단계의 증명", proofOf(1, 0, "poolShuffle"), 1],
    ["없는 섞기의 증명", proofOf(1, -1, "poolShuffle"), 1],
    ["이 판에 없는 사람의 증명", proofOf(7, 0, "shuffle"), 7],
  ])(
    "둘이 하는 판에서 %s을 전해 받았어도, 증명을 끝내지 않은 상대를 짚는다",
    async (_name, extra, from) => {
      expect(await culpritWith([0, 1], extra, from, true, 1)).toBe(1);
    },
  );

  it("그 섞기에 없는 단계의 증명을 한 사람만 냈어도, 나머지 사람의 것을 기다리지 않고 바로 답한다", async () => {
    const extra = proofOf(1, 0, "poolShuffle");
    expect(await culpritWith(IDS, extra, 1, false)).toBeNull();
  });
});

it("셋이 하는 판에서는 두 사람 사이에 섞기 증명만 닿지 않아도 카드가 모두 열리고, 조작이 드러나도 서로를 짚지 않는다", async () => {
  const net = network(IDS);
  for (const [id, other] of [
    [1, 2],
    [2, 1],
  ] as const) {
    const device = net.devices[id] as FairDevice;
    const receive = device.receive.bind(device);
    device.receive = (message, from, relayed) => {
      if (from !== other || message.k !== "sproof")
        receive(message, from, relayed);
    };
  }
  const found: Found[] = [];
  for (const d of net.devices) begin(d, found);
  await passWaits(net);
  expect(net.devices.map((d) => d.myCards(1).size)).toEqual([4, 2, 2]);
  expect(found).toEqual([]);
  const culprits = net.devices.map((d) => d.shuffleCulprit(1));
  await passWaits(net);
  expect(await Promise.all(culprits)).toEqual([null, null, null]);
});

it("둘이 하는 판에서 섞기 증명이 서로 닿지 않아도, 카드가 모두 열리고 상대를 짚지 않는다", async () => {
  const net = network([0, 1], { drop: (message) => message.k === "sproof" });
  const found: Found[] = [];
  for (const d of net.devices) {
    d.on("problem", (_deal, reason, culprit) =>
      found.push([d.id, reason, culprit]),
    );
    d.start(1, [0, 1], DECK);
    d.assign(
      1,
      new Map([...OWNERS].map(([slot, owner]) => [slot, owner === 0 ? 0 : 1])),
    );
  }
  await passWaits(net);
  expect(net.devices.map((d) => d.myCards(1).size)).toEqual([4, 4]);
  expect(found).toEqual([]);
});

it("다른 기기가 다시 섞기를 먼저 시작했어도, 그 덱으로 이어 섞어 끝낸다", async () => {
  const { devices, settle } = network(IDS);
  const found: Found[] = [];
  for (const d of devices) begin(d, found);
  await settle();
  const pool = [0, 4, 6];
  for (const d of devices.slice(0, 2)) d.reshuffle(1, pool);
  await settle();
  expect(devices[0]?.shufflingAt(1)).toBe(2);
  devices[2]?.reshuffle(1, pool);
  await settle();
  expect(devices.map((d) => d.shufflingAt(1))).toEqual([null, null, null]);
  expect(found).toEqual([]);
});
