// @vitest-environment node
// 초대 링크로 처음 온 사람에게 하는 거절(자리가 없다, 내보냈다). 이 사람은 환영을 받지 않아 누가 방장인지 모르므로, 링크의
// 지문에 맞는 방장 서명이 있을 때만 듣는다
import { ManualClock } from "@game/fair-play";
import { STANDARD_RULES } from "@game/omok-engine";
import { STANDARD_RULES as YUT_RULES } from "@game/yut-engine";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { AnyGuest, AnyHost } from "@/hwatu/fair-room-fixture";
import { omokKit } from "@/omok/kit";
import { yutKit } from "@/yut/kit";

import { closeWhenDone } from "./close-when-done";
import { GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { roomRandom } from "./room-random-fixture";
import { MemoryNetwork } from "./transport";

const random = roomRandom("refusal");

afterEach(() => {
  vi.useRealTimers();
});

/** 멈춘 시계(`stopTimers`) 아래에서도 기다린다 */
async function until(condition: () => boolean, what: string): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 10_000)
      throw new Error(`기다리다 시간이 지났다: ${what}`);
    await new Promise((resolve) => setImmediate(resolve));
  }
}

/** 여기부터 시간이 흐르지 않는다 */
const stopTimers = () => vi.useFakeTimers({ toFake: ["setTimeout"] });

/** 초대 링크로 들어오는 방. `dtls`면 연결마다 인증서가 있다(WebRTC) */
async function openRoom(
  options: { kit?: unknown; rules?: unknown; dtls?: boolean } = {},
) {
  const net = new MemoryNetwork();
  net.dtls = options.dtls === true;
  const clock = new ManualClock();
  const kit = options.kit ?? omokKit;
  const host: AnyHost = new HostRoom({
    kit,
    clock,
    transport: net.join("host"),
    hostName: "방장",
    rules: options.rules ?? STANDARD_RULES,
    revealTimeoutMs: 500,
    testRandom: random.host,
  } as never);
  const hostFingerprint = await host.fingerprint();
  const join = (id: string, nth: number, token: string | null = null) => {
    const guest: AnyGuest = new GuestRoom({
      kit,
      transport: net.join(id),
      clock,
      name: `손님 ${id}`,
      token,
      hostFingerprint,
      testRandom: random.guest(nth),
    } as never);
    const told: string[] = [];
    guest.on("full", () => told.push("full"));
    guest.on("kicked", () => told.push("kicked"));
    closeWhenDone(host, [guest]);
    return { guest, told };
  };
  /** 참가자 화면이 아닌 연결. 들은 것을 모은다 */
  const connect = (id: string) => {
    const wire = net.join(id);
    const heard: { t: string }[] = [];
    wire.onMessage((m) => heard.push(m as { t: string }));
    return {
      wire,
      answers: (t: string) => heard.filter((m) => m.t === t),
      ask: (nonce = "n", name = "민수") =>
        wire.send(
          { t: "join", name, tokenProof: null, commit: "x", nonce },
          "host",
        ),
    };
  };
  const sits = (seat: number) => host.lobby().seats[seat]?.kind === "guest";
  return { net, clock, host, join, connect, sits };
}

/** 친구 하나로 꽉 찬 오목 방 */
async function fullRoom(options: { dtls?: boolean } = {}) {
  const room = await openRoom(options);
  const first = room.join("first", 0);
  await until(() => first.guest.seat !== null, "자리");
  return { ...room, first };
}

/** 방장이 서명을 마치지 못하게 붙잡는다. 돌려주는 함수를 부르면 마친다 */
function holdSigning(host: AnyHost): () => void {
  const { identity } = host as unknown as { identity: Promise<unknown> };
  let sign = () => {};
  const held = new Promise<void>((resolve) => {
    sign = resolve;
  });
  Object.defineProperty(host, "identity", { value: held.then(() => identity) });
  return sign;
}

/** 거절마다 참가자가 확인한 결과 */
function watchChecks(guest: AnyGuest): boolean[] {
  const inner = guest as unknown as {
    isGenuineRefusal(from: string, message: unknown): Promise<boolean>;
  };
  const check = inner.isGenuineRefusal.bind(guest);
  const checks: boolean[] = [];
  inner.isGenuineRefusal = async (from, message) => {
    const genuine = await check(from, message);
    checks.push(genuine);
    return genuine;
  };
  return checks;
}

