/** 하트 암호화방에서 첫 판 카드를 넘기는 걸음의 시험 틀. 누가 끊기고 돌아오는지를 시험이 정한다 */
import { heartsNormalBot } from "@game/hearts-ai";
import type { PlayerView } from "@game/hearts-engine";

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
export const matchOf = (room: unknown) => (room as Seat).match;
export const viewOf = (room: unknown) =>
  matchOf(room)?.current() as PlayerView | undefined;
export const pickOf = (room: unknown) =>
  heartsNormalBot.decide(viewOf(room) as PlayerView, { seed: 9 });
export const pass = (room: unknown) =>
  matchOf(room)?.submit(pickOf(room) as never);
export const cards = (list: readonly string[] | null | undefined) =>
  [...(list ?? [])].sort();
/** 모두 받은 카드까지 열었다 */
export const inPlay = (...rooms: unknown[]) =>
  until(
    () =>
      rooms.every((r) => {
        const view = viewOf(r);
        return view?.phase === "play" && view.hand.length === 13;
      }),
    5_000,
  );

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

/** 방장(0번)과 참가자(1번부터)가 첫 판 카드를 받았다. 왼쪽으로 넘긴다 */
export async function dealt(guestCount: number) {
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const room = await setup(guestCount, tab.store);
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
  return {
    guests,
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
export type Room = Awaited<ReturnType<typeof dealt>>;

/** 참가자 둘 가운데 둘째만 넘겼다 */
export async function secondPassed() {
  const room = await dealt(2);
  pass(room.second);
  await until(() => room.passed().includes(2));
  return room;
}

export const lastOf = (room: Room, last: 0 | 1) =>
  last === 0 ? room.host : room.first;

/** 넘긴 둘째가 새로고침해 아직 돌아오지 않았는데, 첫째(1)나 방장(0)을 마지막으로 모두 넘길 카드를 골랐다 */
export async function allPicked(last: 0 | 1) {
  const room = await secondPassed();
  room.second.leave();
  await until(() => room.host.lobby().seats[2]?.connected === false);
  pass(last === 0 ? room.first : room.host);
  await until(() => room.passed().includes(1 - last));
  const picked = pickOf(lastOf(room, last));
  pass(lastOf(room, last));
  await room.idle();
  return { room, picked };
}
