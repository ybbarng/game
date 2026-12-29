/** 새로고침한 기기는 자리의 주인을 처음 들은 대로 다시 들을 때만 그 판을 잇는다 */
import { beforeAll, describe, expect, it } from "vitest";

import { FairDevice, type FairWire } from "./device";
import { network, passWaits, TEST_DECK } from "./device-fixture";
import { UNDONE_DIFFERS } from "./key-release";
import type { PartySnapshot } from "./protocol";

const IDS = [0, 1, 2];
const DECK = TEST_DECK.slice(0, 6);
const HANDS = new Map(IDS.map((id) => [id, id]));
/** 나눈 뒤에 주인이 정해지는 더미 자리 */
const PILE = 3;

type Room = Awaited<ReturnType<typeof play>>;
let mineRoom: Room;
let othersRoom: Room;
beforeAll(async () => {
  mineRoom = await play(2);
  othersRoom = await play(1);
});

/** 셋이 나눈 뒤 더미 자리가 `owner`에게 갔고, 2번이 그때까지 남긴 것 */
async function play(owner: number) {
  const said: [message: FairWire, from: number][] = [];
  /** 2번이 더미 자리의 열쇠를 낸 순간에 탭에 남아 있던 주인 */
  const keptWhenGiven: unknown[] = [];
  let saved: PartySnapshot | undefined;
  const net = network([...IDS], {
    rewrite: (message, from) => {
      said.push([message, from]);
      if (from === 2 && slotsIn([message]).includes(PILE))
        keptWhenGiven.push(saved?.dealt?.find(([slot]) => slot === PILE));
      return message;
    },
  });
  const old = net.devices[2] as FairDevice;
  old.on("persist", () => {
    saved = JSON.parse(JSON.stringify(old.snapshotAll()[1]));
  });
  for (const d of net.devices) {
    d.start(1, IDS, DECK);
    d.assign(1, HANDS);
  }
  await passWaits(net);
  for (const d of net.devices) d.assign(1, new Map([[PILE, owner]]));
  await passWaits(net);
  return {
    clock: net.clock,
    owner,
    said,
    keptWhenGiven,
    saved: saved as unknown as PartySnapshot,
  };
}

const slotsIn = (messages: readonly FairWire[]) =>
  messages.flatMap((m) => (m.k === "keys" ? m.keys.map(([s]) => s) : []));

/** 2번이 새로고침해 오간 것을 다시 받고, 더미 자리의 주인을 `owner`로 듣는다 */
async function comeBack(
  { clock, said, saved }: Room,
  owner: number,
  {
    kept = saved,
    lostUpTo = 0,
  }: { kept?: PartySnapshot; lostUpTo?: number } = {},
) {
  const found: [string, number | null][] = [];
  const sent: FairWire[] = [];
  const fresh = new FairDevice({
    id: 2,
    group: "r255",
    clock,
    send: (message) => sent.push(message),
    restore: JSON.parse(JSON.stringify({ 1: kept })),
    lostUpTo,
  });
  fresh.on("problem", (_deal, reason, blamed) => found.push([reason, blamed]));
  fresh.start(1, IDS, DECK);
  fresh.assign(1, HANDS);
  for (const [message, from] of said) fresh.receive(message, from, from === 2);
  fresh.assign(1, new Map([[PILE, owner]]));
  await passWaits({ clock, settle: () => fresh.idle() });
  return { fresh, found, given: slotsIn(sent) };
}

const STOPPED = [[UNDONE_DIFFERS, null]];
const without = (saved: PartySnapshot, slot: number): PartySnapshot => ({
  ...saved,
  dealt: saved.dealt?.filter(([s]) => s !== slot) ?? [],
});

it("남에게 간 자리의 열쇠는 주인을 탭에 남긴 뒤에 낸다", () => {
  expect(othersRoom.keptWhenGiven).toEqual([[PILE, 1]]);
});

it("주인이 같으면 멈추지 않고 그 자리를 다시 연다", async () => {
  const mine = await comeBack(mineRoom, 2);
  expect(mine.found).toEqual([]);
  expect([...mine.fresh.myCards(1).keys()]).toContain(PILE);
  const others = await comeBack(othersRoom, 1);
  expect(others.found).toEqual([]);
  expect(others.given).toContain(PILE);
});

describe("주인이 다르면 그 자리의 열쇠를 내지 않고 이름 없이 멈춘다", () => {
  it.each([
    ["내 자리를 방장에게", 2, 0],
    ["내 자리를 모두에게", 2, -1],
    ["내 자리를 다른 사람에게", 2, 1],
    ["다른 사람의 자리를 방장에게", 1, 0],
  ])("%s", async (_what, first, then) => {
    const room = first === 2 ? mineRoom : othersRoom;
    const { found, given } = await comeBack(room, then);
    expect(found).toEqual(STOPPED);
    expect(given).not.toContain(PILE);
  });
});

it("주인을 적지 않은 저장본이면 아무것도 내지 않고 이름 없이 멈춘다", async () => {
  const { dealt: _, ...kept } = othersRoom.saved;
  const { found, given } = await comeBack(othersRoom, 1, { kept });
  expect(found).toEqual(STOPPED);
  expect(given).toEqual([]);
});

describe("남긴 것에 없는 자리의 주인을 들으면", () => {
  it("다 남겼으면 처음 듣는 말이니 따른다", async () => {
    const kept = without(othersRoom.saved, PILE);
    const { found, given } = await comeBack(othersRoom, 1, { kept });
    expect(found).toEqual([]);
    expect(given).toContain(PILE);
  });

  it("다 남기지 못했으면 열쇠를 내지 않고 이름 없이 멈춘다", async () => {
    const { found, given } = await comeBack(othersRoom, 1, {
      kept: without(othersRoom.saved, PILE),
      lostUpTo: 1,
    });
    expect(found).toEqual(STOPPED);
    expect(given).not.toContain(PILE);
  });
});

it("앞 판만 다 남기지 못했으면 이 판에서 처음 듣는 말은 따른다", async () => {
  const kept = without(othersRoom.saved, PILE);
  const { found, given } = await comeBack(othersRoom, 1, { kept, lostUpTo: 0 });
  expect(found).toEqual([]);
  expect(given).toContain(PILE);
});

it("다 남기지 못했어도 남긴 것과 같은 말이면 따른다", async () => {
  const { found, given } = await comeBack(othersRoom, 1, { lostUpTo: 1 });
  expect(found).toEqual([]);
  expect(given).toContain(PILE);
});
