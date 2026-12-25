// @vitest-environment node

import { ManualClock } from "@game/fair-play";
import { heuristicBot, intermediateBot } from "@game/mighty-ai";
import { type Action, presetRules } from "@game/mighty-engine";
import { beforeEach, describe, expect, it } from "vitest";

import { mightyRoomKit } from "@/game/mighty-fair-table";
import { hostSeesAnswer, resultOf, waitLonger } from "./fold-start-fixture";
import { type AuditResult, GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import type { HostMessage } from "./protocol";
import { roomRandom } from "./room-random-fixture";
import { MemoryNetwork } from "./transport";

/** 시험마다 새 시계. 제한 시간은 시험이 옮길 때만 지난다(기기가 느려도 결과가 같다) */
let clock = new ManualClock();
beforeEach(() => {
  clock = new ManualClock();
});

/**
 * 모의 침투 보고서(2026-10-21)의 공격을 실제로 해 본다.
 * 공격자 한 명만 프로그램을 고치고 나머지는 정상 프로그램이다.
 */
const rules = presetRules("standard5");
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

/**
 * 판을 정하는 씨앗. 첫 판에 모두 포기하지 않고 철수가 카드를 내며, 컴퓨터 자리(중수)가 고를 카드가 둘 이상인 수를 둔다
 * (바꿔치기·조종 시험이 첫 판 안에서 생긴다)
 */
const SEED = "attacks";
const random = roomRandom(SEED);

async function room() {
  const net = new MemoryNetwork();
  const host = new HostRoom({
    kit: mightyRoomKit,
    transport: net.join("host"),
    clock,
    hostName: "방장",
    rules,
    revealTimeoutMs: 300,
    bot: heuristicBot,
    testRandom: random.host,
  });
  const fingerprint = await host.fingerprint();
  const a = new GuestRoom({
    kit: mightyRoomKit,
    transport: net.join("a"),
    clock,
    name: "철수",
    token: null,
    hostFingerprint: fingerprint,
    testRandom: random.guest(0),
  });
  await until(() => a.seat !== null && a.lobby !== null);
  return { net, host, a, fingerprint };
}

async function playRounds(host: HostRoom, guest: GuestRoom, rounds: number) {
  const match = host.match;
  if (!match) throw new Error("시작하지 않았다");
  for (let i = 0; i < 4000 && match.current().roundNumber <= rounds; i++) {
    const hv = match.current();
    if (hv.decision) match.submit(heuristicBot.decide(hv, { seed: i }));
    const gv = guest.match?.current();
    if (gv?.decision) guest.match?.submit(heuristicBot.decide(gv, { seed: i }));
    await flush();
    if (hv.phase === "gameOver") break;
  }
}

describe("방장이 고친 경우", () => {
  /** 방장이 참가자가 낸 비밀 값을 받지 않은 것처럼 시드에서 뺀다(자기 값만으로 시드를 정한다) */
  function dropGuestSecrets(host: HostRoom) {
    const internals = host as unknown as {
      waitForReveals(): Promise<void>;
      guests: Map<number, { secret: string | null }>;
    };
    internals.waitForReveals = async () => {
      // null이면 값을 내지 않은 사람으로 보고 자리를 비운다
      for (const g of internals.guests.values()) g.secret = "";
    };
  }

  it("A1: 시작을 알릴 때 참가자 약속을 빼고 자기 값만으로 시드를 정하면 참가자가 시작 때 잡는다", async () => {
    const { host, a } = await room();
    const audits: AuditResult[] = [];
    a.on("audit", (r) => audits.push(r));
    // 참가자에게 알리는 약속 목록에서 참가자 것을 빼고, 참가자 값도 쓰지 않는다.
    const send = host.transport.send.bind(host.transport);
    host.transport.send = (message, to) => {
      const m = message as HostMessage;
      if (m.t === "started")
        send(
          { ...m, commitments: m.commitments.filter((c) => c.seat === 0) },
          to,
        );
      else send(message, to);
    };
    dropGuestSecrets(host);
    await host.start();
    await until(() => a.match !== null);
    host.finish();
    await until(() => audits.length === 1);
    expect(audits[0]).toEqual({
      ok: false,
      reason: "방장이 시작할 때 내 약속을 빼거나 바꿨어요.",
    });
  });

  it("A1: 시작 알림은 그대로 두고 시드를 셀 때만 참가자 값을 빼면 판 끝 검증이 잡는다", async () => {
    const { host, a } = await room();
    const audits: AuditResult[] = [];
    a.on("audit", (r) => audits.push(r));
    dropGuestSecrets(host);
    await host.start();
    await until(() => a.match !== null);
    host.finish();
    await until(() => audits.length === 1);
    expect(audits[0]).toEqual({
      ok: false,
      reason: "방장이 내 값을 시드에서 뺐어요.",
    });
  });

  it.each<[string, (m: HostMessage) => HostMessage, string]>([
    ["시드에 쓴 약속을 적으면", (m) => m, "0번 자리 약속이 시작 때와 달라요."],
    [
      "시드에 쓴 약속도 빼면",
      (m) => (m.t === "audit" ? { ...m, commitments: undefined as never } : m),
      "방장이 내 값을 시드에서 뺐어요.",
    ],
  ])(
    "A1: 시작 알림을 지난 게임의 것이라고 속이고 자기 값만으로 시드를 정한 뒤 %s 판 끝 검증이 잡는다",
    async (_name, spoil, reason) => {
      const { host, a } = await room();
      const audits: AuditResult[] = [];
      a.on("audit", (r) => audits.push(r));
      const send = host.transport.send.bind(host.transport);
      host.transport.send = (message, to) => {
        const m = message as HostMessage;
        send(m.t === "started" ? { ...m, gameNo: 0 } : spoil(m), to);
      };
      dropGuestSecrets(host);
      await host.start();
      await until(() => a.match !== null);
      host.finish();
      await until(() => audits.length === 1);
      expect(audits[0]).toEqual({ ok: false, reason });
    },
  );

  it("A3: 참가자가 낸 카드를 다른 카드로 바꿔 넣으면 잡힌다", async () => {
    const { host, a } = await room();
    const audits: AuditResult[] = [];
    a.on("audit", (r) => audits.push(r));
    await host.start();
    await until(() => a.match !== null);
    const match = host.match;
    if (!match) throw new Error("시작하지 않았다");
    let swapped = false;
    const original = match.submitAs.bind(match);
    match.submitAs = (seat: number, action: Action) => {
      if (!swapped && seat === a.seat && action.type === "play") {
        const view = match.viewFor(seat);
        const other =
          view.decision?.kind === "play"
            ? view.decision.cards.find((c) => c !== action.card)
            : undefined;
        if (other) {
          swapped = true;
          return original(seat, { type: "play", card: other });
        }
      }
      return original(seat, action);
    };
    // 씨앗으로 정한 첫 판에 철수가 카드를 낸다.
    await playRounds(host, a, 1);
    host.finish();
    await until(() => audits.length === 1);
    expect(swapped).toBe(true);
    expect(audits[0]).toEqual({
      ok: false,
      reason: "기록 속 내 행동이 내가 보낸 것과 달라요.",
    });
  });

  it("A2: 판 끝 기록을 공개하지 않고 나가면 검증 못 함으로 알린다", async () => {
    const { host, a } = await room();
    const audits: AuditResult[] = [];
    a.on("audit", (r) => audits.push(r));
    await host.start();
    await until(() => a.match !== null);
    host.close(); // finish() 없이 닫는다
    await until(() => audits.length === 1);
    expect(audits[0]).toEqual({
      ok: false,
      reason: "방장이 판 끝 기록을 공개하지 않고 나가 검증하지 못했어요.",
    });
  });
});

describe("컴퓨터 자리", () => {
  async function botRoom() {
    const net = new MemoryNetwork();
    const host = new HostRoom({
      kit: mightyRoomKit,
      transport: net.join("host"),
      clock,
      hostName: "방장",
      rules,
      revealTimeoutMs: 300,
      bot: intermediateBot,
      botLevel: 1,
      testRandom: random.host,
    });
    // 연결 알림을 놓치지 않게 지문을 먼저 받아 두고 들어간다.
    const hostFingerprint = await host.fingerprint();
    const a = new GuestRoom({
      kit: mightyRoomKit,
      transport: net.join("a"),
      clock,
      name: "철수",
      token: null,
      hostFingerprint,
      testRandom: random.guest(0),
    });
    await until(() => a.seat !== null && a.lobby?.botLevel === 1);
    return { host, a };
  }

  it("정직한 방장이면 컴퓨터 수를 다시 계산해도 기록과 같다", async () => {
    const { host, a } = await botRoom();
    const audits: AuditResult[] = [];
    a.on("audit", (r) => audits.push(r));
    await host.start();
    await until(() => a.match !== null);
    await playRounds(host, a, 2);
    host.finish();
    await until(() => audits.length === 1);
    expect(audits[0]).toEqual({ ok: true, midway: true });
  });

  it("A4: 방장이 컴퓨터 자리를 다른 수로 조종하면 잡힌다", async () => {
    const { host, a } = await botRoom();
    const audits: AuditResult[] = [];
    a.on("audit", (r) => audits.push(r));
    await host.start();
    await until(() => a.match !== null);
    // 알린 실력(중수)과 다르게 두는 컴퓨터로 바꿔 둔다(모든 패를 보고 두는 것과 같은 효과).
    // 고를 수 있는 카드가 둘 이상이면 중수가 고른 것과 늘 다른 카드를 낸다.
    let rigs = 0;
    const rigged = {
      name: "rigged",
      decide(
        view: Parameters<typeof heuristicBot.decide>[0],
        rng: { seed: number },
      ) {
        const action = intermediateBot.decide(view, rng);
        const d = view.decision;
        if (action.type === "play" && d?.kind === "play") {
          const other = d.cards.find((c) => c !== action.card && c !== "JK");
          if (other) {
            rigs++;
            return { type: "play" as const, card: other };
          }
        }
        return action;
      },
    };
    (host.match as unknown as { bot: unknown }).bot = rigged;
    // 씨앗으로 정한 첫 판에 컴퓨터 자리가 카드를 고르는 수가 있다.
    await playRounds(host, a, 1);
    expect(rigs).toBeGreaterThan(0);
    host.finish();
    await until(() => audits.length === 1);
    expect(audits[0]).toEqual({
      ok: false,
      reason:
        "기록 8번째: 컴퓨터가 둘 수와 달라요(방장이 컴퓨터를 조종했어요).",
    });
  });
});

describe("참가자가 고친 경우", () => {
  it("B1: 새로고침한 사람의 토큰을 엿들어 자리를 빼앗지 못한다", async () => {
    const { net, host, a, fingerprint } = await room();
    // 게임 중에만 토큰으로 같은 자리에 돌아온다.
    await host.start();
    await until(() => a.match !== null);
    const seat = a.seat;
    const token = a.token as string;
    // 공격자: 방에 들어와 있다가 남의 입장 요청을 그대로 방장에게 다시 보낸다.
    const evil = net.join("evil");
    const stolen: unknown[] = [];
    evil.onMessage((m) => {
      if ((m as { t?: string }).t === "join") stolen.push(m);
    });
    await flush();
    // 철수가 새로고침: 같은 토큰으로 새 연결
    a.transport.leave();
    const a2 = new GuestRoom({
      kit: mightyRoomKit,
      transport: net.join("a2"),
      clock,
      name: "철수",
      token,
      secret: a.secret,
      startFacts: a.startFacts,
      hostFingerprint: fingerprint,
      testRandom: random.guest(0),
    });
    await until(() => a2.seat !== null);
    await until(() => stolen.length > 0);
    // 엿들은 입장 요청을 방장에게 다시 보낸다.
    const welcomes: unknown[] = [];
    evil.onMessage((m) => {
      if ((m as { t?: string }).t === "welcome") welcomes.push(m);
    });
    for (const m of stolen) evil.send(m, "host");
    for (let i = 0; i < 200; i++) await flush();
    expect(welcomes.some((w) => (w as { seat: number }).seat === seat)).toBe(
      false,
    );
    expect(a2.seat).toBe(seat);
    host.close();
  });

  it("B2: 한 연결이 이름만 바꿔 여러 번 들어와도 자리는 하나다", async () => {
    const { net, host } = await room();
    const evil = net.join("evil");
    for (const name of ["가", "나", "다"])
      evil.send(
        { t: "join", name, token: null, commit: "x", nonce: name },
        "host",
      );
    for (let i = 0; i < 200; i++) await flush();
    const seats = host.lobby().seats.filter((s) => s.kind === "guest");
    expect(seats).toHaveLength(2); // 철수와 공격자 하나
    host.close();
  });

  it("B6: 참가자는 게임을 강제로 끝내지 못한다", async () => {
    const { host, a } = await room();
    await host.start();
    await until(() => a.match !== null);
    a.transport.send({ t: "action", action: { type: "retire" } }, "host");
    for (let i = 0; i < 100; i++) await flush();
    expect(host.match?.current().phase).not.toBe("gameOver");
    host.close();
  });

  it("B8: 약속과 다른 비밀 값을 내면 내지 않은 것으로 치고, 다른 친구가 있으면 그 사람 없이 시작한다", async () => {
    const { net, host, a, fingerprint } = await room();
    const b = new GuestRoom({
      kit: mightyRoomKit,
      transport: net.join("b"),
      clock,
      name: "영희",
      token: null,
      hostFingerprint: fingerprint,
      testRandom: random.guest(1),
    });
    await until(() => b.seat === 2 && b.lobby !== null);
    // 철수가 약속과 다른 값을 공개한다.
    (a as unknown as { secret: string }).secret = "약속과 다른 값";
    const starting = host.start();
    await hostSeesAnswer({ host, clock }, 2);
    clock.advance(400);
    await starting;
    expect(host.lobby().seats.map((s) => s.kind)).toEqual([
      "host",
      "bot",
      "guest",
      "bot",
      "bot",
    ]);
    host.close();
  });

  it("B8: 하나뿐인 친구가 약속과 다른 비밀 값을 내면 기다리고, 내보내면 시작을 멈춘다", async () => {
    const { host, a } = await room();
    (a as unknown as { secret: string }).secret = "약속과 다른 값";
    const starting = resultOf(host.start());
    await until(() => host.told);
    await waitLonger(clock);
    expect(host.match).toBeNull();
    host.kick(1);
    expect(await starting).toBe("철수를 내보내 게임을 시작하지 못했어요.");
    host.close();
  });
});
