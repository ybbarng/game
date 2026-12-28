// @vitest-environment node
// 새로고침한 뒤 다시 받는 섞은 덱은, 방장이 저장해 둔 것인지 방장이 다시 보낸 것인지 표시를 달고 기기에 들어간다.
// 방장이 다시 보낼 기록에는 겹친 것을 하나만 남긴다
import { FairDevice } from "@game/fair-play";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SEEDED_TABLES } from "./dealing-room-fixture";
import type { FairLog } from "./fair-log";
import { settleDevices, until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import { openHearts, openMighty } from "./host-reload-fixture";
import type { HostRoom } from "./host-room";
import type { FairItem, HostStore } from "./host-store";
import { reloadAndRejoin, TRICK_TABLES } from "./trick-room-fixture";

interface Room {
  host: HostRoom;
  guest?: GuestRoom;
  guests?: GuestRoom[];
  store: HostStore;
  reloadHost(): Promise<HostRoom>;
}

const itemsOf = (host: HostRoom) =>
  (host as unknown as { fpLog: FairLog }).fpLog.items;

/** 이름, 첫 판의 섞기 번호, 방장이 새로고침할 수 있는 방을 여는 함수 */
const HOST_GAMES: [string, number, () => Promise<Room>][] = [
  ["마이티", 1, openMighty],
  ["하트", 1, openHearts],
  ...SEEDED_TABLES.map((table): (typeof HOST_GAMES)[number] => [
    table.name,
    table.deal,
    () => table.open(1),
  ]),
];

const GUEST_GAMES = [
  ...TRICK_TABLES.map((table) => ({ ...table, deal: 1 })),
  ...SEEDED_TABLES,
];

const deviceOf = (room: HostRoom | GuestRoom) =>
  (room.fair as { device: FairDevice } | null)?.device;

/** 첫 판의 섞은 덱이 정해질 때까지 */
const shuffled = (room: HostRoom | GuestRoom, deal: number) =>
  until(() => (deviceOf(room)?.ledger(deal)?.deck.length ?? 0) > 0);

/** 지금부터 기기가 받는 섞은 덱을 센다 */
function watchDecks() {
  const { mock } = vi.spyOn(FairDevice.prototype, "receive");
  return (room: HostRoom | GuestRoom) =>
    mock.calls
      .filter(
        ([message], i) =>
          mock.contexts[i] === deviceOf(room) && message.k === "chain",
      )
      .map(([, from, relayed = false, stored = false]) => ({
        from,
        relayed,
        stored,
      }));
}

/** 두 단계마다 방장과 참가자가 섞은 덱 하나씩 */
const decksWith = (how: { relayed: boolean; stored: boolean }) =>
  [0, 1, 0, 1].map((from) => ({ from, ...how }));

afterEach(() => {
  vi.restoreAllMocks();
});

describe("새로고침한 방장은 저장해 둔 덱을 다시 넣는다", () => {
  it.each(HOST_GAMES)("%s", async (_, deal, open) => {
    const room = await open();
    await room.host.start();
    await shuffled(room.host, deal);
    const decksOf = watchDecks();

    const fresh = await room.reloadHost();

    expect(decksOf(fresh)).toEqual(decksWith({ relayed: false, stored: true }));
  });
});

/** 참가자가 낸 덱과 열쇠를 하나씩. 증명이 딸렸는지는 보지 않는다 */
const piecesOf = (items: readonly FairItem[]) =>
  items.flatMap(({ from, message: m }) => {
    if (from !== 1) return [];
    if (m.k === "chain") return [`덱 ${m.deal} ${m.round} ${m.stage}`];
    if (m.k !== "keys") return [];
    return m.keys.map(([slot]) => `열쇠 ${m.deal} ${m.of ?? from} ${slot}`);
  });

describe("새로고침한 방장이 저장해 둔 것과 다시 받은 것이 겹쳐도 하나씩만 남긴다", () => {
  it.each(HOST_GAMES)("%s", async (_, deal, open) => {
    const room = await open();
    const { guest = room.guests?.[0] } = room;
    if (!guest) throw new Error("참가자가 없다");
    await room.host.start();
    await until(() => guest.match !== null);
    await settleDevices(room.host, [guest]);
    const before = piecesOf(itemsOf(room.host)).sort();
    expect(before.filter((piece) => piece.startsWith("덱"))).toEqual([
      `덱 ${deal} 0 relock`,
      `덱 ${deal} 0 shuffle`,
    ]);

    const fresh = await room.reloadHost();
    await until(() => fresh.lobby().seats[1]?.connected === true);
    await settleDevices(fresh, [guest]);

    expect(piecesOf(itemsOf(fresh)).sort()).toEqual(before);
    expect(piecesOf(room.store.load()?.fair ?? []).sort()).toEqual(before);
  });
});

describe("새로고침한 참가자는 방장이 다시 보낸 덱을 넣는다", () => {
  it.each(GUEST_GAMES)("$name", async (table) => {
    const room = await table.open(1);
    await room.host.start();
    await shuffled(room.host, table.deal);
    const decksOf = watchDecks();

    const fresh = await reloadAndRejoin(table as never, room);

    expect(decksOf(fresh)).toEqual(decksWith({ relayed: true, stored: false }));
  });
});
