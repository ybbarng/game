/** 남의 카드를 여는 값은 그 카드를 넘겨받을 수 있는 사람이 낸 것만 받고, 본인이 낸 값과 다르면 증명이 맞는 쪽을 쓴다 */
import { describe, expect, it } from "vitest";

import type { FairDevice, FairWire } from "./device";
import {
  TEST_DECK as DECK,
  network,
  TEST_OWNERS as OWNERS,
  passWaits,
} from "./device-fixture";

const IDS = [0, 1, 2];
/** 1번이 나눠 받은 자리 */
const SLOT = 4;
const DIFFERENT = `자리 ${SLOT}의 카드를 여는 값을 앞서 낸 것과 다르게 냈어요.`;

type Keys = Extract<FairWire, { k: "keys" }>;
type Handover = Extract<FairWire, { k: "handover" }>;

/** `from`번이 1번의 것이라며 낸, 맞지 않는 여는 값 */
const wrongKeyOfFirst = (from: number): Keys => ({
  t: "fp",
  k: "keys",
  deal: 1,
  from,
  ...(from === 1 ? {} : { of: 1 }),
  reason: "play",
  keys: [[SLOT, "1"]],
});

/** 증명의 z를 바꿔 틀리게 한다 */
const spoil = <P extends { z: string }>(proof: P): P => ({ ...proof, z: "1" });

/** 세 기기가 한 판을 나눈 뒤. `passed`면 1번이 `SLOT`을 2번에게 넘기는 판이다 */
async function dealt(
  passed: boolean,
  rewrite: (message: FairWire, from: number) => FairWire = (m) => m,
) {
  const net = network(IDS, {
    rewrite,
    ...(passed
      ? {
          passedTo: (_deal: number, slot: number) =>
            slot === SLOT ? { from: 1, to: 2 } : null,
        }
      : {}),
  });
  const problems: [device: number, reason: string, culprit: number | null][] =
    [];
  for (const d of net.devices) {
    d.on("problem", (_deal, reason, culprit) =>
      problems.push([d.id, reason, culprit]),
    );
    d.start(1, IDS, DECK);
    d.assign(1, OWNERS);
  }
  await net.settle();
  const [host, owner, other] = net.devices as [
    FairDevice,
    FairDevice,
    FairDevice,
  ];
  const card = owner.myCards(1).get(SLOT);
  /** 1번이 카드를 넘기고 2번이 그 카드를 낸다 */
  const passAndPlay = async () => {
    owner.handover(1, [SLOT], 2);
    await net.settle();
    other.reveal(1, [SLOT], "play");
    await net.settle();
  };
  return { ...net, host, owner, other, card, problems, passAndPlay };
}

describe("카드를 넘기지 않는 판", () => {
  it("다른 사람이 낸 여는 값은 받지 않고, 카드 주인이 내면 그 카드가 열린다", async () => {
    const { host, owner, card, problems, settle } = await dealt(false);
    host.receive(wrongKeyOfFirst(2), 2);
    await settle();
    expect(host.missingKeys(1, SLOT)).toEqual([1]);

    owner.reveal(1, [SLOT], "play");
    await settle();
    expect(host.open(1, SLOT)).toBe(card);
    expect(problems).toEqual([]);
  });

  it("카드를 넘긴다는 메시지를 받아도 자리 주인이 바뀌지 않는다", async () => {
    const { owner, other, settle } = await dealt(false);
    owner.handover(1, [SLOT], 2);
    await settle();
    expect(other.ownerOf(1, SLOT)).toBe(1);
  });
});

