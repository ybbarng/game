/** 판이나 자리가 생기기 전에 먼저 온, 카드를 여는 값을 맡아 두는 양 */
import { describe, expect, it } from "vitest";

import {
  EARLY_CHARS_PER_DEAL,
  EARLY_DEALS,
  EARLY_KEYS_PER_DEAL,
  FairDevice,
  type FairWire,
  MAX_DECK,
} from "./device";
import { network, TEST_DECK } from "./device-fixture";
import { IDS, room } from "./device-split-fixture";

type Keys = Extract<FairWire, { k: "keys" }>;

const keys = (
  deal: number,
  value = "ab",
  from = 1,
  extra: Partial<Keys> = {},
): Keys => ({
  t: "fp",
  k: "keys",
  deal,
  from,
  reason: "deal",
  keys: [[3, value]],
  ...extra,
});

const times = (n: number) => Array.from({ length: n }, (_, i) => i);
const hex = (i: number) => i.toString(16);

/** 아직 아무 판도 시작하지 않은 2번 기기. `held(from)`은 그 사람에게 받아 맡아 둔 것 */
function newcomer(device = room().devices[2]) {
  const held = async (from: number) => {
    await device.idle();
    return (
      device as unknown as { earlyKeys: { from: number; message: Keys }[] }
    ).earlyKeys.flatMap((e) => (e.from === from ? [e.message] : []));
  };
  const dealsOf = async (from: number) => (await held(from)).map((m) => m.deal);
  return { device, held, dealsOf };
}

describe("같은 메시지", () => {
  it("한 사람에게 똑같은 것을 여러 번 직접 받으면 한 번만 맡는다", async () => {
    const { device, held } = newcomer();
    for (const _ of times(3)) device.receive(keys(1), 1);
    expect(await held(1)).toEqual([keys(1)]);
  });

  it("방장에게 들은 뒤 본인에게 직접 받은 것은 따로 맡는다", async () => {
    const { device, held } = newcomer();
    device.receive(keys(1), 1, true);
    device.receive(keys(1), 1);
    expect(await held(1)).toEqual([keys(1), keys(1)]);
  });

  it("값이 같아도 함께 실린 증명이나 누구의 값인지가 다르면 따로 맡는다", async () => {
    const { device, held } = newcomer();
    const proven = (z: string) =>
      keys(1, "ab", 1, {
        proofs: [{ round: 0, proof: { a: "1", b: "2", z } }],
      });
    const sent = [
      keys(1),
      proven("3"),
      proven("4"),
      keys(1, "ab", 1, { of: 0 }),
      keys(1, "ab", 1, { of: 2 }),
    ];
    for (const message of sent) device.receive(message, 1);
    expect(await held(1)).toEqual(sent);
  });
});

describe("한 사람에게서 직접 받은 것", () => {
  it("한 판의 수가 넘치면 새로 온 것을 받지 않고, 다른 사람의 것은 받는다", async () => {
    const { device, held } = newcomer();
    for (const i of times(EARLY_KEYS_PER_DEAL + 3))
      device.receive(keys(1, hex(i)), 1);
    device.receive(keys(1, "ab", 0), 0);
    expect((await held(1)).map((m) => m.keys[0]?.[1])).toEqual(
      times(EARLY_KEYS_PER_DEAL).map(hex),
    );
    expect(await held(0)).toEqual([keys(1, "ab", 0)]);
  });

  it("한 판의 글자 수가 넘치면 새로 온 것을 받지 않는다", async () => {
    const { device, dealsOf } = newcomer();
    // 두 개까지 들어가는 크기
    const long = (i: number) =>
      hex(i).repeat(Math.floor(EARLY_CHARS_PER_DEAL / 2.5));
    for (const i of times(3)) device.receive(keys(1, long(i)), 1);
    device.receive(keys(2, long(0)), 1);
    expect(await dealsOf(1)).toEqual([1, 1, 2]);
  });

  it("시작한 판의 덱을 기다릴 때도, 덱이 온 뒤 아직 없는 자리의 값도 같은 양까지만 맡는다", async () => {
    const { devices, settle } = room(undefined, {
      drop: (message) => message.k === "sproof",
    });
    const device = devices[2];
    const { held } = newcomer(device);
    const next = TEST_DECK.length;
    // 두 개까지 들어가는 크기. 자리 0은 덱이 오면 생긴다
    const long = (i: number) =>
      keys(1, "", 1, {
        keys: [
          [0, "ab"],
          [next, hex(i).repeat(Math.floor(EARLY_CHARS_PER_DEAL / 2.5))],
        ],
      });
    const waiting = async () =>
      (await held(1)).map((m) => m.keys.at(-1)?.[1][0]);
    device.start(1, IDS, TEST_DECK);
    for (const i of [1, 2, 3]) device.receive(long(i), 1);
    expect(await waiting()).toEqual(["1", "2"]);

    for (const d of [devices[0], devices[1]]) d.start(1, IDS, TEST_DECK);
    await settle();
    expect(device.ledger(1)?.deck).toHaveLength(next);
    device.receive(long(4), 1);
    expect(await waiting()).toEqual(["1", "2"]);
  });

  it("판의 수가 넘치면 가장 앞 판을 버린다", async () => {
    const { device, dealsOf } = newcomer();
    for (const i of times(EARLY_DEALS + 1)) device.receive(keys(i + 1), 1);
    expect(await dealsOf(1)).toEqual(times(EARLY_DEALS).map((i) => i + 2));
  });
});

