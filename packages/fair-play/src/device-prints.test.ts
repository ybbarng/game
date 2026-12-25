/** 서로 다른 덱을 받은 정직한 사람은 짚지 않고, 같은 덱에서 틀린 증명을 낸 사람은 짚는다 */
import { describe, expect, it } from "vitest";

import type { FairWire } from "./device";
import { passWaits } from "./device-fixture";
import { isChain, named, room, SPLIT } from "./device-split-fixture";

type Keys = Extract<FairWire, { k: "keys" }>;
/** 2번이 나눠 받은 자리. 1번에게 넘긴다 */
const PASSED = 6;

describe("2번에게 넘겨받은 카드를 1번이 냈는데 열리지 않을 때", () => {
  /** `heard`로 받는 것을, `carried`로 1번이 2번 대신 낸 값을 바꾼다. 0번이 알린 것을 돌려준다 */
  async function played(
    heard: (message: FairWire, from: number, to: number) => FairWire,
    carried: (message: Keys) => Keys = (m) => m,
  ) {
    const { devices, found, begin, settle } = room(heard, {
      passedTo: (_deal, slot) => (slot === PASSED ? { from: 2, to: 1 } : null),
      rewrite: (message) =>
        message.k === "keys" && message.of === 2 ? carried(message) : message,
    });
    begin();
    await settle();
    devices[2].handover(1, [PASSED], 1);
    await settle();
    devices[1].reveal(1, [PASSED], "play");
    await settle();
    return found.filter(([device]) => device === 0);
  }
  const wrong = (message: Keys): Keys => ({
    ...message,
    keys: [[PASSED, "1"]],
  });

  it("마지막에 다시 잠근 덱이 0번과 다르면 1번을 짚지 않고 덱이 다르다고 알린다", async () => {
    const found = await played((message, from, to) =>
      from === 2 &&
      to === 0 &&
      message.k === "chain" &&
      isChain(message, "relock")
        ? {
            ...message,
            deck: message.deck.with(PASSED, message.deck[0] as string),
          }
        : message,
    );
    expect(found[0]).toEqual([0, SPLIT, null]);
    expect(named(found)).toEqual([]);
  });

  it("덱은 같고 함께 온 V만 0번과 달라도 1번을 짚지 않고 덱이 다르다고 알린다", async () => {
    let notCard = "";
    const found = await played((message, from, to) => {
      if (message.k !== "chain") return message;
      if (from === 0 && isChain(message, "shuffle"))
        notCard = message.deck[0] as string;
      if (from !== 2) return message;
      // 섞은 덱에 카드가 아닌 값이 있어, 모두가 같은 덱을 받았는데도 넘긴 카드가 열리지 않는다
      if (isChain(message, "shuffle"))
        return { ...message, deck: message.deck.with(PASSED, notCard) };
      return to === 0 ? { ...message, v: notCard } : message;
    });
    expect(found).toContainEqual([0, SPLIT, null]);
    // 섞은 덱을 바꾼 2번은 섞기 증명으로 짚인다
    expect(named(found)).toEqual([2]);
  });

  it("같은 덱을 받고 증명과 맞지 않는 값을 냈으면 1번을 짚는다", async () => {
    expect(named(await played((m) => m, wrong))).toEqual([1]);
  });
});

describe("섞기 증명 응답을 틀리게 낸 1번을 짚는다", () => {
  /** 예전 화면은 지문을 보내지 않는다 */
  const oldScreen = (message: FairWire): FairWire => {
    if (message.k === "chain") {
      const { in: _in, ...rest } = message;
      return rest;
    }
    if (message.k !== "sproof") return message;
    const { ncs: _ncs, ...rest } = message;
    return rest;
  };

  it.each<[string, (message: FairWire) => FairWire]>([
    ["새 화면", (m) => m],
    ["예전 화면", oldScreen],
  ])("%s", async (_name, screen) => {
    const net = room(undefined, {
      rewrite: (message, from) => {
        if (from !== 1) return message;
        return screen(
          message.k === "sproof" && message.answers
            ? { ...message, answers: [] }
            : message,
        );
      },
    });
    net.begin();
    await passWaits(net);
    const reason = "섞기 증명이 맞지 않아요(섞을 때 카드를 바꿨어요).";
    expect(net.found.toSorted(([a], [b]) => a - b)).toEqual([
      [0, reason, 1],
      [2, reason, 1],
    ]);
  });
});

it("방장이 전해 준 지문이 틀려도 덱이 다르다고 알리지 않는다", async () => {
  const { devices, found, begin, settle } = room();
  const late = devices[2];
  const { receive } = late;
  late.receive = (message, from, relayed) => {
    if (from === 1 && message.k === "chain")
      receive({ ...message, in: "1" }, from, true);
    receive(message, from, relayed);
  };
  begin();
  await settle();
  expect(found).toEqual([]);
});
