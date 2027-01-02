// @vitest-environment node
/** 일반방: 새로고침한 방장의 저장이 뒤처져 앞서 본 화면으로 돌아온 게임의 끝 결과 */
import { ManualClock } from "@game/fair-play";
import { type OmokRules, pointAt } from "@game/omok-engine";
import { expect, it } from "vitest";

import {
  type AnyGuest,
  type AnyHost,
  memoryFairStore,
} from "@/hwatu/fair-room-fixture";
import { omokKit } from "@/omok/kit";

import { closeWhenDone } from "./close-when-done";
import { SCREENS_DIFFER } from "./fair-verify";
import { type AuditResult, GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { memoryHostStore } from "./host-store";
import { reloadTab } from "./reload-tab";
import { roomRandom } from "./room-random-fixture";
import { until } from "./start-room-fixture";
import { MemoryNetwork } from "./transport";

const RULES: OmokRules = { variant: "standard", winsToFinish: 1 };

/** 방장과 철수가 하는 오목 방 */
async function openRoom() {
  const net = new MemoryNetwork();
  const clock = new ManualClock();
  const random = roomRandom("host-returns");
  const saved = memoryHostStore();
  const openHost = (id: string, kept?: ReturnType<typeof saved.load>) => {
    const tab = reloadTab(saved);
    const host = new HostRoom({
      kit: omokKit,
      transport: net.join(id),
      clock,
      hostName: "방장",
      rules: RULES,
      testRandom: random.host.child(id),
      store: tab.store,
      ...(kept ? { restore: kept } : {}),
    });
    closeWhenDone(host);
    return { host: host as unknown as AnyHost, tab };
  };
  let now = openHost("host");
  const guest = new GuestRoom({
    kit: omokKit,
    transport: net.join("g0"),
    clock,
    name: "철수",
    token: null,
    fairStore: memoryFairStore(),
    testRandom: random.guest(0),
  }) as unknown as AnyGuest;
  closeWhenDone({ close: () => guest.leave() });
  const audits: AuditResult[] = [];
  guest.on("audit", (r) => audits.push(r));
  await until(() => guest.seat !== null && guest.lobby !== null);
  await now.host.start();
  await until(() => guest.match !== null);

  const moves = (room: AnyHost | AnyGuest) =>
    (room.match?.current() as { moves: unknown[] } | undefined)?.moves.length;
  const synced = () => until(() => moves(guest) === moves(now.host));
  await synced();
  return {
    guest,
    audits,
    save: () => saved.load(),
    /** 둘 사람이 차례대로 둔다 */
    async place(...points: string[]) {
      for (const name of points) {
        const next = (moves(now.host) ?? 0) + 1;
        const turn = now.host.match?.current().decision ? now.host : guest;
        expect(
          turn.match?.submit({ type: "place", at: pointAt(name) }),
        ).toEqual({ ok: true });
        await this.reaches(next);
      }
    },
    /** 두 기기의 판에 돌이 `count`개 놓일 때까지 기다린다 */
    reaches: (count: number) =>
      until(
        () =>
          (moves(now.host) ?? 0) >= count && moves(guest) === moves(now.host),
      ),
    /** 방장이 저장본 `kept`로 돌아온다. `first`가 있으면 철수가 이어지기 전에 방장이 거기에 둔다 */
    async returnsWith(kept: ReturnType<typeof saved.load>, first?: string) {
      const id = `${now.host.transport.selfId}-reloaded`;
      if (first) net.keepUnlinked(id, "g0");
      net.disconnect(now.host.transport.selfId);
      now.tab.reload(now.host);
      now = openHost(id, kept);
      if (first) {
        await until(() => now.host.match?.current().decision);
        expect(
          now.host.match?.submit({ type: "place", at: pointAt(first) }),
        ).toEqual({ ok: true });
        net.link(id, "g0");
      }
      await until(() => now.host.lobby().seats[1]?.connected === true);
      await synced();
    },
    /** 게임을 그만두고 그 끝 결과를 받는다 */
    async end() {
      const before = audits.length;
      void now.host.finish();
      await until(() => audits.length > before);
      return audits.slice(before);
    },
    /** 게임을 접고 한 판 더 한다 */
    async rematch() {
      now.host.abandon();
      await until(() => audits.length > 0);
      await now.host.rematch();
      await until(() => moves(guest) === 0 && moves(now.host) === 0);
    },
  };
}

type Room = Awaited<ReturnType<typeof openRoom>>;

/** 참가자의 기기가 방장의 이름으로 알린다 */
function blamesHost({ guest }: Room) {
  const room = guest as unknown as {
    raiseIncident(incident: { seat: number; reason: string }): void;
  };
  room.raiseIncident({ seat: 0, reason: "방장의 말이 전과 달라요." });
}

/** 돌 넷을 둔 뒤 방장이 둘을 둔 화면으로 돌아온다. `first`는 철수가 이어지기 전에 방장이 두는 수 */
async function returned(room?: Room, first?: string): Promise<Room> {
  room ??= await openRoom();
  await room.place("H8", "H9");
  const kept = room.save();
  await room.place("J9", "J10");
  await room.returnsWith(kept, first);
  return room;
}

it("앞 화면으로 돌아와 전과 같은 수를 두면 문제없음이다", async () => {
  const room = await returned();
  await room.place("J9");
  // 철수의 J10은 철수의 기기가 다시 보낸다
  await room.reaches(4);
  expect(await room.end()).toEqual([{ ok: true, midway: true }]);
});

it.each([
  ["다른 수를 두면", ["K9", "K10"]],
  ["더 두지 않으면", []],
])("앞 화면으로 돌아와 %s 「확인하지 못함」이다", async (_name, again) => {
  const room = await returned();
  await room.place(...again);
  expect(await room.end()).toEqual([
    { ok: true, midway: true, unchecked: SCREENS_DIFFER },
  ]);
});

it.each([
  ["이어서 두면", ["K10", "L9"]],
  ["더 두지 않으면", []],
])(
  "참가자가 이어지기 전에 방장이 다른 수를 두었어도, %s 「확인하지 못함」이다",
  async (_name, more) => {
    const room = await returned(undefined, "K9");
    await room.place(...more);
    expect(await room.end()).toEqual([
      { ok: true, midway: true, unchecked: SCREENS_DIFFER },
    ]);
  },
);

it("내 기기가 방장의 이름으로 알린 게임은 기록이 본 것과 같아야 통과한다", async () => {
  const room = await returned();
  await room.place("K9", "K10");
  blamesHost(room);
  expect((await room.end()).map((r) => r.ok)).toEqual([false]);
});

it("앞 게임에서 방장의 이름으로 알린 것은 새 게임의 끝 결과와 상관없다", async () => {
  const room = await openRoom();
  await room.place("H8");
  blamesHost(room);
  await room.rematch();
  await returned(room);
  expect(await room.end()).toEqual([
    { ok: true, midway: true, unchecked: SCREENS_DIFFER },
  ]);
});

it("방장이 제 수만 다르게 두어도 「확인하지 못함」이다", async () => {
  const room = await openRoom();
  const kept = room.save();
  await room.place("H8");
  await room.returnsWith(kept);
  await room.place("H9");
  expect(await room.end()).toEqual([
    { ok: true, midway: true, unchecked: SCREENS_DIFFER },
  ]);
});
