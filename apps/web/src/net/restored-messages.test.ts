// @vitest-environment node
// 새로고침한 뒤 다시 받는 섞은 덱은, 방장이 저장해 둔 것인지 방장이 다시 보낸 것인지 표시를 달고 기기에 들어간다
import { FairDevice } from "@game/fair-play";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SEEDED_TABLES } from "./dealing-room-fixture";
import { until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import { openHearts, openMighty } from "./host-reload-fixture";
import type { HostRoom } from "./host-room";
import { reloadAndRejoin, TRICK_TABLES } from "./trick-room-fixture";

interface Room {
  host: HostRoom;
  reloadHost(): Promise<HostRoom>;
}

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
