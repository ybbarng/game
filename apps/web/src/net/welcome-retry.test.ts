import { ManualClock } from "@game/fair-play";
import { heuristicBot } from "@game/mighty-ai";
import { presetRules } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { mightyRoomKit } from "@/game/mighty-fair-table";
import { HOST_LEFT_UNREAD, OWN_OFFLINE_UNREAD } from "./audit-text";
import { type AuditResult, GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { roomRandom } from "./room-random-fixture";
import { MemoryNetwork, type Transport } from "./transport";

/**
 * 다시 보인 방장의 환영(`welcome`)을 확인하지 못하거나 받지 못한 참가자(docs/13). 모든 온라인 방이 함께 쓰는 길이라
 * 마이티 방으로 본다
 */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

async function until(condition: () => boolean, what: string): Promise<void> {
  const start = Date.now();
  for (let i = 0; !condition(); i++) {
    if (i >= 200 && Date.now() - start > 30_000)
      throw new Error(`${what}을(를) 기다리다 시간이 지났다`);
    await flush();
  }
}

/** 서명까지 확인할 만큼 기다린다(암호 계산은 가짜 시계 밖에서 돈다) */
async function settle(): Promise<void> {
  for (let i = 0; i < 20; i++) await flush();
}

type Fingerprints = NonNullable<Transport["fingerprints"]>;

async function setup() {
  const clock = new ManualClock();
  const net = new MemoryNetwork();
  net.dtls = true;
  const random = roomRandom("welcome-retry");
  /** 시험 도중에 바꾸는 참가자 쪽 연결 */
  const wire = {
    /** 연결 지문을 읽는 길을 가로챈다(없으면 그대로 읽는다) */
    read: null as ((real: Fingerprints, peer: string) => unknown) | null,
    /** 받지 못하고 사라질 환영 수 */
    loseWelcomes: 0,
    joins: 0,
    /** 내 기기의 인터넷이 끊긴다 */
    offline: () => {},
  };
  const host = new HostRoom({
    kit: mightyRoomKit,
    transport: net.join("host"),
    clock,
    hostName: "방장",
    rules: presetRules("standard5"),
    revealTimeoutMs: 600_000,
    standInDelayMs: 600_000,
    bot: heuristicBot,
    testRandom: random.host,
  });
  const hostFingerprint = await host.fingerprint();
  const inner = net.join("a");
  const real = inner.fingerprints as Fingerprints;
  const a = new GuestRoom({
    kit: mightyRoomKit,
    transport: {
      ...inner,
      fingerprints: (peer) =>
        (wire.read
          ? wire.read(real, peer)
          : real(peer)) as ReturnType<Fingerprints>,
      onMessage: (handler) =>
        inner.onMessage((message, from) => {
          if (
            (message as { t?: string }).t === "welcome" &&
            wire.loseWelcomes > 0
          ) {
            wire.loseWelcomes--;
            return;
          }
          handler(message, from);
        }),
      send: (message, to) => {
        if ((message as { t?: string }).t === "join") wire.joins++;
        inner.send(message, to);
      },
    },
    clock,
    name: "철수",
    token: null,
    hostFingerprint,
    testRandom: random.guest(0),
    watchOffline: (onOffline) => {
      wire.offline = onOffline;
      return () => {};
    },
  });
  await until(() => a.seat !== null, "입장");
  await host.start();
  await until(() => a.match !== null, "첫 화면");
  const states: string[] = [];
  a.on("connection", (s) => states.push(s));
  a.on("hostLeft", () => states.push("left"));
  const audits: AuditResult[] = [];
  a.on("audit", (r) => audits.push(r));
  wire.joins = 0;
  /** 다른 인증서로 읽는다: 환영의 서명 확인이 실패한다 */
  const misread = async () => ({ local: "sha-256 X", remote: "sha-256 Y" });
  return { clock, net, host, a, wire, states, audits, misread };
}

describe("방장의 환영을 확인하지 못했을 때", () => {
  it("한 번 실패해도 다시 청해 이어지고, 60초 뒤 방장이 나간 것으로 끝내지 않는다", async () => {
    const t = await setup();
    t.wire.read = t.misread;
    t.net.disconnect("a", "others");
    await flush();
    t.net.reconnect("a");
    await until(() => t.a.impostors === 1, "확인 실패");
    t.wire.read = null;
    t.clock.advance(10_000);
    await until(() => t.states.length === 2, "다시 이어짐");
    t.clock.advance(60_000);
    await settle();
    expect(t.states).toEqual(["reconnecting", "connected"]);
  });

  it("환영이 사라져도 다시 청해 이어진다", async () => {
    const t = await setup();
    t.wire.loseWelcomes = 1;
    t.net.disconnect("a");
    await flush();
    t.net.reconnect("a");
    await until(() => t.wire.loseWelcomes === 0, "사라진 환영");
    t.clock.advance(10_000);
    await until(() => t.states.length === 2, "다시 이어짐");
    expect(t.states).toEqual(["reconnecting", "connected"]);
  });

  it("끊긴 사이 낸 행동은, 환영 확인이 한 번 실패한 뒤 이어져도 방장에게 다시 간다", async () => {
    const t = await setup();
    const { host, a } = t;
    for (let i = 0; !a.match?.current().decision; i++) {
      const view = host.match?.current();
      if (view?.decision)
        host.match?.submit(heuristicBot.decide(view, { seed: i }));
      await flush();
    }
    t.wire.read = t.misread;
    t.net.disconnect("a", "others");
    await flush();
    const mine = () =>
      host.match?.actionLog().filter((e) => e.seat === a.seat && !e.bot).length;
    const before = mine() ?? 0;
    const view = a.match?.current();
    if (!view) throw new Error("화면이 없다");
    a.match?.submit(heuristicBot.decide(view, { seed: 1 }));
    await flush();
    t.net.reconnect("a");
    await until(() => a.impostors === 1, "확인 실패");
    expect(mine()).toBe(before);
    t.wire.read = null;
    t.clock.advance(10_000);
    await until(() => mine() === before + 1, "다시 보낸 행동");
  });

  it("환영마다 확인이 실패하면 정한 횟수까지만 다시 청하고 60초에 끝낸다", async () => {
    const t = await setup();
    t.wire.read = t.misread;
    t.net.disconnect("a", "others");
    await flush();
    t.net.reconnect("a");
    await until(() => t.a.impostors === 1, "확인 실패");
    for (let s = 0; s < 60; s += 5) {
      t.clock.advance(5_000);
      await settle();
    }
    expect(t.states).toEqual(["reconnecting", "left"]);
    // 다시 보였을 때 한 번 + 10초마다 다섯 번
    expect(t.wire.joins).toBe(6);
    t.clock.advance(600_000);
    await settle();
    expect(t.wire.joins).toBe(6);
  });

  it("환영을 확인하는 사이 다시 끊기면 이어진 것으로 보지 않는다", async () => {
    const t = await setup();
    let answer = () => {};
    t.wire.read = (real, peer) =>
      new Promise((resolve) => {
        answer = () => resolve(real(peer));
      });
    const first = answer;
    t.net.disconnect("a");
    await flush();
    t.net.reconnect("a");
    await until(() => answer !== first, "확인 시작");
    t.net.disconnect("a");
    await flush();
    t.wire.read = null;
    answer();
    await settle();
    expect(t.states).toEqual(["reconnecting"]);

    t.net.reconnect("a");
    await until(() => t.states.length === 2, "다시 이어짐");
    expect(t.states).toEqual(["reconnecting", "connected"]);
  });

  it("60초가 지난 뒤 방장이 돌아오면 다시 이어지고, 판 끝 기록도 확인한다", async () => {
    const t = await setup();
    t.net.disconnect("a");
    await flush();
    t.clock.advance(60_000);
    expect(t.states).toEqual(["reconnecting", "left"]);
    t.net.reconnect("a");
    await until(() => t.states.length === 3, "다시 이어짐");
    expect(t.states[2]).toBe("connected");
    await settle();
    t.host.finish();
    await until(() => t.audits.length === 2, "판 끝 확인");
    expect(t.audits.map((r) => r.ok)).toEqual([false, true]);
  });

  it("내 기기의 인터넷이 끊긴 뒤 방장과 이어지지 못했으면 그렇게 말한다", async () => {
    const t = await setup();
    t.wire.offline();
    t.net.disconnect("a");
    await flush();
    t.clock.advance(60_000);
    expect(t.audits).toEqual([{ ok: false, reason: OWN_OFFLINE_UNREAD }]);
  });

  it("내 인터넷이 돌아와 방장의 말을 들은 뒤 방장이 나갔으면 방장이 나간 것으로 말한다", async () => {
    const t = await setup();
    t.wire.offline();
    t.host.chat("다시 해 볼까요?");
    t.host.close();
    await until(() => t.audits.length === 1, "방장이 나감");
    expect(t.audits).toEqual([{ ok: false, reason: HOST_LEFT_UNREAD }]);
  });
});
