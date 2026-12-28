/** 새로고침한 기기는 판을 시작할 때 들은 것이 처음과 같을 때만 그 판을 잇는다 */
import { describe, expect, it } from "vitest";

import { FairDevice, type FairWire } from "./device";
import { network, passWaits, TEST_DECK } from "./device-fixture";
import { UNDONE_DIFFERS } from "./key-release";
import type { PartySnapshot } from "./protocol";

const IDS = [0, 1, 2];
const DECK = TEST_DECK.slice(0, 6);
/** 다시 섞는 자리 */
const POOL = [0, 1, 4];
const OWNERS = new Map(DECK.map((_, slot) => [slot, slot % 3]));

interface Start {
  devices: number[];
  cards: typeof DECK;
  pool: number[];
}
type Found = [device: number, reason: string, blamed: number | null];

/** 2번이 카드 한 장(다시 섞은 판이면 다시 나눈 카드)을 내고 새로고침한 방. 시험끼리 함께 쓴다 */
const rooms = new Map<boolean, ReturnType<typeof play>>();
function room(again: boolean) {
  const made = rooms.get(again) ?? play(again);
  rooms.set(again, made);
  return made;
}

async function play(again: boolean) {
  const said: [message: FairWire, from: number][] = [];
  const net = network([...IDS], {
    rewrite: (message, from) => {
      said.push([message, from]);
      return message;
    },
  });
  for (const d of net.devices) {
    d.start(1, IDS, DECK);
    d.assign(1, OWNERS);
  }
  await net.settle();
  if (again) for (const d of net.devices) d.reshuffle(1, POOL);
  await passWaits(net);
  const old = net.devices[2] as FairDevice;
  old.reveal(1, [again ? DECK.length : 5], "play");
  await net.settle();
  const saved = old.snapshotAll()[1] as PartySnapshot;
  return { ...net, again, said: [...said], saved };
}

/** 2번이 `told`로 판을 시작하고, 오간 것을 다시 받고, 새로 보낸 것을 나머지 둘이 받는다 */
async function comeBack(
  {
    devices,
    clock,
    settle,
    again,
    said,
    saved,
  }: Awaited<ReturnType<typeof room>>,
  told: Partial<Start> = {},
  kept: PartySnapshot = saved,
) {
  const start = { devices: IDS, cards: DECK, pool: POOL, ...told };
  const found: Found[] = [];
  const sent: FairWire[] = [];
  const fresh = new FairDevice({
    id: 2,
    group: "r255",
    clock,
    send: (message) => sent.push(message),
    // 탭 저장소는 글로 남긴다
    restore: JSON.parse(JSON.stringify({ 1: kept })),
  });
  const others = devices.filter((d) => d.id !== 2);
  for (const d of [...others, fresh])
    d.on("problem", (_deal, reason, blamed) =>
      found.push([d.id, reason, blamed]),
    );
  fresh.start(1, start.devices, start.cards);
  fresh.assign(1, OWNERS);
  for (const [message, from] of said) fresh.receive(message, from, from === 2);
  if (again) fresh.reshuffle(1, start.pool);
  await passWaits({ clock, settle: () => fresh.idle() });
  for (const message of sent) for (const d of others) d.receive(message, 2);
  await passWaits({ clock, settle });
  return { fresh, sent, found };
}

const STOPPED: Found[] = [[2, UNDONE_DIFFERS, null]];

describe.each([
  ["나눈 판", false],
  ["다시 섞은 판", true],
])("%s", (_name, again) => {
  it("들은 것이 같으면 냈던 열쇠를 다시 내고 아무도 멈추지 않는다", async () => {
    const { sent, found } = await comeBack(await room(again));
    expect(found).toEqual([]);
    const played = sent.flatMap((m) =>
      m.k === "keys" && m.reason === "play" ? m.keys.map(([slot]) => slot) : [],
    );
    expect(played).toEqual([again ? DECK.length : 5]);
  });

  it.each<[string, Partial<Start>]>([
    ["덱의 장수", { cards: DECK.slice(0, 1) }],
    ["덱의 차례", { cards: DECK.toReversed() }],
    ["기기 차례", { devices: [0, 2, 1] }],
    ["기기 수(적음)", { devices: [0, 2] }],
    ["기기 수(많음)", { devices: [0, 1, 3, 2] }],
  ])("%s가 다르면 아무것도 내지 않고 이름 없이 멈춘다", async (_what, told) => {
    const { sent, found } = await comeBack(await room(again), told);
    expect(found).toEqual(STOPPED);
    expect(sent).toEqual([]);
  });
});

it.each([
  ["차례", [1, 0, 4]],
  ["수", [0, 1]],
])(
  "다시 섞을 자리의 %s가 다르면 다시 나눈 카드의 열쇠를 내지 않고 이름 없이 멈춘다",
  async (_what, pool) => {
    const { sent, found } = await comeBack(await room(true), { pool });
    expect(found).toEqual(STOPPED);
    const slots = sent.flatMap((m) =>
      m.k === "keys" ? m.keys.map(([slot]) => slot) : [],
    );
    expect(slots.filter((slot) => slot >= DECK.length)).toEqual([]);
    expect(sent.filter((m) => m.k === "cproof")).toEqual([]);
  },
);

it("시작할 때 들은 것이 남아 있지 않으면 이름 없이 멈추고 아무것도 내지 않는다", async () => {
  const back = await room(false);
  const { begun: _, ...kept } = back.saved;
  const { fresh, sent, found } = await comeBack(back, {}, kept);
  fresh.revealAll(1);
  await fresh.idle();
  expect(found).toEqual(STOPPED);
  expect(sent).toEqual([]);
  // 한 번 더 새로고침해도 모르는 판이다
  expect(fresh.snapshotAll()[1]).not.toHaveProperty("begun");
});

it("덱을 보내기 전에 새로고침했으면 지금 들은 것으로 판을 시작한다", async () => {
  const back = await room(false);
  const { chain: _, ...kept } = back.saved;
  const { fresh } = await comeBack(
    { ...back, said: [] },
    { cards: DECK.toReversed() },
    { ...kept, sent: [], steps: [] },
  );
  expect(fresh.sealed).toBe(false);
  expect(fresh.snapshotAll()[1]?.begun).toEqual({
    devices: IDS,
    cards: DECK.toReversed(),
  });
});