describe("1번이 2번에게 카드를 넘기는 판", () => {
  it("넘겨받은 카드를 내면 그 카드가 열리고, 판 끝에 넘겨준 사람이 같은 값을 내도 아무도 짚지 않는다", async () => {
    const room = await dealt(true);
    await room.passAndPlay();
    expect(room.host.open(1, SLOT)).toBe(room.card);

    for (const d of room.devices) d.revealAll(1);
    await passWaits(room);
    expect(room.host.openAll(1)?.size).toBe(DECK.length);
    expect(room.problems).toEqual([]);
  });

  it("카드를 넘겨받을 수 없는 사람이 낸 값은 받지 않는다", async () => {
    const { other, settle } = await dealt(true);
    other.receive(wrongKeyOfFirst(0), 0);
    await settle();
    expect(other.missingKeys(1, SLOT)).toContain(1);
  });

  it("2번이 낸 값으로 열리지 않으면, 1번이 증명과 함께 낸 값으로 연다", async () => {
    const { host, owner, card, problems, settle } = await dealt(true);
    host.receive(wrongKeyOfFirst(2), 2);
    await settle();
    expect(host.open(1, SLOT)).toBeNull();
    // 이미 대신 낸 값이 있어, 1번이 안 냈다고 말하지 않는다
    expect(host.lackingShown(1)).toEqual([]);

    owner.reveal(1, [SLOT], "play");
    await settle();
    expect(host.open(1, SLOT)).toBe(card);
    expect(problems).toEqual([]);
  });

  it("방장이 전해 준 1번의 값으로 열리지 않으면, 2번이 대신 낸 값으로 연다", async () => {
    const { host, card, problems, passAndPlay, settle } = await dealt(true);
    host.receive(wrongKeyOfFirst(1), 1, true);
    await passAndPlay();
    await settle();
    expect(host.open(1, SLOT)).toBe(card);
    expect(problems.filter(([, , culprit]) => culprit !== null)).toEqual([]);
  });

  it("넘겨받은 카드의 값이 2번의 제 값보다 먼저 왔으면, 1번이 아니라 2번을 기다린다", async () => {
    let own: FairWire | undefined;
    const { host, other, passAndPlay, settle } = await dealt(
      true,
      (message, from) => {
        if (from !== 2 || message.k !== "keys" || message.of !== undefined)
          return message;
        if (message.reason === "play") own = message;
        const keys = message.keys.filter(([slot]) => slot !== SLOT);
        return { ...message, keys, proofs: [] };
      },
    );
    await passAndPlay();
    expect(host.open(1, SLOT)).toBeNull();
    expect(host.lackingShown(1)).toEqual([2]);

    host.receive(own as FairWire, 2);
    await settle();
    const card = other.myCards(1).get(SLOT);
    expect(card).toBeDefined();
    expect(host.open(1, SLOT)).toBe(card);
    expect(host.lackingShown(1)).toEqual([]);
  });

  /**
   * 0번이 나눠 준 카드의 값을 가장 늦게 내는 판. 그 전에 2번이 카드를 내고(`proven`이 아니면 증명 없이), `receive`가 0번이 받는
   * 것을 그 바로 앞이나 뒤(`when`)에 더한다. `lost`면 2번이 대신 낸 값은 0번에게 닿지 않는다
   */
  async function hostGrantsLast(
    receive: (host: FairDevice, right: Keys) => void,
    {
      when,
      lost = false,
      proven = false,
    }: { when: "before" | "after"; lost?: boolean; proven?: boolean },
  ) {
    let right: Keys | undefined;
    const problems: [reason: string, culprit: number | null][] = [];
    const net = network(IDS, {
      passedTo: (_deal, slot) => (slot === SLOT ? { from: 1, to: 2 } : null),
      rewrite: (message) => {
        if (message.k !== "keys" || message.of !== 1) return message;
        const { proofs: _, ...bare } = message;
        right = bare;
        return proven ? message : bare;
      },
      miss: (message, _from, to) =>
        lost && to === 0 && message.k === "keys" && message.of === 1,
    });
    const [host, owner, other] = net.devices as [
      FairDevice,
      FairDevice,
      FairDevice,
    ];
    host.on("problem", (_deal, reason, culprit) =>
      problems.push([reason, culprit]),
    );
    for (const d of net.devices) d.start(1, IDS, DECK);
    for (const d of [owner, other]) d.assign(1, OWNERS);
    await net.settle();
    owner.handover(1, [SLOT], 2);
    await net.settle();
    if (when === "before") receive(host, wrongKeyOfFirst(1));
    other.reveal(1, [SLOT], "play");
    await net.settle();
    if (when === "after") receive(host, right as Keys);
    await net.settle();
    host.assign(1, OWNERS);
    await net.settle();
    const card = other.myCards(1).get(SLOT);
    expect(card).toBeDefined();
    return {
      host,
      opened: host.open(1, SLOT),
      card,
      problems,
      settle: net.settle,
    };
  }

  it("나눠 준 카드의 값을 가장 늦게 내는 기기도, 먼저 받아 둔 대신 낸 값으로 카드를 연다", async () => {
    const { opened, card } = await hostGrantsLast(() => {}, { when: "before" });
    expect(opened).toBe(card);
  });

  it("방장이 전해 준 1번의 값이 틀리면, 카드를 열 때 받아 둔 대신 낸 값으로 연다", async () => {
    const { opened, card } = await hostGrantsLast(
      (host, wrong) => host.receive(wrong, 1, true),
      { when: "before" },
    );
    expect(opened).toBe(card);
  });

  it("방장이 전해 준 1번의 값이 맞으면, 2번이 대신 낸 틀린 값으로 바꾸지 않는다", async () => {
    const { opened, card } = await hostGrantsLast(
      (host, { of: _, ...right }) => {
        host.receive({ ...right, from: 1 }, 1, true);
        host.receive(wrongKeyOfFirst(2), 2);
      },
      { when: "after", lost: true },
    );
    expect(opened).toBe(card);
  });

  it("2번에게 직접 받은 값은 방장이 전해 준 「2번이 대신 낸 값」으로 바꾸지 않는다", async () => {
    const { opened, card } = await hostGrantsLast(
      (host) => host.receive(wrongKeyOfFirst(2), 2, true),
      { when: "after" },
    );
    expect(opened).toBe(card);
  });

  it("2번이 증명과 함께 낸 값을 받아 둔 동안 1번이 다른 값을 내면, 2번의 값으로 열고 1번을 짚는다", async () => {
    const { opened, card, problems } = await hostGrantsLast(
      (host) => host.receive(wrongKeyOfFirst(1), 1),
      { when: "after", proven: true },
    );
    expect(opened).toBe(card);
    expect(problems).toEqual([[DIFFERENT, 1]]);
  });

  it("1번이 증명 없이 같은 값을 내도 2번이 함께 보낸 증명을 남겨, 1번이 나중에 다른 값을 내면 짚는다", async () => {
    const { host, opened, card, problems, settle } = await hostGrantsLast(
      (host, { of: _, ...right }) =>
        host.receive({ ...right, from: 1 }, 1, true),
      { when: "after", proven: true },
    );
    expect(opened).toBe(card);
    host.receive(wrongKeyOfFirst(1), 1);
    await settle();
    expect(host.open(1, SLOT)).toBe(card);
    expect(problems).toEqual([[DIFFERENT, 1]]);
  });

  it("역원이 없는 값을 대신 내도, 1번이 낸 값으로 연다", async () => {
    const { host, owner, card, problems, settle } = await dealt(true);
    host.receive({ ...wrongKeyOfFirst(2), keys: [[SLOT, "0"]] }, 2);
    owner.reveal(1, [SLOT], "play");
    await settle();
    expect(host.open(1, SLOT)).toBe(card);
    expect(problems).toEqual([]);
  });

  it("1번이 증명과 함께 먼저 냈으면, 2번이 다른 값을 내도 그대로 두고 아무도 짚지 않는다", async () => {
    const { host, owner, card, problems, settle } = await dealt(true);
    owner.reveal(1, [SLOT], "play");
    await settle();
    host.receive(wrongKeyOfFirst(2), 2);
    await settle();
    expect(host.open(1, SLOT)).toBe(card);
    expect(problems).toEqual([]);
  });

  it("2번이 증명과 함께 대신 낸 뒤 1번이 다른 값을 내면, 카드는 열린 채로 1번을 짚는다", async () => {
    const { host, card, problems, passAndPlay, settle } = await dealt(true);
    await passAndPlay();
    host.receive(wrongKeyOfFirst(1), 1);
    await settle();
    expect(host.open(1, SLOT)).toBe(card);
    expect(problems).toEqual([[0, DIFFERENT, 1]]);
  });

  it("대신 낸 값의 증명이 틀려도 카드가 열렸으면, 1번이 증명 없이 낸 다른 값으로 바꾸지 않고 아무도 짚지 않는다", async () => {
    // 2번은 넘겨받은 증명을 확인하지 않는 예전 화면이다
    const room = await dealt(true, (message, from) =>
      from === 2 && message.k === "keys" && message.of === 1
        ? {
            ...message,
            proofs: (message.proofs ?? []).map((p) => ({
              ...p,
              proof: spoil(p.proof),
            })),
          }
        : message,
    );
    await room.passAndPlay();
    room.host.receive(wrongKeyOfFirst(1), 1);
    await room.settle();
    expect(room.host.open(1, SLOT)).toBe(room.card);
    expect(room.problems).toEqual([]);
  });

  it("1번이 먼저 다른 값을 냈으면, 2번이 증명과 함께 대신 낸 값으로 열고 1번을 짚는다", async () => {
    const { host, card, problems, passAndPlay, settle } = await dealt(true);
    host.receive(wrongKeyOfFirst(1), 1);
    await settle();
    expect(host.open(1, SLOT)).toBeNull();
    await passAndPlay();
    expect(host.open(1, SLOT)).toBe(card);
    // 1번의 값에는 증명이 없어, 카드가 열리지 않았을 때는 누구라고 말하지 못한다
    expect(problems).toEqual([
      [0, expect.stringContaining("확인하는 중"), null],
      [0, expect.stringContaining("누가 했는지 가리지 못했어요."), null],
      [0, DIFFERENT, 1],
    ]);
  });

  it("방장이 전해 준 「2번이 대신 낸 값」은 2번이 직접 낸 값으로 바꾼다", async () => {
    const { host, card, passAndPlay, settle } = await dealt(true);
    host.receive(wrongKeyOfFirst(2), 2, true);
    await settle();
    expect(host.open(1, SLOT)).toBeNull();
    await passAndPlay();
    expect(host.open(1, SLOT)).toBe(card);
  });

  it("1번이 앞서 준 것과 다른 값을 다시 주면, 받은 2번이 그때 1번을 짚고 카드는 그대로 쓴다", async () => {
    const { owner, other, card, problems, settle } = await dealt(
      true,
      (message) =>
        message.k === "handover" && message.proofs
          ? { ...message, keys: [[SLOT, "1"]] }
          : message,
    );
    owner.handover(1, [SLOT], 2);
    await settle();
    expect(problems).toEqual([
      [2, DIFFERENT.replace("냈어요", "줬어요").replace("낸 것", "준 것"), 1],
    ]);
    expect(other.myCards(1).get(SLOT)).toBe(card);
  });

  /** 2번이 1번의 카드를 내며 옮겨 실은 증명들 */
  const watchCarried = () => {
    const carried: unknown[] = [];
    const rewrite =
      (change: (m: Handover) => Handover) =>
      (message: FairWire, from: number): FairWire => {
        if (message.k === "handover") return change(message);
        if (from === 2 && message.k === "keys" && message.of === 1)
          carried.push(message.proofs);
        return message;
      };
    return { carried, rewrite };
  };
  const spoiled = (m: Handover): Handover => ({
    ...m,
    ...(m.proofs
      ? { proofs: m.proofs.map(([slot, proof]) => [slot, spoil(proof)]) }
      : {}),
  });

  it("넘겨받은 증명이 맞지 않아도 카드가 열리면, 아무도 짚지 않고 그 증명 없이 카드를 낸다", async () => {
    const { carried, rewrite } = watchCarried();
    const room = await dealt(true, rewrite(spoiled));
    await room.passAndPlay();
    expect(room.host.open(1, SLOT)).toBe(room.card);
    expect(room.problems).toEqual([]);
    expect(carried).toEqual([undefined]);
  });

  it("맞는 증명을 받은 뒤 맞지 않는 증명이 다시 와도, 아무도 짚지 않고 처음 증명과 함께 카드를 낸다", async () => {
    const { carried, rewrite } = watchCarried();
    let proof: unknown;
    const room = await dealt(
      true,
      rewrite((m) => {
        if (proof) return spoiled(m);
        proof = m.proofs?.[0]?.[1];
        return m;
      }),
    );
    room.owner.handover(1, [SLOT], 2);
    await room.settle();
    await room.passAndPlay();
    expect(room.problems).toEqual([]);
    expect(carried).toEqual([[{ round: 0, proof }]]);
  });

  it("맞지 않는 증명 뒤에 맞는 증명을 다시 줬으면, 카드가 열리지 않아도 넘겨준 1번을 짚지 않는다", async () => {
    let first = true;
    const { owner, other, problems, settle } = await dealt(
      true,
      (message, from) => {
        if (message.k === "handover" && message.proofs && first) {
          first = false;
          return spoiled(message);
        }
        // 0번의 값은 아직 오지 않았다
        return from === 0 && message.k === "keys"
          ? {
              ...message,
              keys: message.keys.filter(([slot]) => slot !== SLOT),
              proofs: [],
            }
          : message;
      },
    );
    for (let i = 0; i < 2; i++) {
      owner.handover(1, [SLOT], 2);
      await settle();
    }
    const { of: _, ...late } = wrongKeyOfFirst(0);
    other.receive(late, 0);
    await settle();
    expect(problems.map(([, , culprit]) => culprit)).toEqual([null, null]);
  });

  it("방장이 전해 준 「1번이 카드를 넘긴다」는 메시지는 받지 않는다", async () => {
    const { other, settle } = await dealt(true);
    other.receive(
      { t: "fp", k: "handover", deal: 1, from: 1, to: 2, keys: [[SLOT, "1"]] },
      1,
      true,
    );
    await settle();
    expect(other.ownerOf(1, SLOT)).toBe(1);
  });
});

it.each([
  ["목록이 아니어도", null],
  ["짝이 아니어도", [null]],
])(
  "시작 전에 온 넘기는 카드가 %s, 판이 시작되고 카드를 나눠 받는다",
  async (_name, keys) => {
    const net = network(IDS, { passedTo: () => ({ from: 1, to: 2 }) });
    const broken = { t: "fp", k: "handover", deal: 1, from: 1, to: 2, keys };
    net.devices[2]?.receive(broken as unknown as FairWire, 1);
    for (const d of net.devices) {
      d.start(1, IDS, DECK);
      d.assign(1, OWNERS);
    }
    await net.settle();
    expect(net.devices.map((d) => d.myCards(1).size)).toEqual([4, 2, 2]);
  },
);
