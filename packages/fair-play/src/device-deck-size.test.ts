/** 받는 섞은 덱의 크기 */
import { expect, it } from "vitest";

import type { FairWire } from "./device";
import { passWaits, TEST_DECK, TEST_OWNERS } from "./device-fixture";
import { IDS, isChain, named, room } from "./device-split-fixture";

const LONG = "섞은 덱의 카드가 너무 많아요.";
type Chain = Extract<FairWire, { k: "chain" }>;

/** 덱을 200장 넘게 늘린다 */
const lengthened = (message: Chain): Chain => ({
  ...message,
  deck: [...message.deck, ...Array(200).fill(message.deck[0] as string)],
});

const shortened = (message: Chain): Chain => ({
  ...message,
  deck: message.deck.slice(1),
});
const oneMore = (message: Chain): Chain => ({
  ...message,
  deck: [...message.deck, message.deck[0] as string],
});

it.each(["shuffle", "relock"])(
  "1번이 직접 보낸 섞은 덱(%s)이 너무 길면 받은 두 사람이 1번만 짚는다",
  async (stage) => {
    const { found, begin, settle } = room((m, from) =>
      from === 1 && m.k === "chain" && isChain(m, stage) ? lengthened(m) : m,
    );
    begin();
    await settle();
    expect(found.filter(([, reason]) => reason === LONG)).toEqual([
      [0, LONG, 1],
      [2, LONG, 1],
    ]);
    expect(named(found)).toEqual([1]);
  },
);

it.each([
  ["처음 섞기에서 한 장 짧으면", "shuffle", shortened],
  ["다시 나누기에서 한 장 길면", "poolShuffle", oneMore],
])(
  "1번이 직접 보낸 섞은 덱이 %s 받은 두 사람이 1번만 짚는다",
  async (_, stage, changed) => {
    const { devices, found, begin, settle } = room((m, from) =>
      from === 1 && m.k === "chain" && isChain(m, stage) ? changed(m) : m,
    );
    begin();
    await settle();
    if (stage === "poolShuffle") {
      for (const d of devices) d.reshuffle(1, [0, 4, 6]);
      await settle();
    }
    const naming = found.filter(([, , culprit]) => culprit !== null);
    expect(new Set(naming.map(([device]) => device))).toEqual(new Set([0, 2]));
    expect(named(found)).toEqual([1]);
  },
);

it("방장이 전해 준 덱이 너무 길면 짚지 않고 쓰지 않으며, 본인에게 받은 덱으로 이어 간다", async () => {
  const { devices, found, begin, settle } = room();
  const second = devices[2];
  const receive = second.receive.bind(second);
  second.receive = (message, from, relayed) => {
    if (!relayed && from === 1 && message.k === "chain")
      receive(lengthened(message), 1, true);
    receive(message, from, relayed);
  };
  begin();
  await settle();
  expect(found).toEqual([]);
  expect(second.ledger(1)?.deck).toHaveLength(TEST_DECK.length);
  expect(second.ledger(1)?.deck).toEqual(devices[0].ledger(1)?.deck);
});

it("판을 시작하기 전에 맡는 섞은 덱은 128장까지이고, 쓰는 사슬 번호만이다", () => {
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
