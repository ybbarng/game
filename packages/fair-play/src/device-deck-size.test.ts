/** 섞은 덱의 장수가 정해진 것과 다를 때 */
import { describe, expect, it } from "vitest";

import type { FairWire } from "./device";
import { passWaits, TEST_DECK, TEST_OWNERS } from "./device-fixture";
import { IDS, isChain, named, room, SPLIT } from "./device-split-fixture";

const SIZE = "섞은 덱의 장수가 정해진 것과 달라요.";
type Chain = Extract<FairWire, { k: "chain" }>;

/** 덱 장수를 바꾼다 */
const resized = (message: Chain, extra: number): Chain => ({
  ...message,
  deck:
    extra < 0
      ? message.deck.slice(-extra)
      : [...message.deck, ...Array(extra).fill(message.deck[0] as string)],
});

describe("1번이 직접 보낸 섞은 덱의 장수가 다르면 받은 사람이 1번을 짚는다", () => {
  it.each([
    ["처음 섞기에서 한 장 짧을 때", "shuffle", -1],
    ["처음 섞기에서 한 장 길 때", "shuffle", 1],
    ["다시 나누기에서 한 장 길 때", "poolShuffle", 1],
  ] as const)("%s", async (_, stage, extra) => {
    const { devices, found, begin, settle } = room((m, from) =>
      from === 1 && m.k === "chain" && isChain(m, stage)
        ? resized(m, extra)
        : m,
    );
    begin();
    await settle();
    if (stage === "poolShuffle") {
      for (const d of devices) d.reshuffle(1, [0, 4, 6]);
      await settle();
    }
    expect(found.filter(([, reason]) => reason === SIZE)).toEqual([
      [0, SIZE, 1],
      [2, SIZE, 1],
    ]);
    expect(named(found)).toEqual([1]);
  });
});

it("다시 섞을 자리의 수를 서로 다르게 들었으면 아무도 짚지 않고 덱이 다르다고 알린다", async () => {
  const { devices, found, begin, settle } = room();
  begin();
  await settle();
  for (const d of devices) d.reshuffle(1, d.id === 2 ? [0, 4] : [0, 4, 6]);
  await settle();
  expect(found.map(([, reason]) => reason)).toContain(SPLIT);
  expect(named(found)).toEqual([]);
});

it("다시 나누기에서 1번의 덱이 앞사람 덱보다 먼저 와도 장수가 다르면 1번이 짚인다", async () => {
  const { devices, found, begin, settle } = room((m, from) =>
    from === 1 && m.k === "chain" && isChain(m, "poolShuffle")
      ? resized(m, 1)
      : m,
  );
  const late = devices[2];
  const receive = late.receive.bind(late);
  let held: Chain | null = null;
  late.receive = (message, from, relayed) => {
    if (
      from === 0 &&
      message.k === "chain" &&
      isChain(message, "poolShuffle")
    ) {
      held = message;
      return;
    }
    receive(message, from, relayed);
    if (held && from === 1 && message.k === "chain") {
      const first = held;
      held = null;
      receive(first, 0, relayed);
    }
  };
  begin();
  await settle();
  for (const d of devices) d.reshuffle(1, [0, 4, 6]);
  await settle();
  expect(named(found)).toEqual([1]);
  // 앞 덱을 늦게 받은 2번도 이름 없이 멈추지 않고 1번을 짚는다
  const fromLate = found.filter(([device]) => device === 2);
  expect(new Set(fromLate.map(([, , culprit]) => culprit))).toEqual(
    new Set([1]),
  );
});

it("판을 시작하기 전에 맡는 섞은 덱은 가장 큰 덱보다 넉넉한 장수까지이고, 쓰는 사슬 번호만이다", () => {
  const { devices } = room();
  const chain = (length: number, round: number): Chain => ({
    t: "fp",
    k: "chain",
    deal: 1,
    round,
    stage: "shuffle",
    index: 0,
    deck: Array(length).fill("ab"),
  });
  for (const m of [chain(128, 0), chain(129, 0), chain(3, 7)])
    devices[2].receive(m, 0);
  const early = (devices[2] as unknown as { early: { message: Chain }[] })
    .early;
  expect(early.map((e) => e.message.deck.length)).toEqual([128]);
});

it("지난 판 다섯의 메시지를 먼저 다시 받은 기기도 여섯째 판을 이어 간다", async () => {
  const net = room();
  const { devices, found } = net;
  const [first, second, late] = devices;
  for (let deal = 1; deal <= 5; deal++)
    for (const from of [0, 1])
      late.receive(
        {
          t: "fp",
          k: "chain",
          deal,
          round: 0,
          stage: "shuffle",
          index: from,
          deck: TEST_DECK.map(() => "ab"),
        },
        from,
        true,
      );
  for (const d of [first, second]) {
    d.start(6, IDS, TEST_DECK);
    d.assign(6, TEST_OWNERS);
  }
  await net.settle();
  late.start(6, IDS, TEST_DECK);
  late.assign(6, TEST_OWNERS);
  await passWaits(net);
  expect(found).toEqual([]);
  expect(late.ledger(6)?.deck).toHaveLength(TEST_DECK.length);
  expect(late.ledger(6)?.deck).toEqual(first.ledger(6)?.deck);
});

it("방장이 전해 준 덱의 장수가 다르면 짚지 않고 쓰지 않으며, 본인에게 받은 덱으로 이어 간다", async () => {
  const { devices, found, begin, settle } = room();
  const second = devices[2];
  const receive = second.receive.bind(second);
  second.receive = (message, from, relayed) => {
    if (!relayed && from === 1 && message.k === "chain")
      receive(resized(message, 1), 1, true);
    receive(message, from, relayed);
  };
  begin();
  await settle();
  expect(found).toEqual([]);
  expect(second.ledger(1)?.deck).toHaveLength(
    devices[0].ledger(1)?.deck.length ?? -1,
  );
});
