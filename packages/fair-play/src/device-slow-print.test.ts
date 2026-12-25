/** 같은 것을 전해 받고 본인에게도 받았을 때, 지문을 견주는 사이 섞기 증명 확인이 먼저 끝나도 아무도 짚지 않는다 */
declare function setTimeout(callback: () => void, ms: number): unknown;

import { expect, it } from "vitest";

import type { FairDevice, FairWire } from "./device";
import {
  TEST_DECK as DECK,
  network,
  TEST_OWNERS as OWNERS,
  passWaits,
} from "./device-fixture";
import { isChain, SPLIT } from "./device-split-fixture";
import { nonceCommit } from "./shuffle-proof";

type Print = "chainPrint" | "noncesPrint";
type Found = [reason: string, culprit: number | null];

/** 이제부터 이 기기의 지문 계산은 하던 섞기 증명 확인이 끝난 뒤에야 끝난다 */
function slowPrint(device: FairDevice, print: Print): void {
  const inside = device as unknown as Record<
    Print,
    (...args: unknown[]) => Promise<string>
  > & { checking: Promise<void> };
  const compute = inside[print].bind(device);
  inside[print] = async (...args) => {
    const digest = await compute(...args);
    await inside.checking;
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    return digest;
  };
}

/** `heard`로 `to`번이 `from`번에게 받는 것을 바꾸고 한 판을 나눈다. `watcher`번이 알린 것을 돌려준다 */
async function dealWith(
  count: number,
  watcher: number,
  heard: (message: FairWire, from: number, to: number) => FairWire,
  receiveSlowly: (
    device: FairDevice,
    receive: FairDevice["receive"],
  ) => FairDevice["receive"],
): Promise<Found[]> {
  const ids = Array.from({ length: count }, (_, id) => id);
  const owners = new Map(OWNERS).set(7, count - 1);
  const net = network(ids);
  const found: Found[] = [];
  for (const d of net.devices) {
    const receive = d.receive.bind(d);
    const receiveHere = d.id === watcher ? receiveSlowly(d, receive) : receive;
    d.receive = (message, from, relayed) =>
      receiveHere(heard(message, from, d.id), from, relayed);
    if (d.id === watcher)
      d.on("problem", (_deal, reason, culprit) =>
        found.push([reason, culprit]),
      );
    d.start(1, ids, DECK);
    d.assign(1, owners);
  }
  await passWaits(net);
  return found;
}

it("섞은 덱", async () => {
  // 2번은 1번의 덱을 다르게 받아, 2번의 증명이 1번에게는 맞지 않는다.
  const heard = (message: FairWire, from: number, to: number) => {
    if (from !== 1 || to !== 2 || message.k !== "chain") return message;
    if (message.stage !== "shuffle") return message;
    const [first, second, ...rest] = message.deck as [string, string];
    return { ...message, deck: [second, first, ...rest] };
  };
  let direct: FairWire | null = null;
  const found = await dealWith(3, 1, heard, (device, receive) => (m, from) => {
    if (from === 2 && isChain(m, "shuffle")) {
      direct = m;
      return receive(m, from, true);
    }
    receive(m, from);
    if (from !== 2 || m.k !== "sproof" || !m.answers || !direct) return;
    slowPrint(device, "chainPrint");
    receive(direct, from);
  });
  expect(found.map(([, culprit]) => culprit)).not.toContain(2);
  expect(found).toContainEqual([SPLIT, null]);
});

it("섞기 증명의 응답", async () => {
  // 1번은 3번이 도전값을 정하려고 낸 값을 다르게 받아, 1번의 응답이 2번에게는 맞지 않는다.
  const nc = await nonceCommit("ab");
  const heard = (message: FairWire, from: number, to: number): FairWire => {
    if (from !== 3 || to !== 1) return message;
    if (message.k === "chain" && message.stage === "shuffle")
      return { ...message, nc };
    return message.k === "sproof" && message.nonce
      ? { ...message, nonce: "ab" }
      : message;
  };
  const found = await dealWith(4, 2, heard, (device, receive) => (m, from) => {
    if (from === 1 && m.k === "sproof" && m.answers) {
      slowPrint(device, "noncesPrint");
      receive(m, from, true);
    }
    receive(m, from);
  });
  expect(found.map(([, culprit]) => culprit)).not.toContain(1);
  expect(found).toContainEqual([SPLIT, null]);
});
