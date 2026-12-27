// @vitest-environment node
/**
 * 턴 게임(마이티·하트) 암호화방: 참가자 둘 사이에서만 카드 열쇠가 빠지면, 못 받은 참가자가 마지막 턴에서 방장에게 놓친 것을 다시
 * 청해 이어 간다. 그래도 오지 않으면 누구의 열쇠를 기다리는지 보인다
 */
import { KEY_ASK_MS } from "@game/fair-play";
import { presetRules } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import * as hearts from "@/hearts/fair-room-fixture";

import { LOG_PER_DEAL } from "./fair-log";
import * as mighty from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import type { HostRoom, IncidentNotice } from "./host-room";
import { losesToOne, losesUntilBack } from "./unopened-round-fixture";

interface Room {
  host: HostRoom;
  guests: GuestRoom[];
  incidents: IncidentNotice[];
  clock: { advance(ms: number): void };
  play(done: () => boolean): Promise<void>;
}

const TABLES: { name: string; last: number; open(): Promise<Room> }[] = [
  {
    name: "마이티",
    last: 9,
    async open() {
      const room = await mighty.setup(presetRules("standard5"), 3);
      const { host, guests, incidents } = room;
      return {
        ...room,
        play: (done) =>
          mighty.playUntil(host, guests, () => done() || incidents.length > 0),
      };
    },
  },
  {
    name: "하트",
    last: 12,
    async open() {
      const room = await hearts.setup(3);
      const { host, guests, incidents } = room;
      return {
        ...room,
        host: host as never,
        guests: guests as never,
        play: (done) =>
          hearts.playUntil(host as never, guests as never, done, incidents),
      };
    },
  },
];

const waitingFor = (guest: GuestRoom) =>
  (
    guest.fair as unknown as { coordinator: { waitingFor(): number[] } }
  ).coordinator.waitingFor();

/** 마지막 턴 바로 앞 턴에 둘째 참가자가 낸 카드의 열쇠가 첫째 참가자에게만 닿지 않은 채 멈춘 방 */
async function stuckRoom(
  table: (typeof TABLES)[number],
  started: (room: Room) => void = () => {},
) {
  const room = await table.open();
  const { host, guests, play } = room;
  const [first, second] = guests as [GuestRoom, GuestRoom];
  const phaseOf = () => host.match?.current();
  const lost = losesToOne(
    second as never,
    ["host", "g0", "g2"],
    "g0",
    (m) =>
      m.k === "keys" &&
      m.reason === "play" &&
      phaseOf()?.trickIndex === table.last - 1,
  );
  await host.start();
  started(room);
  await play(() => waitingFor(first).length > 0);
  await mighty.settleDevices(host, guests);
  expect(lost.count()).toBe(1);
  return { ...room, first, second };
}

describe.each(TABLES)(
  "$name 암호화방: 참가자 둘 사이에서 빠진 열쇠",
  (table) => {
    it("방장에게 다시 받아 판을 끝내고, 아무도 짚거나 끊긴 것으로 보지 않는다", async () => {
      const room = await stuckRoom(table);
      const { host, guests, incidents, clock, play, first, second } = room;
      expect(waitingFor(first)).toEqual([second.seat]);
      const connection: string[] = [];
      first.on("connection", (c) => connection.push(c));
      const votes: unknown[] = [];
      for (const g of guests) g.on("lobby", (l) => votes.push(l.endVote));
      clock.advance(KEY_ASK_MS);
      // 아무도 카드를 더 내지 않아도 열쇠가 온다(하트는 판이 끝난 화면이 와도 풀려, 진행한 뒤에는 가를 수 없다).
      await mighty.until(() => waitingFor(first).length === 0);
      await play(() => host.match?.current().phase !== "play");
      expect(incidents).toEqual([]);
      expect(connection).toEqual([]);
      expect(votes.filter(Boolean)).toEqual([]);
      expect(host.lobby().seats.map((s) => s.connected)).not.toContain(false);
    });

    it("세 번 청해도 답이 없으면 누구의 열쇠를 기다리는지 알리고 열쇠는 내지 않는다", async () => {
      const { clock, first, second, incidents } = await stuckRoom(table);
      const joins = losesUntilBack(first as never, (m) => m.t === "join");
      const shown: number[][] = [];
      const { coordinator, releases } = first.fair as NonNullable<
        typeof first.fair
      >;
      coordinator.keyWait?.onChange((devices) => shown.push(devices));
      for (let i = 0; i < 4; i++) clock.advance(KEY_ASK_MS);
      await mighty.until(() => joins.count() === 3);
      expect(shown).toEqual([[second.seat]]);
      expect(releases.gaveAll(1)).toBe(false);
      expect(incidents).toEqual([]);
    });
  },
);

it("하트: 방장이 다시 보내 줄 수 없으면 그 열쇠를 낸 사람만 기다린다고 알린다", async () => {
  // 둘째 참가자가 이 판에 적어 둘 양을 먼저 채워, 방장이 뒤에 낸 열쇠를 적지 않는다
  const [, table] = TABLES as [unknown, (typeof TABLES)[number]];
  const room = await stuckRoom(table, ({ guests }) => {
    const { transport, seat } = guests[1] as GuestRoom;
    for (let i = 0; i < LOG_PER_DEAL; i++)
      transport.send(
        { t: "fp", k: "ready", deal: 1, from: seat, shown: [i] },
        "host",
      );
  });
  const { host, guests, clock, first, second, incidents } = room;
  const shown: { name: string; devices: number[] }[] = [];
  for (const [name, { fair }] of [
    ["방장", host],
    ...guests.map((g, i) => [`손님${i}`, g] as const),
  ] as [string, { fair: GuestRoom["fair"] }][])
    fair?.coordinator.keyWait?.onChange((devices) =>
      shown.push({ name, devices }),
    );
  let answers = 0;
  first.transport.onMessage((m) => {
    if ((m as { t?: string }).t === "fpRelay") answers++;
  });
  for (let i = 1; i <= 3; i++) {
    clock.advance(KEY_ASK_MS);
    await mighty.until(() => answers >= i);
    await mighty.settleDevices(host, guests);
  }
  clock.advance(KEY_ASK_MS);
  expect(shown).toEqual([{ name: "손님0", devices: [second.seat] }]);
  expect(incidents).toEqual([]);
});
