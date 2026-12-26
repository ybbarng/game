/** 섞은 덱의 장수가 정해진 것과 다를 때 */
import { describe, expect, it } from "vitest";

import type { FairWire } from "./device";
import { isChain, named, room } from "./device-split-fixture";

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

describe("판을 시작하기 전에 먼저 온 섞은 덱을 맡아 두는 양", () => {
  const chain = (deal: number, length = 3, round = 0): Chain => ({
    t: "fp",
    k: "chain",
    deal,
    round,
    stage: "shuffle",
    index: 0,
    deck: Array(length).fill("ab"),
  });
  /** 아직 아무 판도 시작하지 않은 2번 기기에 보내고, 맡아 둔 수를 센다 */
  function held(messages: Chain[]): number {
    const { devices } = room();
    for (const m of messages) devices[2].receive(m, 0);
    return (devices[2] as unknown as { early: unknown[] }).early.length;
  }

  it("같은 사람이 같은 단계에 보낸 것은 하나만 맡는다", () => {
    expect(held([chain(1), chain(1), chain(1)])).toBe(1);
  });

  it("맡는 판은 넷까지다", () => {
    expect(held([1, 2, 3, 4, 5, 6].map((deal) => chain(deal)))).toBe(4);
  });

  it("가장 큰 덱보다 훨씬 긴 덱과 쓰지 않는 사슬 번호는 맡지 않는다", () => {
    expect(held([chain(1, 200), chain(1, 3, 7)])).toBe(0);
  });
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