it("덱에 있을 수 있는 자리의 값만 맡는다", async () => {
  const { device, held } = newcomer();
  const slots = [-1, 1.5, "3", 0, MAX_DECK - 1, MAX_DECK] as number[];
  device.receive(
    keys(1, "ab", 1, { keys: slots.map((slot) => [slot, "ab"]) }),
    1,
  );
  device.receive(keys(1, "ab", 1, { keys: [[MAX_DECK, "ab"]] }), 1);
  expect((await held(1)).map((m) => m.keys)).toEqual([
    [
      [0, "ab"],
      [MAX_DECK - 1, "ab"],
    ],
  ]);
});

it.each([
  ["값의 목록이 없는", undefined],
  ["자리와 값이 짝이 아닌", [null]],
])("%s 메시지는 맡지 않는다", async (_, wrong) => {
  const { device, held } = newcomer();
  const found: string[] = [];
  device.on("problem", (_deal, reason) => found.push(reason));
  device.receive({ ...keys(1), keys: wrong } as never, 1);
  expect(await held(1)).toEqual([]);
  expect(found).toEqual([]);
});

it.each([
  ["방장이 다시 보낸 것", true, false],
  ["새로고침한 방장이 저장해 둔 것", false, true],
] as const)(
  "%s은 세지 않고, 직접 받은 것이 넘쳐도 남는다",
  async (_, relayed, stored) => {
    const { device, held } = newcomer();
    const many = times(EARLY_DEALS + 4).map((i) => i + 1);
    for (const deal of many)
      device.receive(keys(deal, "cd"), 1, relayed, stored);
    for (const deal of many) device.receive(keys(deal), 1);
    const dealsWith = async (value: string) =>
      (await held(1))
        .filter((m) => m.keys[0]?.[1] === value)
        .map((m) => m.deal);
    expect(await dealsWith("cd")).toEqual(many);
    expect(await dealsWith("ab")).toEqual(many.slice(-EARLY_DEALS));
  },
);

it("섞기가 끝나기 전에 넘겨받은 값은 여러 번 와도 한 번만 맡는다", async () => {
  const device = network([0, 1, 2], {
    passedTo: (_, slot) => (slot === 4 ? { from: 1, to: 2 } : null),
  }).devices[2] as FairDevice;
  device.start(1, [0, 1, 2], TEST_DECK);
  for (const _ of times(3))
    device.receive(
      { t: "fp", k: "handover", deal: 1, from: 1, to: 2, keys: [[4, "ab"]] },
      1,
    );
  await device.idle();
  const { pendingKeys } = device as unknown as { pendingKeys: unknown[] };
  expect(pendingKeys).toEqual([{ deal: 1, slot: 4, from: 1, key: 0xabn }]);
});

