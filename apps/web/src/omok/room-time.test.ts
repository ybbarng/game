// @vitest-environment node
import { ManualClock } from "@game/fair-play";
import { omokBotFor } from "@game/omok-ai";
import { type OmokRules, pointAt } from "@game/omok-engine";
import { afterEach, describe, expect, it, vi } from "vitest";

import { memoryFairStore } from "@/hwatu/fair-room-fixture";
import { type AuditResult, GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { type HostRestore, memoryHostStore } from "@/net/host-store";
import { reloadTab } from "@/net/reload-tab";
import { roomRandom } from "@/net/room-random-fixture";
import { MemoryNetwork } from "@/net/transport";

import { omokKit } from "./kit";

const FAST: OmokRules = { variant: "standard", winsToFinish: 1, time: "fast" };
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** 조건이 맞을 때까지 기다린다. 상한은 멈춘 시험을 잡는 안전장치일 뿐이다 */
async function until(condition: () => boolean): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 50_000)
      throw new Error("조건을 기다리다 시간이 지났다");
    await flush();
  }
}

describe("오목 온라인 방의 개인 시간", () => {
  it("방장 시계가 참가자의 시간패를 기록하고, 참가자의 판 끝 검증을 통과한다", async () => {
    const clock = new ManualClock();
    const net = new MemoryNetwork();
    // 방장·참가자 비밀 값을 정해 공동 시드(흑백·컴퓨터 수)가 실행마다 같다
    const random = roomRandom("omok-time");
    const host = new HostRoom({
      kit: omokKit,
      transport: net.join("host"),
      clock,
      hostName: "방장",
      rules: FAST,
      bot: omokBotFor(1),
      botLevel: 1,
      testRandom: random.host,
    });
    const guest = new GuestRoom({
      kit: omokKit,
      transport: net.join("a"),
      clock,
      name: "철수",
      token: null,
      testRandom: random.guest(0),
    });
    await until(() => guest.seat !== null && guest.lobby !== null);
    const audits: AuditResult[] = [];
    guest.on("audit", (r) => audits.push(r));
    await host.start();
    await until(() => guest.match !== null);
    const match = host.match;
    if (!match) throw new Error("시작하지 않았다");

    // 먼저 두는 쪽이 한 수씩 둔다(쓴 시간은 방장 시계가 싣는다).
    const points = ["H8", "H9", "G8"];
    for (const name of points) {
      await until(
        () =>
          match.current().decision !== null ||
          guest.match?.current().decision !== null,
      );
      clock.advance(5_000);
      const action = { type: "place" as const, at: pointAt(name) };
      if (match.current().decision) match.submit(action);
      else guest.match?.submit(action);
      await until(
        () => match.current().moves.length >= points.indexOf(name) + 1,
      );
    }
    // 참가자 차례가 올 때까지 두고, 참가자 시간이 다 지나게 한다.
    if (match.current().decision) {
      clock.advance(1_000);
      match.submit({ type: "place", at: pointAt("J10") });
    }
    await until(() => guest.match?.current().decision !== null);
    const seat = guest.seat as number;
    const left = match.current().clocks?.[seat];
    expect(left?.main).toBeLessThan(180_000);
    // 시간패가 걸리는 순간까지만 감는다(더 감으면 참가자 기기가 시간패 화면을 그만큼 늦게 받은 것이 된다).
    clock.advance((left?.main ?? 0) + (left?.periods ?? 0) * 30_000 + 1);
    await until(() => match.current().result !== null);
    expect(match.current().result).toEqual({ kind: "time", seat: 0 });
    await until(() => guest.match?.current().result !== null);

    host.finish();
    await until(() => audits.length === 1);
    expect(audits).toEqual([{ ok: true }]);
  });
});

/**
 * 방장 기기와 참가자 기기의 시계를 따로 둔다. 방장 시계만 더 감으면 방장이 실제보다 시간이 더 지났다고 적는 것
 * (조작한 방장)이고, 둘을 같이 감으면 정직한 방장이다
 */
