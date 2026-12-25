// @vitest-environment node

import { intermediateBot } from "@game/mighty-ai";
import { describe, expect, it } from "vitest";

import { mightyRoomKit } from "@/game/mighty-fair-table";

import { resultOf } from "./fold-start-fixture";
import { type AuditResult, START_UNHEARD } from "./guest-room";
import { HostRoom } from "./host-room";
import { memoryHostStore } from "./host-store";
import type { HostMessage } from "./protocol";
import { reloadTab } from "./reload-tab";
import {
  inside,
  openRoom,
  random,
  rules,
  type StartRoom,
  type Tell,
  until,
} from "./start-room-fixture";

const renamed: Tell = (lobby) => ({
  ...lobby,
  seats: lobby.seats.map((s) =>
    s.kind === "bot" ? s : { ...s, name: s.seat === 0 ? "철수" : "방장" },
  ),
});

/** 비밀 값을 다 받고 첫 화면을 보내기 전에 부른다 */
function beforeFirstScreen(room: StartRoom, act: () => Promise<void> | void) {
  const host = inside(room.host);
  const wait = host.waitForReveals.bind(room.host);
  host.waitForReveals = async () => {
    await wait();
    await act();
  };
}

/** 이 연결의 환영 서명을 붙잡는다 */
function holdWelcome(room: StartRoom, id: string) {
  const host = inside(room.host);
  const welcome = host.welcome.bind(room.host);
  let release = () => {};
  const open = new Promise<void>((resolve) => {
    release = resolve;
  });
  const state = { held: false, release: () => release() };
  host.welcome = async (peerId, ...rest) => {
    if (peerId === id) {
      state.held = true;
      await open;
    }
    return welcome(peerId, ...rest);
  };
  return state;
}

/** 이 자리 사람이 지금 게임의 약속을 냈다 */
const committed = (room: StartRoom, seat: number) =>
  until(() => !!inside(room.host).guests.get(seat)?.commit);

const auditsOf = (guest: ReturnType<StartRoom["sit"]>) => {
  const audits: AuditResult[] = [];
  guest.on("audit", (r) => audits.push(r));
  return audits;
};

describe("시드는 시작할 때 처음 들은 약속으로만 센다", () => {
  it("값을 내지 못하고 나간 사람의 약속을 빼고 다시 알려도 문제없이 끝난다", async () => {
    const room = await openRoom();
    const leaver = await room.join("b", "영희");
    const send = room.host.transport.send;
    let told = 0;
    room.host.transport.send = (message, to) => {
      if ((message as HostMessage).t === "started") {
        leaver.leave();
        told++;
      }
      send(message, to);
    };
    await room.start();
    const before = told;
    room.net.disconnect("a");
    await until(() => room.host.lobby().seats[1]?.connected === false);
    room.net.reconnect("a");
    await until(() => told > before);
    expect(room.a.startFacts?.commitments.map((c) => c.seat)).toEqual([
      0, 1, 2,
    ]);
    expect(await room.finish()).toEqual([{ ok: true }]);
  });
});

