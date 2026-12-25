/** `wholeDeals`: 섞은 덱, 모두의 열쇠, 다른 기기의 섞기 증명을 빠짐없이 가진 판만 말한다 */
import { expect, it } from "vitest";

import type { FairWire } from "./device";
import {
  TEST_DECK as DECK,
  network,
  TEST_OWNERS as OWNERS,
  passWaits,
} from "./device-fixture";

const IDS = [0, 1, 2];

/** 한 판을 나누고 `open`이면 모든 카드를 연 뒤, 0번 기기가 빠짐없이 가졌다고 말하는 판. `lost`는 0번에게만 닿지 않은 메시지 */
async function wholeAfter(
  open: boolean,
  lost: (message: FairWire, from: number) => boolean = () => false,
) {
  const net = network(IDS, {
    miss: (message, from, to) => to === 0 && lost(message, from),
  });
  for (const d of net.devices) {
    d.start(1, IDS, DECK);
    d.assign(1, OWNERS);
  }
  await passWaits(net);
  if (open) for (const d of net.devices) d.revealAll(1);
  await passWaits(net);
  return net.devices[0]?.wholeDeals();
}

it("모두 열고 증명까지 받은 판은 빠짐없이 가졌다", async () => {
  expect(await wholeAfter(true)).toEqual([1]);
});

it.each<[string, boolean, (message: FairWire, from: number) => boolean]>([
  ["아직 손패를 열지 않은 판", false, () => false],
  [
    "섞은 덱 하나가 오지 않은 판",
    true,
    (m, from) => from === 2 && m.k === "chain",
  ],
  [
    "섞기 증명의 약속이 오지 않은 판",
    true,
    (m, from) => from === 2 && m.k === "sproof" && m.commit !== undefined,
  ],
  [
    "섞기 증명의 nonce가 오지 않은 판",
    true,
    (m, from) => from === 2 && m.k === "sproof" && m.nonce !== undefined,
  ],
  [
    "섞기 증명의 답이 오지 않은 판",
    true,
    (m, from) => from === 2 && m.k === "sproof" && m.answers !== undefined,
  ],
])("%s은 빠짐없이 가졌다고 하지 않는다", async (_, open, lost) => {
  expect(await wholeAfter(open, lost)).toEqual([]);
});