async function twoClocks() {
  const hostClock = new ManualClock();
  const guestClock = new ManualClock();
  const net = new MemoryNetwork();
  // 방장·참가자 비밀 값을 정해 공동 시드(흑백)가 실행마다 같다
  const random = roomRandom("omok-time");
  const store = memoryHostStore();
  const fairStore = memoryFairStore();
  let tab = reloadTab(store);
  const openHost = (id: string, restore?: HostRestore) =>
    new HostRoom({
      kit: omokKit,
      transport: net.join(id),
      clock: hostClock,
      hostName: "방장",
      rules: FAST,
      testRandom: restore ? random.host.child(id) : random.host,
      store: tab.store,
      ...(restore ? { restore } : {}),
    });
  let host = openHost("host");
  const audits: AuditResult[] = [];
  const openGuest = (
    id: string,
    old?: Pick<GuestRoom, "token" | "secret" | "startFacts">,
  ) => {
    const room = new GuestRoom({
      kit: omokKit,
      transport: net.join(id),
      clock: guestClock,
      name: "철수",
      token: old?.token ?? null,
      ...(old ? { secret: old.secret, startFacts: old.startFacts } : {}),
      fairStore,
      testRandom: random.guest(old ? 1 : 0),
    });
    room.on("audit", (r) => audits.push(r));
    return room;
  };
  let guest = openGuest("a");
  await until(() => guest.seat !== null && guest.lobby !== null);
  await host.start();
  await until(() => guest.match !== null);
  const match = host.match;
  if (!match) throw new Error("시작하지 않았다");
  const seat = guest.seat as number;
  const linked = (on: boolean) =>
    until(() => host.lobby().seats[seat]?.connected === on);
  /** 두 기기 시계를 옮긴다(`guestMs`를 따로 주면 참가자 시계는 그만큼) */
  const pass = (hostMs: number, guestMs = hostMs) => {
    hostClock.advance(hostMs);
    guestClock.advance(guestMs);
  };
  /** 지금 차례인 쪽이 한 수 두고 그 화면이 참가자에게 닿을 때까지 기다린다 */
  const place = async (name: string) => {
    const now = host.match ?? match;
    const moves = now.current().moves.length;
    const action = { type: "place" as const, at: pointAt(name) };
    if (now.current().decision) now.submit(action);
    else guest.match?.submit(action);
    await until(() => guest.match?.current().moves.length === moves + 1);
  };
  const guestTurn = () => guest.match?.current().decision !== null;
  let heard = 0;
  /** 이 게임의 판 끝 검증 결과 */
  const audit = async () => {
    await until(() => guest.match?.current().result != null);
    host.finish();
    await until(() => audits.length > heard);
    return audits[heard++];
  };
  const again = async () => {
    await host.rematch();
    await until(() => guest.match?.current().moves.length === 0);
  };
  return {
    get guest() {
      return guest;
    },
    match,
    seat,
    pass,
    place,
    guestTurn,
    /** 방장 차례가 아니면 참가자가 한 수 둬 방장 차례로 만든다 */
    toHostTurn: async () => {
      if (!guestTurn()) return;
      pass(2_000);
      await place("H8");
    },
    audit,
    again,
    disconnect: () => {
      net.disconnect("a");
      return linked(false);
    },
    reconnect: () => {
      net.reconnect("a");
      return linked(true);
    },
    /** 방장의 환영만 참가자에게 늦게 닿는다. `deliver`를 부르면 그때까지의 것이 한꺼번에 닿는다 */
    lateWelcomes: () => {
      const { transport } = host;
      const { send } = transport;
      const late: (() => void)[] = [];
      transport.send = (message, to) => {
        if ((message as { t?: string }).t !== "welcome") send(message, to);
        else late.push(() => send(message, to));
      };
      return {
        count: () => late.length,
        deliver: () => {
          transport.send = send;
          for (const arrive of late) arrive();
        },
      };
    },
    reloadGuest: async () => {
      net.disconnect("a");
      guest.leave();
      await linked(false);
      guest = openGuest("a-reloaded", guest);
      await until(() => guest.match !== null);
    },
    saved: () => structuredClone(store.load()) as HostRestore,
    /** 방장이 저장본 `saved`로 돌아온다 */
    reloadHost: async (saved: HostRestore) => {
      net.disconnect("host");
      tab.reload(host);
      tab = reloadTab(store);
      host = openHost("host-reloaded", saved);
      await linked(true);
      const moves = host.match?.current().moves.length;
      await until(() => guest.match?.current().moves.length === moves);
    },
  };
}