describe("시작할 때 들은 값은 자리를 다시 알려도 남는다", () => {
  it("새 게임을 준비하는 사이 나갔다가 새 자리에 앉은 사람은 문제로 짚지 않고, 확인하지 못했다고 알린다", async () => {
    const room = await openRoom();
    await room.join("b", "영희");
    await room.start();
    await room.end();
    const { token, secret } = room.a;
    const startFacts = room.a.keptStart;
    // 방장은 끊긴 영희의 새 약속을 기다린다.
    room.net.disconnect("b");
    await until(() => room.host.lobby().seats[2]?.connected === false);
    void resultOf(room.host.rematch());
    await until(() => room.host.gameNo === 2);
    room.a.leave();
    await until(() => room.host.lobby().seats[1]?.kind === "bot");
    const again = room.sit("a-again", {
      token,
      secret,
      ...(startFacts !== undefined ? { startFacts } : {}),
    });
    const audits = auditsOf(again);
    await committed(room, 1);
    await until(() => {
      room.clock.advance(1_000);
      return again.match !== null;
    });
    room.host.abandon();
    await until(() => audits.length > 0);
    expect(audits).toEqual([{ ok: true, unchecked: START_UNHEARD }]);
    // 앞 게임에 낸 비밀 값을 다시 쓰지 않는다.
    expect(again.secret).not.toBe(secret);
  });

  /** 철수가 시작을 듣고 비밀 값을 내기 전에 끊겨 첫 게임을 철수 없이 했고, 방장은 다음 게임의 약속을 모은다 */
  async function leftOutOfFirst() {
    const room = await openRoom();
    const b = await room.join("b", "영희");
    const send = room.a.transport.send.bind(room.a.transport);
    room.a.transport.send = (message, to) => {
      if ((message as { t?: string }).t !== "reveal") send(message, to);
    };
    const starting = room.host.start();
    await until(() => room.a.startFacts !== null);
    room.net.disconnect("a");
    await until(() => {
      room.clock.advance(100);
      return b.match !== null;
    });
    await starting;
    const ended = auditsOf(b);
    room.host.abandon();
    await until(() => ended.length > 0);
    room.net.disconnect("b");
    await until(() => room.host.lobby().seats[2]?.connected === false);
    // 시작을 기다리는 채로 끝나는 시험이 있다
    void resultOf(room.host.rematch());
    await until(() => room.host.gameNo === 2);
    room.a.transport.send = send;
    return room;
  }

  it.each([
    ["새로고침해", true],
    ["화면을 켜 둔 채", false],
  ])("앞 게임에 빠진 사람이 %s 다시 앉는다", async (_, reloaded) => {
    const room = await leftOutOfFirst();
    const { token, secret, keptStart: startFacts } = room.a;
    if (!reloaded) room.net.reconnect("a");
    const again = reloaded
      ? room.sit("a-again", {
          token,
          secret,
          ...(startFacts !== undefined ? { startFacts } : {}),
        })
      : room.a;
    const audits = auditsOf(again);
    await committed(room, 1);
    await until(() => {
      room.clock.advance(1_000);
      return again.match !== null;
    });
    room.host.abandon();
    await until(() => audits.length > 0);
    expect(audits).toEqual([{ ok: true, unchecked: START_UNHEARD }]);
    // 앞 게임에 낸 비밀 값을 다시 쓰지 않는다.
    expect(again.secret).not.toBe(secret);
  });

  it("새 약속을 받지 않는 예전 화면의 방장이면, 새로 앉은 사람은 그 게임에 끼지 않고 방장도 짚지 않는다", async () => {
    const room = await leftOutOfFirst();
    const again = room.a;
    const send = again.transport.send.bind(again.transport);
    again.transport.send = (message, to) => {
      const { used: _, ...rest } = message as { used?: boolean };
      send(rest, to);
    };
    const audits = auditsOf(again);
    let full = 0;
    again.on("full", () => full++);
    room.net.reconnect("a");
    await until(() => again.seat !== null && again.startFacts === null);
    room.clock.advance(31_000);
    await until(() => full > 0);
    expect(audits).toEqual([]);
  });

  it("끊긴 사이 컴퓨터 자리에 새 사람이 앉고 시작해도, 돌아온 사람은 방장을 짚지 않는다", async () => {
    const room = await openRoom();
    await room.join("b", "영희");
    await room.start();
    await room.end();
    room.audits.length = 0;
    room.net.disconnect("b");
    await until(() => room.host.lobby().seats[2]?.connected === false);
    void resultOf(room.host.rematch());
    await until(() => room.a.gameNo === 2);
    await committed(room, 1);
    room.net.disconnect("a");
    await until(() => room.host.lobby().seats[1]?.connected === false);
    const c = room.sit("c", { name: "민수", testRandom: random.guest(2) });
    await until(() => c.seat === 3);
    room.clock.advance(31_000);
    await until(() => room.host.told);
    room.net.reconnect("a");
    await until(() => room.a.match !== null);
    expect(await room.finish()).toEqual([{ ok: true }]);
  });

  it("값을 기다리는 사이 한 사람이 나가고 다른 사람이 새로고침해도 방장을 짚지 않는다", async () => {
    const room = await openRoom();
    const b = await room.join("b", "영희");
    const first = room.a;
    beforeFirstScreen(room, () =>
      until(() => room.a !== first && room.a.startFacts !== null),
    );
    const send = b.transport.send.bind(b.transport);
    b.transport.send = (message, to) => {
      if ((message as { t?: string }).t !== "reveal") send(message, to);
    };
    const starting = room.host.start();
    await until(() => room.a.startFacts !== null && b.startFacts !== null);
    b.leave();
    await until(() => room.host.lobby().seats[2]?.kind === "bot");
    // 남긴 값이 없는 새로고침이라 다시 들은 시작이 처음 들은 것이 된다.
    await room.reload("nothing");
    await starting;
    expect(await room.finish()).toEqual([
      { ok: true, unchecked: START_UNHEARD },
    ]);
  });

  it("새 게임에 함께하지 못한 사람은 방장이 새로고침한 뒤에 돌아와도 앞 게임을 확인한 결과부터 듣고 앉는다", async () => {
    const store = memoryHostStore();
    const tab = reloadTab(store);
    const room = await openRoom({ store: tab.store });
    await room.join("b", "영희");
    await room.start();
    await room.end();
    const { token, secret } = room.a;
    const startFacts = room.a.keptStart;
    // 철수가 스스로 나가 새 게임에 자리가 없고, 방장은 영희의 새 약속을 기다리다 새로고침한다.
    room.a.leave();
    await until(() => room.host.lobby().seats[1]?.connected === false);
    room.net.disconnect("b");
    await until(() => room.host.lobby().seats[2]?.connected === false);
    void resultOf(room.host.rematch());
    await until(() => store.data.saved?.gameNo === 2);
    tab.reload(room.host);
    const host = new HostRoom({
      kit: mightyRoomKit,
      transport: room.net.join("host2"),
      clock: room.clock,
      hostName: "방장",
      rules,
      revealTimeoutMs: 300,
      bot: intermediateBot,
      botLevel: 1,
      testRandom: random.host,
      store,
      restore: store.load() as NonNullable<ReturnType<typeof store.load>>,
    });
    await host.fingerprint();
    const again = room.sit("a-again", {
      token,
      secret,
      ...(startFacts !== undefined ? { startFacts } : {}),
    });
    const heard: unknown[] = [];
    again.on("audit", (result) => heard.push(result));
    again.on("full", () => heard.push("자리 없음"));
    await until(() => again.seat !== null && again.gameNo === 2);
    expect(heard).toEqual([{ ok: true }]);
    expect(host.lobby().seats[1]?.kind).toBe("guest");
    host.close();
  });

  it("들은 값을 남기지 않던 화면의 대기실에서 새로고침해도 예전 방장과 함께 시작한다", async () => {
    const room = await openRoom();
    const { token, secret } = room.a;
    room.a.leave();
    await until(() => room.host.lobby().seats[1]?.kind === "bot");
    const again = room.sit("a-again", { token, secret });
    const audits = auditsOf(again);
    // 예전 방장은 이미 쓴 값인지를 모른다.
    const send = again.transport.send.bind(again.transport);
    again.transport.send = (message, to) => {
      const { used: _, ...rest } = message as { used?: boolean };
      send(rest, to);
    };
    await until(() => again.seat !== null && again.lobby !== null);
    void resultOf(room.host.start());
    await until(() => again.match !== null);
    room.host.abandon();
    await until(() => audits.length > 0);
    expect(audits).toEqual([{ ok: true, unchecked: START_UNHEARD }]);
  });

  it("새 약속이 닿기 전에 새로고침한 사람도 함께 시작한다", async () => {
    const room = await leftOutOfFirst();
    const again = room.a;
    const send = again.transport.send.bind(again.transport);
    again.transport.send = (message, to) => {
      if ((message as { t?: string }).t !== "recommit") send(message, to);
    };
    const old = again.secret;
    room.net.reconnect("a");
    await until(() => again.secret !== old);
    void room.reload("facts");
    const audits = auditsOf(room.a);
    await committed(room, 1);
    await until(() => {
      room.clock.advance(1_000);
      return room.a.match !== null;
    });
    room.host.abandon();
    await until(() => audits.length > 0);
    expect(audits).toEqual([{ ok: true, unchecked: START_UNHEARD }]);
  });

  it("들은 값을 남기지 못한 참가자는 두 번 새로고침해도 확인하지 못했다고 알린다", async () => {
    const room = await openRoom();
    await room.start();
    await room.reload("nothing");
    await room.reload("facts");
    expect(await room.finish()).toEqual([
      { ok: true, unchecked: START_UNHEARD },
    ]);
  });

  it("이름은 게임이 끝날 때까지 시작할 때 들은 것으로 보인다", async () => {
    const room = await openRoom({ after: renamed });
    await room.start();
    await until(() => room.a.lobby?.started === true);
    expect(room.a.lobby?.seats.slice(0, 2).map((s) => s.name)).toEqual([
      "방장",
      "철수",
    ]);
  });

  it("새로고침한 참가자에게 끝 기록 없이 새 게임을 알리면 문제로 알린다", async () => {
    const room = await openRoom();
    await room.start();
    (room.host as unknown as { missedBy(): unknown[] }).missedBy = () => [
      { t: "rematch", gameNo: 2 },
    ];
    void room.reload("facts");
    await until(() => room.audits.length > 0);
    expect(room.audits).toEqual([
      {
        ok: false,
        reason: "방장이 판 끝 기록을 공개하지 않고 새 게임을 시작했어요.",
      },
    ]);
  });
});

