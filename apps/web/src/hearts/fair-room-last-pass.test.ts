// @vitest-environment node
/** 하트 암호화방: 카드를 넘긴 참가자가 새로고침하는 사이 마지막 사람이 넘겨도 게임이 이어진다 */
import { heartsNormalBot } from "@game/hearts-ai";
import type { PlayerView } from "@game/hearts-engine";
import { describe, expect, it } from "vitest";

import { closeWhenDone } from "@/net/close-when-done";
import { type FairSaved, GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { memoryHostStore } from "@/net/host-store";
import { reloadTab } from "@/net/reload-tab";
import { hostOptions, setup, until } from "./fair-room-fixture";
import { heartsRoomKit } from "./fair-table";

interface Seat {
  match: {
    current(): unknown;
    submit(action: never): unknown;
    sending(): unknown;
  } | null;
}
const matchOf = (room: unknown) => (room as Seat).match;
const viewOf = (room: unknown) =>
  matchOf(room)?.current() as PlayerView | undefined;
const pickOf = (room: unknown) =>
  heartsNormalBot.decide(viewOf(room) as PlayerView, { seed: 9 });
const pass = (room: unknown) => matchOf(room)?.submit(pickOf(room) as never);
const cards = (list: readonly string[] | null | undefined) =>
  [...(list ?? [])].sort();
const inPlay = (...rooms: unknown[]) =>
  until(() => rooms.every((r) => viewOf(r)?.phase === "play"), 5_000);

/** 탭 하나의 저장 칸 */
function tabStore() {
  let saved: FairSaved | null = null;
  return {
    load: () => saved,
    save: (next: FairSaved) => {
      saved = JSON.parse(JSON.stringify(next)) as FairSaved;
    },
    clear: () => {
      saved = null;
    },
  };
}

/** 방장(0번)·첫째(1번)·둘째(2번)가 왼쪽으로 넘긴다. 둘째만 넘겼다 */
async function secondPassed() {
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const room = await setup(2, tab.store);
  const { net, clock, random } = room;
  let { host } = room;
  const guests = [...room.guests];
  const kept = guests.map((guest) => {
    const own = tabStore();
    Object.assign(guest, { fairStore: own });
    return own;
  });
  await host.start();
  await until(() =>
    [host, ...guests].every((r) => viewOf(r)?.hand.length === 13),
  );
  /** 넘긴 자리(기록에 들어간 차례) */
  const passed = () =>
    (host.match?.actionLog() ?? [])
      .filter((e) => (e.action as { type: string }).type === "pass")
      .map((e) => e.seat);
  pass(guests[1]);
  await until(() => passed().includes(2));
  return {
    net,
    clock,
    incidents: room.incidents,
    passed,
    get host() {
      return host;
    },
    get first() {
      return guests[0] as (typeof guests)[0];
    },
    get second() {
      return guests[1] as (typeof guests)[0];
    },
    idle: () =>
      (
        host as unknown as { fair: { device: { idle(): Promise<void> } } }
      ).fair.device.idle(),
    /** 이 자리 사람이 새 연결로 돌아온다 */
    comesBack(seat: 1 | 2) {
      const { token, secret, startFacts } = guests[
        seat - 1
      ] as (typeof guests)[0];
      const back = new GuestRoom({
        kit: heartsRoomKit,
        transport: net.join(`g${seat - 1}-reloaded`),
        name: `손님${seat - 1}`,
        token,
        secret,
        startFacts,
        fairStore: kept[seat - 1] as never,
        clock,
        testRandom: random.child(`reloaded/guest${seat - 1}`),
      });
      guests[seat - 1] = back as never;
      closeWhenDone(host, [back]);
    },
    hostReloads() {
      net.disconnect("host");
      tab.reload(host as never);
      const restore = store.load();
      host = new HostRoom({
        transport: net.join("host1"),
        ...hostOptions(clock, store, undefined, random.child("reloaded")),
        ...(restore ? { restore } : {}),
      }) as never;
      closeWhenDone(host);
    },
  };
}
type Room = Awaited<ReturnType<typeof secondPassed>>;

/** 둘째가 새로고침해 아직 돌아오지 않았다 */
async function secondReloading() {
  const room = await secondPassed();
  room.second.leave();
  await until(() => room.host.lobby().seats[2]?.connected === false);
  return room;
}

/** 둘째가 돌아와 넘긴 카드를 받고 판이 이어진다. 모두 한 번씩만 넘겼다 */
async function goesOn(room: Room) {
  room.comesBack(2);
  await inPlay(room.host, room.first, room.second);
  expect(cards(viewOf(room.second)?.received)).toEqual(
    cards(viewOf(room.first)?.myPass),
  );
  expect(room.passed().sort()).toEqual([0, 1, 2, 3]);
  expect(room.incidents).toEqual([]);
}

const lastOf = (room: Room, last: 0 | 1) =>
  last === 0 ? room.host : room.first;

/** 첫째(1)나 방장(0)을 마지막으로, 모두 넘길 카드를 골랐다 */
async function allPicked(last: 0 | 1) {
  const room = await secondReloading();
  pass(last === 0 ? room.first : room.host);
  await until(() => room.passed().includes(1 - last));
  const picked = pickOf(lastOf(room, last));
  pass(lastOf(room, last));
  await room.idle();
  return { room, picked };
}

describe.each([
  ["다른 참가자", 1],
  ["방장", 0],
] as const)("마지막에 넘긴 사람이 %s", (_who, last) => {
  it("새로고침한 사람이 돌아오면 이어진다", async () => {
    const { room } = await allPicked(last);
    await goesOn(room);
  });

  it("그 사람도 새로고침하면 고른 카드가 그대로 남고, 이어진다", async () => {
    const { room, picked } = await allPicked(last);
    if (last === 0) room.hostReloads();
    else {
      room.first.leave();
      room.comesBack(1);
    }
    await until(
      () => (viewOf(lastOf(room, last))?.hand.length ?? 0) > 0,
      5_000,
    );
    expect(matchOf(lastOf(room, last))?.sending()).toEqual(picked);
    await goesOn(room);
    expect(cards(viewOf(lastOf(room, last))?.myPass)).toEqual(
      cards((picked as { cards: string[] }).cards),
    );
  });
});

it("그사이 방장도 새로고침해도 이어진다", async () => {
  const { room } = await allPicked(1);
  room.hostReloads();
  await goesOn(room);
});

it("돌아오기를 기다리지 않고 그만둘 수 있다", async () => {
  const { room } = await allPicked(0);
  const results: unknown[] = [];
  room.first.on("audit", (r) => results.push(r));
  room.host.abandon();
  await until(() => results.length > 0, 5_000);
  expect(results).toMatchObject([{ ok: true }]);
  expect(room.incidents).toEqual([]);
});

it("넘겨받을 카드가 오래 열리지 않으면 누구 기기를 기다리는지 알리고, 아무도 의심하지 않는다", async () => {
  const room = await secondPassed();
  pass(room.host);
  // 방장이 끊긴 것을 알아채기 전에 첫째가 넘긴다
  room.net.disconnect("g1", "none");
  pass(room.first);
  await inPlay(room.host, room.first);
  room.second.leave();
  room.comesBack(2);
  const waits = () =>
    (
      room.second.fair as unknown as {
        coordinator: { waitingFor(): number[] };
      } | null
    )?.coordinator.waitingFor() ?? [];
  await until(() => waits().length > 0, 5_000);
  const shown: number[][] = [];
  room.second.fair?.coordinator.keyWait?.onChange((d) => shown.push(d));
  // 5초마다 세 번 다시 청하고 그다음에 알린다
  for (let i = 0; i < 4; i++) {
    expect(shown).toEqual([]);
    room.clock.advance(5_000);
    await room.idle();
  }
  expect(shown).toEqual([[1]]);
  expect(room.incidents).toEqual([]);
});