/**
 * 참가자가 마지막 초읽기 30초만 남긴 뒤 연결이 끊겼다 이어진다. 방장의 환영은 늦고, 방장이 한 수 둔 화면은 먼저 닿아
 * 참가자의 차례다
 */
async function lastPeriod(room: Awaited<ReturnType<typeof twoClocks>>) {
  if (!room.guestTurn()) await room.place("H8");
  room.pass(245_000);
  await room.place("H9");
  const welcomes = room.lateWelcomes();
  await room.disconnect();
  await room.reconnect();
  room.pass(2_000);
  room.match.submit({ type: "place", at: pointAt("G8") });
  await flush();
  return welcomes;
}

/** 이 자리가 지금부터 쓸 수 있는 시간을 다 쓰는 순간(시간패가 걸린다) */
const flagIn = (clock: { main: number; periods: number } | undefined) =>
  (clock?.main ?? 0) + (clock?.periods ?? 0) * 30_000 + 1;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("손님 시계 확인: 방장이 적은 시간을 참가자 기기가 맞춰 본다", () => {
  it("정직한 방장: 두 기기 시계가 함께 가면 시간패까지 둔 판도 검증을 통과한다", async () => {
    const room = await twoClocks();
    for (const name of ["H8", "H9", "G8", "G9"]) {
      room.pass(4_000);
      await room.place(name);
    }
    if (!room.guestTurn()) {
      room.pass(1_000);
      await room.place("F8");
    }
    room.pass(flagIn(room.match.current().clocks?.[room.seat]));
    expect(await room.audit()).toEqual({ ok: true });
    expect(room.match.current().result).toEqual({
      kind: "time",
      seat: 1 - room.seat,
    });
  });

  it("조작한 방장: 참가자가 10초만 생각했는데 시간패를 적으면 참가자 검증이 받아들이지 않는다", async () => {
    const room = await twoClocks();
    if (!room.guestTurn()) {
      room.pass(2_000);
      await room.place("H8");
    }
    // 방장 시계만 시간패까지 감는다: 참가자 기기에서는 10초가 지났다.
    room.pass(flagIn(room.match.current().clocks?.[room.seat]), 10_000);
    const result = await room.audit();
    expect(room.match.current().result).toEqual({
      kind: "time",
      seat: 1 - room.seat,
    });
    expect(result).toMatchObject({
      ok: false,
      reason: expect.stringMatching(
        new RegExp(`${room.seat}번 자리 시간을 .*많이 적었어요`),
      ),
    });
  });

  it("조작한 방장: 자기 차례에 1분을 쓰고 1초로 적으면 참가자 검증이 받아들이지 않는다", async () => {
    const room = await twoClocks();
    if (room.guestTurn()) {
      room.pass(2_000);
      await room.place("H8");
    }
    room.pass(1_000, 60_000);
    await room.place("H9");
    room.guest.match?.submit({ type: "resign" });
    expect(await room.audit()).toMatchObject({
      ok: false,
      reason: expect.stringMatching(
        new RegExp(`${1 - room.seat}번 자리 시간을 .*적게 적었어요`),
      ),
    });
  });

  it("화면이 가려진 참가자는 한 판 더에서도 차례의 시간을 재지 않는다", async () => {
    vi.stubGlobal(
      "document",
      Object.assign(new EventTarget(), { hidden: true }),
    );
    const room = await twoClocks();
    room.guest.match?.submit({ type: "resign" });
    await room.audit();
    await room.again();
    // 가려진 참가자 기기는 멈춰 있다가 화면을 한꺼번에 받는다
    for (const name of ["H8", "H9"]) {
      room.pass(60_000, 0);
      await room.place(name);
    }
    room.guest.match?.submit({ type: "resign" });
    expect(await room.audit()).toEqual({ ok: true });
  });

  it("방장과 끊겼다 이어진 차례는 재지 않는다(그사이 닿은 시각을 믿을 수 없다)", async () => {
    const room = await twoClocks();
    if (room.guestTurn()) {
      room.pass(2_000);
      await room.place("H8");
    }
    // 방장 차례에 참가자 기기가 끊겼다 이어진다. 그사이 두 시계가 어긋나도(기기가 잠듦) 잡지 않는다.
    await room.disconnect();
    room.pass(1_000, 30_000);
    await room.reconnect();
    await room.place("H9");
    room.guest.match?.submit({ type: "resign" });
    expect(await room.audit()).toEqual({ ok: true });
  });
});

