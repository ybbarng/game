// @vitest-environment node
// 하트 암호화방: 넘긴 카드의 열쇠는 받는 사람에게만 직접 보내, 놓친 것을 묶어 다시 보내는 기록에 없다. 어떻게 놓쳤든
// 받을 사람이 돌아오면 보낸 사람이 다시 보낸다
import { heartsNormalBot } from "@game/hearts-ai";
import type { PlayerView } from "@game/hearts-engine";
import { describe, expect, it } from "vitest";

import type { LocalMatchOptions } from "@/game/local-match";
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

type LocalOptions = Pick<
  LocalMatchOptions<never, never, never, never, never, never>,
  "waits"
>;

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
  /** 둘째 참가자가 끊긴 사이 첫째가 그 사람에게 넘긴다(`passes`가 거짓이면 첫째는 아직 넘기지 않는다) */
  async function passedWhileAway(keeps = false, passes = true) {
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
      for (const [i, g] of room.guests.entries()) {
        const kept = g as unknown as {
          fairStore: unknown;
          persistFair(): void;
        };
        kept.fairStore = stores[i];
        // 처음부터 두었으면 섞는 동안 이미 남겼을 것
        kept.persistFair();
      }
    pass(to);
    await until(
      () => host.match?.actionLog().some((e) => e.seat === 2) === true,
    );
    net.disconnect("g1");
    await until(() => host.lobby().seats[2]?.connected === false);
    // 예전 화면인 방장은 끊긴 사람을 기다리지 않고 마지막 넘기기를 넣는다
    const { options } = host.match as unknown as { options: LocalOptions };
    delete options.waits;
    pass(host as never);
    if (passes) {
      pass(from);
      await until(() => viewOf(from)?.phase === "play");
    }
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
    const { token, secret, startFacts } = old;
    net.disconnect(`g${i}`);
    old.leave();
    const fresh = new GuestRoom({
      kit: heartsRoomKit,
      transport: net.join(`g${i}-reloaded`),
      name: `손님${i}`,
      token,
      secret,
      startFacts,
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

  it("그사이 넘긴 참가자가 새로고침했어도, 모르는 연결이 거짓 열쇠를 쏟아 내도 받는다", async () => {
    const room = await passedWhileAway(true);
    // 받을 사람이 돌아오면 넘긴 사람보다 먼저 보낸다
    const stranger = room.net.join("stranger");
    stranger.onPeerJoin((id) => {
      if (id !== "g1") return;
      for (let i = 0; i < 60; i++)
        stranger.send({ t: "fp", k: "handover", deal: 0, keys: [] }, id);
    });
    const passed = cards(viewOf(room.from)?.myPass);
    const from = reload(room, 0);
    await until(() => viewOf(from)?.phase === "play", 5_000);
    room.net.reconnect("g1");
    await received(room.to);
    expect(cards(viewOf(room.to)?.received)).toEqual(passed);
    expect(room.incidents).toEqual([]);
  });

  it("받을 참가자가 끊긴 뒤 넘기는 참가자가 새로고침하고 넘겨도, 돌아오면 받는다", async () => {
    const room = await passedWhileAway(true, false);
    const from = reload(room, 0);
    await until(() => viewOf(from)?.phase === "passing", 5_000);
    pass(from);
    await until(() => viewOf(from)?.phase === "play", 5_000);
    const passed = cards(viewOf(from)?.myPass);
    room.net.reconnect("g1");
    await received(room.to);
    expect(cards(viewOf(room.to)?.received)).toEqual(passed);
    expect(room.incidents).toEqual([]);
  });

  it("새로고침한 참가자가 넘긴 열쇠가 먼저 오고 그 자리의 새 연결을 모르는 대기실 정보가 이어 와도 받는다", async () => {
    const room = await passedWhileAway(true);
    const passed = cards(viewOf(room.from)?.myPass);
    const from = reload(room, 0);
    await until(() => viewOf(from)?.phase === "play", 5_000);
    const { transport } = room.host;
    const send = transport.send.bind(transport);
    let late = true;
    transport.send = (message, to) => {
      const m = message as { t?: string; lobby?: { seats: object[] } };
      if (!late || m.t !== "lobby" || to !== "g1") return send(message, to);
      const seats = m.lobby?.seats.map((s) => {
        if ((s as { seat: number }).seat !== 1) return s;
        const { peerId: _, ...rest } = s as { peerId?: string };
        return { ...rest, connected: false };
      });
      send({ ...m, lobby: { ...m.lobby, seats } }, to);
    };
    let keys = 0;
    room.guests[1]?.transport.onMessage((m) => {
      if ((m as { k?: string }).k === "handover") keys++;
    });
    room.net.reconnect("g1");
    await until(() => keys > 0);
    const tell = () =>
      transport.send({ t: "lobby", lobby: room.host.lobby() } as never, "g1");
    let told = 0;
    room.guests[1]?.on("lobby", () => told++);
    tell();
    await until(() => told > 0);
    late = false;
    tell();
    await received(room.to);
    expect(cards(viewOf(room.to)?.received)).toEqual(passed);
    expect(room.incidents).toEqual([]);
  });

  describe("고친 방장이 받을 사람의 연결을 자기 것으로 바꿔 알리면, 넘긴 참가자는 열쇠를 보내지 않는다", () => {
    /** 넘긴 참가자에게만 받을 사람의 연결을 `mine`으로 알린다. 그 참가자가 `mine`에 보낸 열쇠를 모은다 */
    const claimSeat = (
      { net, host }: Awaited<ReturnType<typeof passedWhileAway>>,
      mine: string,
    ) => {
      const got: unknown[] = [];
      const second = net.join("host-second");
      for (const transport of [host.transport, second])
        transport.onMessage((m, sender) => {
          const { k, to } = m as { k?: string; to?: number };
          if (sender.startsWith("g0") && k === "handover" && to === 2)
            got.push(m);
        });
      let told = 0;
      const send = host.transport.send.bind(host.transport);
      host.transport.send = (message, to) => {
        const m = message as { t?: string; lobby?: { seats: object[] } };
        if (m.t !== "lobby" || !to?.startsWith("g0")) return send(message, to);
        told++;
        const seats = m.lobby?.seats.map((s) =>
          (s as { seat: number }).seat === 2
            ? { ...s, connected: true, peerId: mine }
            : s,
        );
        send({ ...m, lobby: { ...m.lobby, seats } }, to);
      };
      return { got, told: () => told };
    };

    it.each([
      ["방장의 연결", "host"],
      ["방장이 하나 더 연 연결", "host-second"],
    ])("%s", async (_name, mine) => {
      const room = await passedWhileAway();
      const claim = claimSeat(room, mine);
      room.net.reconnect("g1");
      // 받을 사람은 넘긴 사람이 아는 연결로 돌아왔지만, 대기실 정보로는 그 자리가 아니다
      await until(() => room.host.lobby().seats[2]?.connected === true);
      await until(() => claim.told() > 0);
      await idle(room.guests[0] as never);
      expect(claim.got).toEqual([]);
    });

    it("넘긴 참가자가 새로고침한 뒤에도", async () => {
      const room = await passedWhileAway(true);
      const claim = claimSeat(room, "host-second");
      const from = reload(room, 0);
      await until(() => viewOf(from)?.phase === "play", 5_000);
      await idle(from as never);
      expect(claim.told()).toBeGreaterThan(0);
      expect(claim.got).toEqual([]);
    });
  });

  it("받을 참가자가 새로고침해 새 연결로 돌아오면 보내지 않는다(고친 방장이 바꿔 알린 것과 가를 수 없다)", async () => {
    const room = await passedWhileAway(true);
    const got: unknown[] = [];
    const { net } = room;
    const join = net.join.bind(net);
    net.join = (id) => {
      const transport = join(id);
      transport.onMessage((m, sender) => {
        if (sender === "g0" && (m as { k?: string }).k === "handover")
          got.push(m);
      });
      return transport;
    };
    reload(room, 1);
    await until(
      () => room.guests[0]?.lobby?.seats[2]?.peerId === "g1-reloaded",
      5_000,
    );
    await idle(room.guests[0] as never);
    expect(got).toEqual([]);
  });
});
