// @vitest-environment node
// 하트 암호화방: 넘긴 카드의 열쇠는 받는 사람에게만 직접 보내, 놓친 것을 묶어 다시 보내는 기록에 없다. 어떻게 놓쳤든
// 받을 사람이 돌아오면 보낸 사람이 다시 보낸다
import { heartsNormalBot } from "@game/hearts-ai";
import type { PlayerView } from "@game/hearts-engine";
import { describe, expect, it } from "vitest";

import { closeWhenDone } from "@/net/close-when-done";
import { type FairSaved, GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { memoryHostStore } from "@/net/host-store";
import { reloadTab } from "@/net/reload-tab";
import { losesUntilBack } from "@/net/unopened-round-fixture";
import { hostOptions, setup, until } from "./fair-room-fixture";
import { heartsRoomKit } from "./fair-table";

interface Seat {
  match: {
    current(): unknown;
    submit(action: never): unknown;
  } | null;
}

const viewOf = (room: Seat) => room.match?.current() as PlayerView | undefined;
/** 넘길 석 장을 고른다 */
const pass = (room: Seat) =>
  room.match?.submit(
    heartsNormalBot.decide(viewOf(room) as PlayerView, { seed: 9 }) as never,
  );
const idle = (room: { fair: unknown }) =>
  (room.fair as { device: { idle(): Promise<void> } }).device.idle();
const cards = (list: readonly string[] | null | undefined) =>
  [...(list ?? [])].sort();
/** 받은 석 장을 열어 카드를 낼 수 있다 */
const received = (room: Seat) =>
  until(() => viewOf(room)?.phase === "play", 5_000);

/** 첫 판(왼쪽으로 넘기기)의 넘길 카드를 고르는 화면까지 */
async function openRoom(
  guestCount: number,
  store?: ReturnType<typeof memoryHostStore>,
) {
  const tab = store ? reloadTab(store) : null;
  const room = await setup(guestCount, tab?.store);
  await room.host.start();
  await until(() =>
    [room.host as unknown as Seat, ...room.guests].every(
      (r) => viewOf(r as Seat)?.hand.length === 13,
    ),
  );
  expect(viewOf(room.host as never)?.direction).toBe("left");
  return { ...room, tab };
}

describe("방장이 넘긴 카드의 열쇠를 받을 참가자가 놓쳤다", () => {
  it("방장이 끊김을 알아채기 전에 보내 사라진 열쇠도 돌아오면 받는다", async () => {
    const { net, host, guests, incidents } = await openRoom(1);
    const guest = guests[0] as unknown as Seat;
    pass(guest);
    await until(
      () => host.match?.actionLog().some((e) => e.seat === 1) === true,
    );
    const line = losesUntilBack(host as never, (m) => m.k === "handover");
    pass(host as never);
    await until(() => line.count() > 0);
    await idle(host);
    net.disconnect("g0");
    await until(() => host.lobby().seats[1]?.connected === false);
    line.back();
    net.reconnect("g0");

    await received(guest);
    expect(cards(viewOf(guest)?.received)).toEqual(
      cards(viewOf(host as never)?.myPass),
    );
    expect(incidents).toEqual([]);
  });

  it("받을 참가자가 끊긴 사이 방장이 새로고침해도 돌아오면 받는다", async () => {
    const store = memoryHostStore();
    const { net, host, guests, incidents, clock, random, tab } = await openRoom(
      1,
      store,
    );
    const guest = guests[0] as unknown as Seat;
    pass(guest);
    await until(
      () => host.match?.actionLog().some((e) => e.seat === 1) === true,
    );
    net.disconnect("g0");
    await until(() => host.lobby().seats[1]?.connected === false);
    pass(host as never);
    await until(() => viewOf(host as never)?.phase === "play");
    await idle(host);
    const passed = cards(viewOf(host as never)?.myPass);
    net.disconnect("host");
    tab?.reload(host as never);
    const restore = store.load();
    const back = new HostRoom({
      transport: net.join("host1"),
      ...hostOptions(clock, store, undefined, random.child("reloaded")),
      ...(restore ? { restore } : {}),
    });
    closeWhenDone(back);
    net.reconnect("g0");
    await until(() => back.lobby().seats[1]?.connected === true);

    await received(guest);
    expect(cards(viewOf(guest)?.received)).toEqual(passed);
    expect(incidents).toEqual([]);
  });
});

describe("참가자가 다른 참가자에게 넘긴 카드의 열쇠를 놓쳤다", () => {
  /** 둘째 참가자가 끊긴 사이 첫째가 그 사람에게 넘긴다 */
  async function passedWhileAway(keeps = false) {
    const room = await openRoom(2);
    const { net, host } = room;
    const [from, to] = room.guests as unknown as [Seat, Seat];
    const stores = room.guests.map(() => {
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
    });
    if (keeps)
      for (const [i, g] of room.guests.entries())
        (g as unknown as { fairStore: unknown }).fairStore = stores[i];
    pass(to);
    await until(
      () => host.match?.actionLog().some((e) => e.seat === 2) === true,
    );
    net.disconnect("g1");
    await until(() => host.lobby().seats[2]?.connected === false);
    pass(host as never);
    pass(from);
    await until(() => viewOf(from)?.phase === "play");
    await idle(room.guests[0] as never);
    return { ...room, from, to, stores };
  }

  /** 참가자가 새로고침해 같은 자리로 돌아온다 */
  const reload = (
    {
      net,
      host,
      guests,
      clock,
      random,
      stores,
    }: Awaited<ReturnType<typeof passedWhileAway>>,
    i: 0 | 1,
  ) => {
    const old = guests[i];
    if (!old) throw new Error("참가자가 없다");
    const { token, secret } = old;
    net.disconnect(`g${i}`);
    old.leave();
    const fresh = new GuestRoom({
      kit: heartsRoomKit,
      transport: net.join(`g${i}-reloaded`),
      name: `손님${i}`,
      token,
      secret,
      fairStore: stores[i] as never,
      clock,
      testRandom: random.child(`reloaded/guest${i}`),
    });
    closeWhenDone(host, [fresh]);
    return fresh as unknown as Seat;
  };

  it("돌아오면 넘긴 참가자가 다시 보낸다", async () => {
    const { net, from, to, incidents } = await passedWhileAway();
    net.reconnect("g1");
    await received(to);
    expect(cards(viewOf(to)?.received)).toEqual(cards(viewOf(from)?.myPass));
    expect(incidents).toEqual([]);
  });

  it("받을 참가자가 새로고침해 새 연결로 돌아와도 받는다", async () => {
    const room = await passedWhileAway(true);
    const to = reload(room, 1);
    await received(to);
    expect(cards(viewOf(to)?.received)).toEqual(
      cards(viewOf(room.from)?.myPass),
    );
    expect(room.incidents).toEqual([]);
  });

  it("그사이 넘긴 참가자가 새로고침했어도 받는다", async () => {
    const room = await passedWhileAway(true);
    const passed = cards(viewOf(room.from)?.myPass);
    const from = reload(room, 0);
    await until(() => viewOf(from)?.phase === "play", 5_000);
    room.net.reconnect("g1");
    await received(room.to);
    expect(cards(viewOf(room.to)?.received)).toEqual(passed);
    expect(room.incidents).toEqual([]);
  });
});
