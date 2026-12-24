/** 틀린 것이 나왔을 때 이름을 말하는 것은 그 판단에 쓴 것을 모두 본인에게 직접 받은 때다 */
import { expect, it } from "vitest";

import type { FairDevice, FairWire } from "./device";
import {
  TEST_DECK as DECK,
  network,
  TEST_OWNERS as OWNERS,
} from "./device-fixture";

const IDS = [0, 1, 2];
const NOT_NUMBER = "덱 값이 숫자가 아니에요.";

type Found = [device: number, reason: string, culprit: number | null];

const isChain = (message: FairWire, stage: string) =>
  message.k === "chain" && message.stage === stage;

/** 1번이 보낸 것 가운데 `relayed`가 고른 것을 2번은 방장에게 전해 받는다. `twice`면 본인에게도 받는다 */
function relayTo(
  device: FairDevice,
  relayed: (message: FairWire) => boolean,
  twice = false,
): void {
  const receive = device.receive.bind(device);
  device.receive = (message, from, again) => {
    // 시작하며 맡아 둔 것을 다시 넣는 것은 기기가 정한 대로 둔다
    if (again !== undefined) {
      receive(message, from, again);
      return;
    }
    const told = from === 1 && relayed(message);
    if (told) receive(message, from, true);
    if (!told || twice) receive(message, from);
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
  relayTo(late, (message) => isChain(message, "shuffle"));
  begin(host, found);
  begin(sender, found);
  await settle();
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
