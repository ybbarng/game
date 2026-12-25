/** 같은 것을 전해 받고 본인에게도 받았을 때, 지문을 견주는 사이 섞기 증명 확인이 먼저 끝난다 */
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

type Found = [reason: string, culprit: number | null];
type Compare = (...args: unknown[]) => Promise<void>;
interface Inside {
  checking: Promise<void>;
  compareInputs: Compare;
  compareNonces: Compare;
}

/** 이제부터 이 기기는 하던 섞기 증명 확인이 끝난 뒤에야 지문을 견준다. `only`에 맞는 것만 늦춘다 */
function compareLate(
  device: FairDevice,
  which: "compareInputs" | "compareNonces",
  only: (...args: unknown[]) => boolean = () => true,
): void {
  const inside = device as unknown as Inside;
  const compare = inside[which].bind(device);
  inside[which] = async (...args) => {
    if (only(...args)) {
      await inside.checking;
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
    return compare(...args);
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

it("섞은 덱의 지문을 견주는 사이 증명 확인이 끝나도, 그 덱을 보낸 정직한 기기를 짚지 않는다", async () => {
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
    compareLate(device, "compareInputs");
    receive(direct, from);
  });
  expect(found.map(([, culprit]) => culprit)).not.toContain(2);
  expect(found).toContainEqual([SPLIT, null]);
});

it("증명 응답의 지문을 견주는 사이 증명 확인이 끝나도, 그 응답을 보낸 정직한 기기를 짚지 않는다", async () => {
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
  const found = await dealWith(4, 2, heard, (device, receive) => {
    // 3번의 응답도 1번 것과 어긋난다. 그것까지 늦추면 어느 쪽이 먼저 오는지에 따라 결과가 달라진다.
    compareLate(device, "compareNonces", (_ctx, state, from) => {
      const { ncs } = state as { ncs: Map<number, string> };
      return from === 1 && ncs.has(1);
    });
    return (m, from) => {
      if (from === 1 && m.k === "sproof" && m.answers) receive(m, from, true);
      receive(m, from);
    };
  });
  expect(found.map(([, culprit]) => culprit)).not.toContain(1);
  expect(found).toContainEqual([SPLIT, null]);
});