describe("앉지 못한 사람은 까닭을 듣는다", () => {
  it("꽉 찬 방에 온 사람은 자리가 없다는 말을 듣는다", async () => {
    const { join } = await fullRoom();
    const late = join("late", 1);
    await until(() => late.told.length > 0, "답");
    expect(late.told).toEqual(["full"]);
    expect(late.guest.seat).toBeNull();
  });

  it("이미 시작한 방에 온 사람은 자리가 없다는 말을 듣는다", async () => {
    const { host, join, first } = await fullRoom();
    await host.start();
    await until(() => first.guest.match !== null, "시작");
    const late = join("late", 1);
    await until(() => late.told.length > 0, "답");
    expect(late.told).toEqual(["full"]);
  });

  it("내보낸 사람이 새로고침해 다시 들어오면 내보냈다는 말을 듣는다", async () => {
    const { host, join, first } = await fullRoom();
    const { token } = first.guest;
    host.kick(1);
    const again = join("again", 1, token);
    await until(() => again.told.length > 0, "답");
    expect(again.told).toEqual(["kicked"]);
  });

  it("내보낸 사람이 새 탭으로 들어오면 새로 온 사람으로 앉는다", async () => {
    const { host, join } = await fullRoom();
    host.kick(1);
    const again = join("new-tab", 1);
    await until(() => again.guest.seat !== null, "자리");
    expect(again.told).toEqual([]);
  });

  it.each([
    ["자리가 찼으면", false],
    ["다른 사람과 게임을 시작했으면", true],
  ])(
    "대기실에서 끊긴 사이 %s 돌아온 사람은 자리가 없다는 말을 듣고 방장이 나갔다고 보지 않는다",
    async (_name, starts) => {
      const { net, clock, host, join, first, sits } = await fullRoom();
      let hostLeft = 0;
      first.guest.on("hostLeft", () => hostLeft++);
      net.disconnect("first");
      await until(() => !sits(1), "빈자리");
      const other = join("other", 1);
      await until(() => other.guest.seat !== null, "다른 사람");
      if (starts) {
        await host.start();
        await until(() => other.guest.match !== null, "시작");
      }
      net.reconnect("first");
      await until(() => first.told.length > 0, "답");
      clock.advance(60_000);
      expect(first.told).toEqual(["full"]);
      expect(hostLeft).toBe(0);
    },
  );

  it("환영하기 전에 내보내면 그 사람은 내보냈다는 말을 듣는다", async () => {
    const { host, join, sits } = await openRoom();
    const sign = holdSigning(host);
    const late = join("late", 1);
    await until(() => sits(1), "자리");
    host.kick(1);
    sign();
    await until(() => late.told.length > 0, "답");
    expect(late.told).toEqual(["kicked"]);
  });

  it("환영하기 전에 규칙을 바꿔 자리가 없어지면 자리가 없다는 말을 듣는다", async () => {
    const { host, join, sits } = await openRoom({
      kit: yutKit,
      rules: { ...YUT_RULES, players: 3 },
    });
    const first = join("first", 0);
    await until(() => first.guest.seat === 1, "자리");
    const sign = holdSigning(host);
    const late = join("late", 1);
    await until(() => sits(2), "자리");
    host.setRules({ ...YUT_RULES, players: 2 });
    sign();
    await until(() => late.told.length > 0, "답");
    expect(late.told).toEqual(["full"]);
    expect(first.told).toEqual([]);
  });
});