describe("판을 되살리는 정직한 기기", () => {
  const OWNERS = new Map(TEST_DECK.map((_, slot) => [slot, slot < 4 ? 0 : 1]));
  const KEPT = ["chain", "keys", "cproof"];

  /** 모두 `deals`판을 끝까지 연다. 오간 메시지와, 새로고침한 `id`번 기기를 여는 함수 */
  async function played(deals: readonly number[], id: number, ids = [0, 1]) {
    const cardsOf = (device: FairDevice, deal: number) =>
      TEST_DECK.map((_, slot) => device.ledger(deal)?.open(slot, ids) ?? null);
    const log: { message: FairWire; from: number }[] = [];
    const net = network(ids, {
      // 섞기 증명은 여는 값과 따로 오간다. 여기서는 보지 않는다.
      drop: (message) => message.k === "sproof",
      rewrite: (message, from) => {
        log.push({ message, from });
        return message;
      },
    });
    for (const deal of deals)
      for (const d of net.devices) {
        d.start(deal, ids, TEST_DECK);
        d.assign(deal, OWNERS);
      }
    await net.settle();
    for (const deal of deals) for (const d of net.devices) d.revealAll(deal);
    await net.settle();

    const before = net.devices[id] as FairDevice;
    const found: string[] = [];
    const fresh = new FairDevice({
      id,
      group: "r255",
      clock: net.clock,
      send: () => {},
      restore: Object.fromEntries(
        deals.flatMap((deal) => {
          const kept = before.snapshot(deal);
          return kept ? [[deal, kept]] : [];
        }),
      ),
    });
    fresh.on("problem", (_, reason) => found.push(reason));
    /** 되살린 기기가 판마다 연 카드 */
    const reopened = async () => {
      // 판을 시작하기 전에 받은 것을 먼저 다 처리한다.
      await fresh.idle();
      for (const deal of deals) {
        fresh.start(deal, ids, TEST_DECK);
        fresh.assign(deal, OWNERS);
      }
      await fresh.idle();
      return deals.map((deal) => cardsOf(fresh, deal));
    };
    return {
      log: log.filter(({ message }) => KEPT.includes(message.k)),
      fresh,
      found,
      reopened,
      opened: deals.map((deal) => cardsOf(before, deal)),
    };
  }

  it("방장은 참가자가 그 게임의 값을 모두 다시 보내도 모든 판을 연다", async () => {
    const deals = times(EARLY_DEALS + 2).map((i) => i + 1);
    const { log, fresh, found, reopened, opened } = await played(deals, 0);
    const last = deals.length;
    const lost = ({ message, from }: (typeof log)[number]) =>
      message.k === "keys" && message.deal === last && from === 1;
    // 마지막 판에 참가자가 낸 값은 새로고침하는 사이에 와서 저장하지 못했다.
    for (const kept of log)
      if (!lost(kept)) fresh.receive(kept.message, kept.from, false, true);
    for (const { message, from } of log)
      if (from === 1) fresh.receive(message, from);

    expect(opened.flat()).not.toContain(null);
    expect(await reopened()).toEqual(opened);
    expect(found).toEqual([]);
  });

  it.each([
    ["방장에게만 들으면 본인에게 받은 것으로 치지 않는다", false],
    ["방장에게 들은 뒤 본인에게도 받으면 직접 받은 것으로 친다", true],
  ])("다른 참가자의 값을 %s", async (_, direct) => {
    const { log, fresh, reopened } = await played([1], 1, [0, 1, 2]);
    for (const { message, from } of log)
      if (message.k !== "keys" || from !== 1)
        fresh.receive(message, from, true);
    for (const { message, from } of log)
      if (direct && from === 2) fresh.receive(message, from);

    await reopened();
    fresh.revealAll(1);
    await fresh.idle();
    expect(fresh.othersOpened(1)).toBe(direct);
  });

  it("참가자는 넘쳐서 받지 않은 값을 방장에게 다시 받아 카드를 연다", async () => {
    const { log, fresh, found, reopened, opened } = await played([1], 1);
    const relay = (kept: (typeof log)[number]) =>
      fresh.receive(kept.message, kept.from, true);
    for (const kept of log) if (kept.message.k !== "keys") relay(kept);
    for (const i of times(EARLY_KEYS_PER_DEAL))
      fresh.receive(keys(1, hex(i), 0, { keys: [[100, hex(i)]] }), 0);
    for (const kept of log)
      if (kept.message.k === "keys" && kept.from === 0)
        fresh.receive(kept.message, 0);
    for (const kept of log) if (kept.message.k === "keys") relay(kept);

    expect(await reopened()).toEqual(opened);
    expect(found).toEqual([]);
  });
});