describe("정직한 방장", () => {
  it("시작부터 알리고 자리를 나중에 알리는 예전 화면의 방장과도, 값을 기다리는 사이 새로고침한 사람이 문제없이 끝낸다", async () => {
    const room = await openRoom();
    const host = room.host as unknown as { missedBy(...a: unknown[]): unknown };
    const missedBy = host.missedBy.bind(room.host);
    host.missedBy = (...args) => {
      const [lobby, started, ...rest] = missedBy(...args) as HostMessage[];
      expect([lobby?.t, started?.t]).toEqual(["lobby", "started"]);
      return [started, lobby, ...rest];
    };
    // 새로고침하기 전의 철수에게는 시작이 닿지 않았다.
    const send = room.host.transport.send;
    let told = false;
    room.host.transport.send = (message, to) => {
      if ((message as HostMessage).t !== "started" || told)
        return send(message, to);
      told = true;
    };
    const starting = room.host.start();
    await until(() => told);
    await room.reload("facts");
    await starting;
    expect(inside(room.host).guests.get(1)).toMatchObject({
      secret: room.a.secret,
    });
    expect(await room.finish()).toEqual([{ ok: true }]);
  });

  it("게임이 끝난 뒤 새로고침한 참가자도 문제없이 확인한다", async () => {
    const room = await openRoom();
    await room.start();
    await room.end();
    room.audits.length = 0;
    await room.reload("facts");
    await until(() => room.audits.length > 0);
    expect(room.audits).toEqual([{ ok: true }]);
  });

  it("시작하는 순간 들어온 사람도 함께 시작하고 모두 문제없이 끝난다", async () => {
    const room = await openRoom();
    const late = holdWelcome(room, "b");
    const b = room.sit("b", { name: "영희", testRandom: random.guest(1) });
    const audits = auditsOf(b);
    await until(() => late.held);
    const starting = room.start();
    // 시작을 누른 일이 먼저 나아가게 한다.
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
    late.release();
    await starting;
    expect(room.a.startFacts?.seats[2]).toMatchObject({
      kind: "guest",
      name: "영희",
    });
    await room.finish();
    await until(() => audits.length > 0);
    expect([room.audits, audits]).toEqual([[{ ok: true }], [{ ok: true }]]);
  });

  it("들어오는 일을 마치지 못한 사람은 앉히지 않고 시작한다", async () => {
    const room = await openRoom();
    const late = holdWelcome(room, "b");
    const b = room.sit("b", { name: "영희", testRandom: random.guest(1) });
    await until(() => late.held);
    const starting = room.start();
    await until(() => {
      room.clock.advance(1_000);
      return room.a.match !== null;
    });
    await starting;
    late.release();
    expect(room.a.startFacts?.seats[2]?.kind).toBe("bot");
    expect(await room.finish()).toEqual([{ ok: true }]);
    expect([b.seat, room.host.lobby().seats[2]?.kind]).toEqual([null, "bot"]);
  });

  it("시작하는 중에 새로고침한 방장의 컴퓨터 계획 판이 바뀌었으면 섞였다고 알린다", async () => {
    const store = memoryHostStore();
    const tab = reloadTab(store);
    const room = await openRoom({ store: tab.store });
    inside(room.host).waitForReveals = () => new Promise(() => {});
    void resultOf(room.host.start());
    await until(() => store.data.saved?.told === true);
    tab.reload(room.host);
    const restore = store.load() as NonNullable<ReturnType<typeof store.load>>;
    const host = new HostRoom({
      kit: mightyRoomKit,
      transport: room.net.join("host2"),
      clock: room.clock,
      hostName: "방장",
      rules,
      bot: intermediateBot,
      botLevel: 1,
      testRandom: random.host,
      restore: { ...restore, saved: { ...restore.saved, botPlan: 1_000 } },
    });
    expect(host.lobby().botPlanMixed).toBe(true);
    host.close();
  });
});