describe("다시 이어진 방의 시간 확인", () => {
  it("끊긴 사이 방장이 둔 수를 20초 뒤에 받은 참가자", async () => {
    const room = await twoClocks();
    await room.toHostTurn();
    await room.disconnect();
    room.pass(2_000);
    room.match.submit({ type: "place", at: pointAt("H9") });
    room.pass(20_000);
    await room.reconnect();
    room.pass(3_000);
    await room.place("G8");
    await room.place("G9");
    room.guest.match?.submit({ type: "resign" });
    expect(await room.audit()).toEqual({ ok: true });
  });

  it("방장의 환영이 늦게 닿아도, 그사이 방장이 바르게 적은 시간은 통과한다", async () => {
    const room = await twoClocks();
    const welcomes = await lastPeriod(room);
    room.pass(30_001);
    await until(() => room.match.current().result !== null);
    // 참가자가 10초마다 다시 청해, 환영 여럿이 잇달아 닿는다
    await until(() => welcomes.count() > 1);
    welcomes.deliver();
    expect(await room.audit()).toEqual({ ok: true });
  });

  it("환영을 기다리는 사이 화면을 껐다 켜도, 방장이 바르게 적은 시간은 통과한다", async () => {
    const screen = Object.assign(new EventTarget(), { hidden: false });
    vi.stubGlobal("document", screen);
    const show = (shown: boolean) => {
      screen.hidden = !shown;
      screen.dispatchEvent(new Event("visibilitychange"));
    };
    const room = await twoClocks();
    const welcomes = await lastPeriod(room);
    // 꺼 둔 기기는 깨어난 뒤에야 다음 화면을 받는다
    show(false);
    room.pass(30_001, 50_001);
    show(true);
    await until(() => room.match.current().result !== null);
    await until(() => welcomes.count() > 1);
    welcomes.deliver();
    expect(await room.audit()).toEqual({ ok: true });
  });

  it("20초 생각하다 새로고침하고 둔 참가자", async () => {
    const room = await twoClocks();
    await room.toHostTurn();
    room.pass(2_000);
    await room.place("H9");
    room.pass(20_000);
    await room.reloadGuest();
    room.pass(3_000);
    await room.place("G8");
    await room.place("G9");
    room.guest.match?.submit({ type: "resign" });
    expect(await room.audit()).toEqual({ ok: true });
  });

  it("새로고침한 참가자도 그 차례의 시간이 20초 더 적혔으면 받아들이지 않는다", async () => {
    const room = await twoClocks();
    await room.toHostTurn();
    await room.place("H9");
    room.pass(25_000, 5_000);
    await room.reloadGuest();
    await room.place("G8");
    await room.place("G9");
    room.guest.match?.submit({ type: "resign" });
    expect(await room.audit()).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/20\.0초 많이 적었어요/),
    });
  });

  it("초읽기에서 새로고침한 방장이 같은 수를 더 오래 생각하고 다시 둔 대국", async () => {
    const room = await twoClocks();
    await room.toHostTurn();
    // 방장이 기본 시간을 다 써 초읽기에 들어간다
    room.pass(181_000);
    await room.place("H9");
    room.pass(2_000);
    await room.place("G8");
    const saved = room.saved();
    room.pass(3_000);
    await room.place("G9");
    await room.reloadHost(saved);
    room.pass(20_000);
    await room.place("G9");
    room.guest.match?.submit({ type: "resign" });
    expect(await room.audit()).toEqual({ ok: true });
  });
});