describe("듣지 않는 거절", () => {
  it.each([
    ["서명이 없는", false],
    ["다른 사람에게 한 서명을 옮긴", true],
  ])(
    "방장이 아닌 연결이 보낸 %s 거절은 듣지 않고 방장에게 앉는다",
    async (_name, signed) => {
      const { connect, join, first, sits } = await fullRoom();
      const { wire, ask, answers } = connect("stranger");
      ask();
      await until(() => answers("full").length > 0, "방장의 거절");
      first.guest.leave();
      await until(() => !sits(1), "빈자리");
      wire.onMessage((m, from) => {
        if ((m as { t?: string }).t !== "join") return;
        for (const t of ["full", "kicked"])
          wire.send(signed ? { ...answers("full")[0], t } : { t }, from);
      });

      const { guest, told } = join("new", 1);
      await until(() => guest.seat !== null, "자리");
      expect(told).toEqual([]);
    },
  );

  it("방장이 서명한 인증서가 내가 본 연결의 것과 다르면 듣지 않는다", async () => {
    const { net, join } = await fullRoom({ dtls: true });
    net.intercept("late", "host");
    const late = join("late", 1);
    const checks = watchChecks(late.guest);
    await until(() => checks.length > 0, "거절을 확인함");
    expect(checks).toEqual([false]);
    expect(late.told).toEqual([]);
  });

  it("이 방에서 게임을 시작한 화면은 방장이 서명했어도 듣지 않는다", async () => {
    const { net, host, first } = await fullRoom();
    await host.start();
    await until(() => first.guest.match !== null, "시작");
    const checks = watchChecks(first.guest);
    net.disconnect("first");
    await until(() => host.lobby().seats[1]?.connected === false, "끊김");
    (host as unknown as { guests: Map<number, unknown> }).guests.clear();
    net.reconnect("first");
    await until(() => checks.length > 0, "거절을 확인함");
    expect(checks).toEqual([false]);
    expect(first.told).toEqual([]);
  });

  it("거절을 확인하는 사이 방장이 맞아 주면 듣지 않는다", async () => {
    const { net, join, first, sits } = await fullRoom({ dtls: true });
    const wire = net.join("late");
    const read = wire.fingerprints as (id: string) => Promise<never>;
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let reads = 0;
    wire.fingerprints = async (id) => {
      // 첫 번째는 이어질 때 읽는 것이고, 거절을 확인할 때 다시 읽는다.
      if (id === "host" && ++reads === 2) await held;
      return read(id);
    };
    vi.spyOn(net, "join").mockReturnValueOnce(wire);
    const late = join("late", 1);
    const checks = watchChecks(late.guest);
    await until(() => reads === 2, "거절을 확인하기 시작함");
    first.guest.leave();
    await until(() => !sits(1), "빈자리");
    // 다시 보이는 방장에게 새로 청한다
    let dropped = false;
    wire.onPeerLeave(() => {
      dropped = true;
    });
    net.disconnect("late");
    await until(() => dropped, "끊김");
    net.reconnect("late");
    await until(() => late.guest.seat !== null, "환영");
    release();
    await until(() => checks.length > 0, "거절을 확인함");
    expect(checks).toEqual([false]);
    expect(late.told).toEqual([]);
  });
});

describe("입장 요청은 하나씩 답한다", () => {
  /** 게임 중에 끊긴 참가자와, 대기실에서 내보낸 연결 */
  async function playing() {
    const room = await openRoom({ dtls: true });
    const other = room.connect("other");
    other.ask();
    await until(() => room.sits(1), "자리");
    room.host.kick(1);
    const first = room.join("first", 0);
    await until(() => first.guest.seat !== null, "자리");
    await room.host.start();
    await until(() => first.guest.match !== null, "시작");
    room.net.disconnect("first");
    const connected = () => room.host.lobby().seats[1]?.connected === true;
    await until(() => !connected(), "끊김");
    stopTimers();
    return { ...room, other, connected };
  }

  it("나간 연결은 기다리지 않아, 돌아온 참가자가 바로 이어진다", async () => {
    const { net, other, connected } = await playing();
    for (const nonce of ["a", "b", "c"]) other.ask(nonce);
    other.wire.leave();
    net.reconnect("first");
    await until(connected, "돌아온 참가자");
  });

  it("연결 정보를 기다리는 사이 나가면 더 기다리지 않는다", async () => {
    const { net, host, other, connected } = await playing();
    const wire = host.transport;
    const read = wire.fingerprints as (id: string) => Promise<never>;
    let asked = 0;
    wire.fingerprints = (id) => {
      if (id !== "other") return read(id);
      asked++;
      return Promise.resolve(null);
    };
    for (const nonce of ["a", "b", "c"]) other.ask(nonce);
    await until(() => asked > 0, "기다리기 시작함");
    other.wire.leave();
    net.reconnect("first");
    await until(() => vi.getTimerCount() > 0, "다시 보기를 기다림");
    vi.advanceTimersByTime(100);
    await until(connected, "돌아온 참가자");
    expect(asked).toBe(1);
  });

  it("한 연결이 여러 번 청하면 마지막 것에만 답한다", async () => {
    const { host, connect, join } = await openRoom({
      kit: yutKit,
      rules: { ...YUT_RULES, players: 3 },
    });
    const other = connect("other");
    for (let i = 1; i <= 20; i++) other.ask(`n${i}`, `민수${i}`);
    const { guest } = join("first", 0);
    await until(() => guest.seat !== null, "자리");
    expect(other.answers("welcome")).toHaveLength(1);
    expect(host.lobby().seats.map((s) => s.name)).toEqual([
      "방장",
      "민수20",
      "손님 first",
    ]);
  });
});
