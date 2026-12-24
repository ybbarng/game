/** 남의 카드를 여는 값은 그 카드를 넘겨받은 사람이 낸 것만 받고, 본인이 낸 값이 먼저다 */
import { describe, expect, it } from "vitest";

import type { FairDevice, FairWire } from "./device";
import {
  TEST_DECK as DECK,
  network,
  TEST_OWNERS as OWNERS,
} from "./device-fixture";

const IDS = [0, 1, 2];
/** 1번이 나눠 받은 자리 */
const SLOT = 4;

/** `from`번이 1번의 여는 값이라며 낸 것 */
const keyOfFirst = (from: number): FairWire => ({
  t: "fp",
  k: "keys",
  deal: 1,
  from,
  of: 1,
  reason: "play",
  keys: [[SLOT, "1"]],
});

/** 세 기기가 한 판을 나눈 뒤. `passed`면 1번이 `SLOT`을 2번에게 넘기는 판이다 */
async function dealt(passed: boolean) {
  const net = network(
    IDS,
    passed
      ? {
          passedTo: (_deal, slot) =>
            slot === SLOT ? { from: 1, to: 2 } : null,
        }
      : {},
  );
  /** 알림마다 짚은 기기 */
  const named: (number | null)[] = [];
  for (const d of net.devices) {
    d.on("problem", (_deal, _reason, culprit) => named.push(culprit));
    d.start(1, IDS, DECK);
    d.assign(1, OWNERS);
  }
  await net.settle();
  const [host, owner, other] = net.devices as [
    FairDevice,
    FairDevice,
    FairDevice,
  ];
  return { ...net, host, owner, other, named };
}

describe("카드를 넘기지 않는 판", () => {
  it("다른 사람이 낸 여는 값은 받지 않고, 카드 주인이 내면 그 카드가 열린다", async () => {
    const { host, owner, named, settle } = await dealt(false);
    host.receive(keyOfFirst(2), 2);
    await settle();
    expect(host.missingKeys(1, SLOT)).toContain(1);

    owner.reveal(1, [SLOT], "play");
    await settle();
    expect(host.open(1, SLOT)).toBe(owner.myCards(1).get(SLOT));
    expect(named).toEqual([]);
  });

  it("카드를 넘긴다는 말을 받아도 자리 주인이 바뀌지 않는다", async () => {
    const { other, settle } = await dealt(false);
    other.receive(
      { t: "fp", k: "handover", deal: 1, from: 1, to: 2, keys: [[SLOT, "1"]] },
      1,
    );
    await settle();
    expect(other.ownerOf(1, SLOT)).toBe(1);
  });
});

describe("1번이 2번에게 카드를 넘기는 판", () => {
  it("2번이 낸 값과 1번이 낸 값이 다르면, 1번의 값으로 열고 1번을 짚지 않는다", async () => {
    const { host, owner, named, settle } = await dealt(true);
    host.receive(keyOfFirst(2), 2);
    await settle();
    expect(host.missingKeys(1, SLOT)).not.toContain(1);

    owner.reveal(1, [SLOT], "play");
    await settle();
    expect(host.open(1, SLOT)).toBe(owner.myCards(1).get(SLOT));
    expect(named).not.toContain(1);
  });

  it("1번이 먼저 냈으면, 2번이 다른 값을 내도 1번의 값을 그대로 쓰고 아무도 짚지 않는다", async () => {
    const { host, owner, named, settle } = await dealt(true);
    owner.reveal(1, [SLOT], "play");
    await settle();
    host.receive(keyOfFirst(2), 2);
    await settle();
    expect(host.open(1, SLOT)).toBe(owner.myCards(1).get(SLOT));
    expect(named).toEqual([]);
  });

  it("카드를 받지 않은 사람이 낸 값은 받지 않는다", async () => {
    const { other, settle } = await dealt(true);
    other.receive(keyOfFirst(0), 0);
    await settle();
    expect(other.missingKeys(1, SLOT)).toContain(1);
  });
});
