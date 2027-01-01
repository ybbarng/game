import { ManualClock } from "@game/fair-play";
import { describe, expect, it } from "vitest";

import type { KitClaims } from "@/game/kit";
import type { ClaimMessage, ClaimsResolved } from "./claim";
import { ClaimHub, HOST_PING_MS, RACE_PING_MS } from "./claim-hub";
import {
  allowedRt,
  MAX_LATENCY_CREDIT_MS,
  RACE_GATHER,
  type RaceItem,
  raceArrange,
  raceSettle,
} from "./claim-race";
import { cryptoIdle } from "./crypto-idle-fixture";
import { DelayedNetwork, type DelayFn } from "./delayed-network";
import type { Transport } from "./transport";

/**
 * 2층(반응 시간 겨루기) 청구 통로(docs/43 7-2). 화면은 판 번호 하나(number). 판마다 한 장인 사람(본인)은 늘 2번 자리.
 * 판을 받는 시각은 시험이 기기마다 정한다(`showAt`). 누름에서 청구를 보내기까지는 `SEND`ms(누르고 있기 확인)다.
 */

const SEND = 150;
const OWNER = 2;

/** 판 번호, 또는 방장이 다르게 다시 둔 그 판의 화면 */
type Screen = number | { board: number; redone: true | "again" };

const spec: KitClaims<
  Screen,
  null,
  Record<string, never>,
  { ones: number[] }
> = {
  stimulusOf: (view) => (typeof view === "number" ? view : view.board),
  board: () => ({ ones: [OWNER] }),
  isBody: (b): b is Record<string, never> =>
    typeof b === "object" && b !== null && Object.keys(b).length === 0,
  judge: () => "shout",
  action: () => null,
  recorded: () => false,
  rules: { windowMs: 100, staleBoards: 2, graceMs: 5_000 },
  race: {
    isOwner: (board, claim) => board.ones.includes(claim.seat),
    floorMs: 100,
    tieMs: 10,
    sendDelayMs: SEND,
  },
};

/** 게임 번호를 적지 않는 예전 화면의 자리. 시험이 메시지를 직접 보낸다 */
const OLD = 3;

const seats: Record<string, number> = { host: 0, g1: 1, g2: 2, old: OLD };
type Id = "host" | "g1" | "g2";

/** 한 방향 지연(ms): 방장↔g1 60, 방장↔g2 10, g1↔g2 50 */
const BASE: DelayFn = (from, to) => {
  const pair = [from, to].sort().join("-");
  return pair === "g1-host" ? 60 : pair === "g2-host" ? 10 : 50;
};

function setup(
  options: {
    delay?: DelayFn;
    tamper?: (r: ClaimsResolved) => ClaimsResolved;
    /** 이 기기는 핑 답만 늦춘다(망이 느린 척) */
    slowPong?: { id: Id; ms: number };
    /** 방장이 핑 답에 판 번호를 싣지 않는다. 시험 도중에 바꿀 수 있다 */
    noBoard?: boolean;
    /** 방장의 핑 답이 g1에게 가지 않는다. 시험 도중에 바꿀 수 있다 */
    noPong?: boolean;
    /** g1의 핑을 보내지 못한다. 시험 도중에 바꿀 수 있다 */
    noPing?: boolean;
    /** g1이 모두에게 보내는 핑이 g2에게는 가지 못한다 */
    g2Unreachable?: boolean;
    /** g1의 화면이 가려져 있다. 시험 도중에 바꿀 수 있다 */
    hidden?: boolean;
    /** 메시지가 보낸 차례와 상관없이 제 지연대로 닿는다 */
    unordered?: boolean;
    /** 판마다 한 장인 사람. 시험 도중에 바꿀 수 있다 */
    ones?: number[];
    /** 참가자들이 새로고침하고 다시 들어와 처음 본 화면에서 한 장인 사람 */
    resumed?: number[];
    /** 참가자의 화면이 방장의 판보다 늦게 보일 수 있다 */
    late?: boolean;
  } = {},
) {
  const clock = new ManualClock();
  /** 기기 시계가 실제 시간에서 벌어진 만큼(ms). 시험 도중에 바꾼다 */
  const skew: Record<Id, { date: number; steady: number }> = {
    host: { date: 0, steady: 0 },
    g1: { date: 0, steady: 0 },
    g2: { date: 0, steady: 0 },
  };
  const net = new DelayedNetwork(
    clock,
    options.delay ?? BASE,
    !options.unordered,
  );
  const objections: string[] = [];
  /** 앞서 본 것과 다른 판에서 판정한 발표를 받은 기기 */
  const rejudged = new Set<Id>();
  /** 발표의 순서를 맞춰 보지 못한 기기 */
  const unordered = new Set<Id>();
  const resolved: ClaimsResolved[] = [];
  const hub = (id: Id) => {
    const raw = net.join(id);
    let transport: Transport = raw;
    if (id === "host" && options.tamper) {
      const tamper = options.tamper;
      transport = {
        ...raw,
        send: (m, to) =>
          raw.send(
            (m as { kind?: unknown }).kind === "claims-resolved"
              ? tamper(m as ClaimsResolved)
              : m,
            to,
          ),
      };
    }
    if (options.slowPong?.id === id) {
      const ms = options.slowPong.ms;
      transport = {
        ...raw,
        send: (m, to) => {
          if ((m as { kind?: unknown }).kind === "claim-pong")
            clock.after(ms, () => raw.send(m, to));
          else raw.send(m, to);
        },
      };
    }
    if (id === "host" && options.noBoard !== undefined)
      transport = {
        ...raw,
        send: (m, to) => {
          const { at, ...rest } = m as { kind?: unknown; at?: unknown };
          const cut = options.noBoard && rest.kind === "claim-pong";
          raw.send(cut ? rest : m, to);
        },
      };
    if (id === "host" && options.noPong !== undefined)
      transport = {
        ...raw,
        send: (m, to) => {
          if (options.noPong && to === "g1" && kindOf(m) === "claim-pong")
            return;
          raw.send(m, to);
        },
      };
    if (id === "g1" && options.noPing !== undefined)
      transport = {
        ...raw,
        send: (m, to, onLost) => {
          if (options.noPing && kindOf(m) === "claim-ping") onLost?.("host");
          else raw.send(m, to);
        },
      };
    if (id === "g1" && options.g2Unreachable)
      transport = {
        ...raw,
        send: (m, to, onLost) => {
          if (to !== undefined || kindOf(m) !== "claim-ping") raw.send(m, to);
          else {
            raw.send(m, "host");
            onLost?.("g2");
          }
        },
      };
    let n = 0;
    return new ClaimHub<Screen>({
      transport,
      game: "race",
      spec: { ...spec, board: () => ({ ones: options.ones ?? [OWNER] }) },
      role: id === "host" ? "host" : "guest",
      clock: {
        now: () => clock.now() + skew[id].date,
        steady: () => clock.now() + skew[id].steady,
        after: (ms, fn) => clock.after(ms, fn),
      },
      mySeat: () => seats[id] ?? null,
      seatOfPeer: (peer) => seats[peer] ?? null,
      gameNo: () => games[id],
      object: (seat, reason) => objections.push(`${id}:${seat}:${reason}`),
      unsure: () => objections.push(`${id}:반응 시간을 확인하지 못함`),
      unannounced: () => objections.push(`${id}:발표를 확인하지 못함`),
      rejudged: () => rejudged.add(id),
      unordered: () => unordered.add(id),
      strictAt: () => !options.late,
      hostPeer: () => (id === "host" ? null : "host"),
      hidden: () => id === "g1" && options.hidden === true,
      newId: () => `${id}x${n++}`,
      resumed: id !== "host" && options.resumed !== undefined,
    });
  };
  const games: Record<Id, number> = { host: 1, g1: 1, g2: 1 };
  const hubs = { host: hub("host"), g1: hub("g1"), g2: hub("g2") };
  hubs.host.onResolved((r) => resolved.push(r));
  hubs.host.observe(0);
  if (options.resumed) options.ones = options.resumed;
  for (const h of [hubs.g1, hubs.g2]) {
    if (options.resumed) h.hostBack();
    h.observe(0);
  }
  /** 이 기기들이 한 판 더로 넘어가 새 게임의 첫 판을 본다 */
  const nextGame = (...ids: Id[]) => {
    for (const id of ids) {
      games[id]++;
      hubs[id].reopen();
      hubs[id].observe(0);
    }
  };
  /** 방장이 판을 낸 시각 기준으로 각 기기가 그 판을 받는(그리는) 때에 `observe` */
  const showAt = (board: number) => {
    hubs.host.observe(board);
    for (const id of ["g1", "g2"] as const) {
      const d = (options.delay ?? BASE)("host", id, 0, null);
      clock.after(d, () => hubs[id].observe(board));
    }
  };
  /** `id`가 판을 그린 뒤 rt에 누르고, 누르고 있기 확인 뒤 청구를 보낸다(지금이 그 기기가 판을 그린 때여야 한다) */
  const pressAt = (id: Id, board: number, rt: number, report = rt) => {
    clock.after(rt + SEND, () =>
      hubs[id].claim({}, { seen: board, rtMs: report }),
    );
  };
  const out = {
    clock,
    skew,
    net,
    hubs,
    objections,
    rejudged,
    unordered,
    resolved,
    showAt,
    pressAt,
    nextGame,
  };
  lastSetup = out;
  return out;
}

/** 함께 뽑기(해시)는 실제 비동기라 조건이 맞을 때까지 기다린다(시간 상한은 멈춤 막기용) */
let lastSetup: ReturnType<typeof setup> | null = null;
async function until(cond: () => boolean): Promise<void> {
  for (let i = 0; i < 500 && !cond(); i++)
    await new Promise((r) => setTimeout(r, 1));
  expect(
    cond(),
    JSON.stringify({
      objections: lastSetup?.objections,
      resolved: lastSetup?.resolved,
    }),
  ).toBe(true);
}

const kindOf = (message: unknown) => (message as { kind?: unknown }).kind;
const isOrdered = (message: unknown) =>
  (message as { ordered?: unknown }).ordered === true;

/** 핑을 몇 번 돌려 왕복을 잰다 */
function warmUp(clock: ManualClock) {
  clock.advance(RACE_PING_MS * 3 + 1000);
}

/** 판 1을 내고, 기기마다 그 판을 받은 시각에 누름을 건다 */
function race(
  t: ReturnType<typeof setup>,
  presses: { id: Id; rt: number; report?: number }[],
  delay: DelayFn = BASE,
) {
  t.showAt(1);
  for (const p of presses) {
    const d = p.id === "host" ? 0 : delay("host", p.id, 0, null);
    t.clock.after(d, () => t.pressAt(p.id, 1, p.rt, p.report));
  }
}

const order = (r: ClaimsResolved | undefined) =>
  r?.entries.map((e) => e.claim.seat) ?? [];

describe("allowedRt: 인정 반응 시간", () => {
  it("하한 아래 보고는 100ms로 인정한다", () => {
    expect(
      allowedRt({
        rtMs: 30,
        elapsedMs: null,
        rttMinMs: null,
        spec: { floorMs: 100, sendDelayMs: SEND },
      }),
    ).toBe(100);
  });

  it(`왕복 최소를 보정 상한 C(${MAX_LATENCY_CREDIT_MS}ms)로 자른다: 부풀린 400ms 대신 150ms로 경계`, () => {
    // 판 받기 60 + 실제 반응 300 + 보냄 150 + 청구 60 = 570, 보고는 10
    const input = {
      rtMs: 10,
      elapsedMs: 570,
      spec: { floorMs: 100, sendDelayMs: SEND },
    };
    expect(allowedRt({ ...input, rttMinMs: 400 })).toBe(570 - 150 - 150 - 50);
    expect(allowedRt({ ...input, rttMinMs: 120 })).toBe(570 - 150 - 120 - 50);
  });
});

describe("raceSettle: 지금 판으로 줄 세우기", () => {
  const claim = (seat: number): ClaimMessage => ({
    v: 1,
    kind: "claim",
    game: "onecard",
    claimId: `claim-${seat}`,
    seat,
    seen: 2,
    body: {},
  });
  const items = [1, 2].map((seat) => ({ claim: claim(seat), rt: 300 }));
  /** 줄을 `rounds.length - 1`번 다시 세우는 동안의 본인. 마지막 값이 그대로 이어진다 */
  const settle = async (rounds: (number | null)[], closeAt = Infinity) => {
    let round = 0;
    let arranged: RaceItem[] | null = null;
    await raceSettle(items, 10, "b0", {
      isOwner: ({ seat }) =>
        seat === rounds[Math.min(round, rounds.length - 1)],
      gone: () => ++round >= closeAt,
      settled: (r) => {
        arranged = r;
      },
    });
    return { arranged: arranged as RaceItem[] | null, rounds: () => round };
  };
  const seatsOf = (arranged: RaceItem[] | null) =>
    arranged?.map((i) => i.claim.seat);

  it.each([1, 2])(
    "줄 세우는 사이 %i번이 본인인 판이 나오면 그 사람을 앞에 둔다",
    async (owner) => {
      const { arranged, rounds } = await settle([null, owner]);
      expect(seatsOf(arranged)).toEqual([owner, 3 - owner]);
      expect(rounds()).toBe(2);
    },
  );

  it("다시 줄 세우는 사이 또 달라지면 마지막 판으로 정한다", async () => {
    const { arranged, rounds } = await settle([null, 1, 2]);
    expect(seatsOf(arranged)).toEqual([2, 1]);
    expect(rounds()).toBe(3);
  });

  it("본인이 그대로면 한 번만 줄 세운다", async () => {
    expect((await settle([1])).rounds()).toBe(1);
  });

  it("정한 순서는 본인을 확인한 그 판에서 낸다", async () => {
    let board = 1;
    let settledAt = 0;
    await raceSettle(items, 10, "b0", {
      isOwner: () => false,
      // 줄 세우기가 끝난 바로 다음에 새 판이 나온다
      gone: () => {
        queueMicrotask(() => board++);
        return false;
      },
      settled: () => {
        settledAt = board;
      },
    });
    expect([settledAt, board]).toEqual([1, 2]);
  });

  it("다시 줄 세우는 사이 청구를 닫으면 순서를 내지 않는다", async () => {
    expect((await settle([null, 1], 2)).arranged).toBeNull();
  });
});

describe("ClaimHub 2층: 반응 시간 겨루기", () => {
  it("지연이 큰 손님이라도 rt가 더 짧으면 지연이 없는 방장을 이긴다(도착은 방장이 먼저)", async () => {
    const t = setup();
    warmUp(t.clock);
    expect(t.hubs.host.rttOf("g1")?.min).toBe(120);
    race(t, [
      { id: "host", rt: 250 },
      { id: "g1", rt: 200 },
    ]);
    t.clock.advance(1000);
    await until(() => t.resolved.length === 1);
    expect(order(t.resolved[0])).toEqual([1, 0]);
    expect(t.resolved[0]?.race?.rt).toEqual([200, 250]);
    t.clock.advance(6000);
    await new Promise((r) => setTimeout(r, 5));
    expect(t.objections).toEqual([]);
  });

  it("모으는 시간은 방장 시계로 잰다: 첫 청구 뒤 (최근 왕복 최대 + 여유)가 지나야 발표한다", async () => {
    const t = setup();
    warmUp(t.clock);
    t.showAt(1);
    t.hubs.host.claim({}, { seen: 1, rtMs: 300 });
    t.clock.advance(120 + 80 - 1);
    await new Promise((r) => setTimeout(r, 2));
    expect(t.resolved).toHaveLength(0);
    t.clock.advance(1);
    await until(() => t.resolved.length === 1);
  });

  it("경계를 어긴 청구는 버리지 않고 깎는다. 핑 답을 400ms 늦춘 손님도 상한 C로 경계를 잡는다", async () => {
    const t = setup({ slowPong: { id: "g1", ms: 400 } });
    warmUp(t.clock);
    expect(t.hubs.host.rttOf("g1")?.min).toBe(520);
    // 실제로는 300ms에 눌렀지만 10ms로 보고
    race(t, [{ id: "g1", rt: 300, report: 10 }]);
    t.clock.advance(1500);
    await until(() => t.resolved.length === 1);
    expect(t.resolved[0]?.race?.rt).toEqual([570 - 150 - 150 - 50]);
  });

  it("본인 rt 30 vs 잡는 사람 rt 20 → 둘 다 100ms로 동점, 본인이 이긴다", async () => {
    const t = setup();
    warmUp(t.clock);
    race(t, [
      { id: "g1", rt: 20 },
      { id: "g2", rt: 30 },
    ]);
    t.clock.advance(1000);
    await until(() => t.resolved.length === 1);
    expect(order(t.resolved[0])).toEqual([OWNER, 1]);
    expect(t.resolved[0]?.race?.rt).toEqual([100, 100]);
    t.clock.advance(6000);
    await new Promise((r) => setTimeout(r, 5));
    expect(t.objections).toEqual([]);
  });

  it("본인 300 vs 잡는 사람 150 → 잡는 사람이 앞(잡힘)", async () => {
    const t = setup();
    warmUp(t.clock);
    race(t, [
      { id: "g2", rt: 300 },
      { id: "g1", rt: 150 },
    ]);
    t.clock.advance(1000);
    await until(() => t.resolved.length === 1);
    expect(order(t.resolved[0])).toEqual([1, OWNER]);
  });

  it("잡는 사람 둘이 공정 창 안에서 비기면 함께 뽑기로 가른다(참가자도 같은 순서를 계산한다)", async () => {
    const t = setup();
    warmUp(t.clock);
    race(t, [
      { id: "host", rt: 125 },
      { id: "g1", rt: 120 },
    ]);
    t.clock.advance(1000);
    await until(() => t.resolved.length === 1);
    const r = t.resolved[0] as ClaimsResolved;
    const items: RaceItem[] = r.entries.map((e, i) => ({
      claim: e.claim as ClaimMessage,
      rt: r.race?.rt[i] as number,
      owner: false,
    }));
    const drawn = await raceArrange(items, 10, `b${r.batch}`);
    expect(drawn.map((i) => i.claim.seat)).toEqual(order(r));
    // 뽑기 재료가 다르면(다른 묶음 번호) 결과가 바뀔 수 있다: 같은 재료로는 늘 같다
    expect(
      (await raceArrange([...items].reverse(), 10, `b${r.batch}`)).map(
        (i) => i.claim.seat,
      ),
    ).toEqual(order(r));
    t.clock.advance(6000);
    await new Promise((r2) => setTimeout(r2, 5));
    expect(t.objections).toEqual([]);
  });

  it("동점을 가르는 사이 다음 판이 열리면 그 판의 번호로 발표한다", async () => {
    const t = setup();
    warmUp(t.clock);
    race(t, [
      { id: "host", rt: 125 },
      { id: "g1", rt: 120 },
    ]);
    // 뽑기(해시)는 실제 비동기라 시계를 감는 사이에는 끝나지 않는다. 방장의 외침 뒤 g1 왕복과 여유가 지나면 묶음을 닫는다
    t.clock.advance(125 + SEND + 2 * 60 + RACE_GATHER.marginMs);
    expect(t.resolved).toHaveLength(0);
    t.showAt(2);
    await until(() => t.resolved.length === 1);
    expect(t.resolved[0]?.at).toBe(2);
    t.clock.advance(6_000);
    await new Promise((r) => setTimeout(r, 5));
    expect(t.objections).toEqual([]);
  });

  it.each([1, 2])(
    "동점을 가르는 사이 %i번이 본인인 판이 열리면 그 사람을 앞에 두고 발표한다",
    async (owner) => {
      const t = setup({ ones: [owner] });
      warmUp(t.clock);
      t.showAt(1);
      t.clock.advance(300);
      for (const id of ["g1", "g2"] as const)
        t.hubs[id].claim({}, { seen: 2, rtMs: 300 });
      // 묶음을 닫은 바로 뒤, 뽑기(해시)가 끝나기 전에 외친 판이 열린다
      t.clock.advance(60 + 2 * 60 + RACE_GATHER.marginMs);
      expect(t.resolved).toHaveLength(0);
      t.showAt(2);
      await until(() => t.resolved.length === 1);
      expect(t.resolved[0]?.at).toBe(2);
      expect(order(t.resolved[0])).toEqual([owner, 3 - owner]);
      t.clock.advance(6_000);
      await cryptoIdle();
      expect(t.objections).toEqual([]);
    },
  );

  it("방장이 순서를 바꿔 발표하면 참가자가 이의를 낸다", async () => {
    const t = setup({
      tamper: (r) => ({
        ...r,
        entries: [...r.entries].reverse(),
        ...(r.race ? { race: { rt: [...r.race.rt].reverse() } } : {}),
      }),
    });
    warmUp(t.clock);
    race(t, [
      { id: "host", rt: 300 },
      { id: "g1", rt: 200 },
    ]);
    t.clock.advance(1000);
    await until(() => t.resolved.length === 1);
    // 발표는 시계를 감은 뒤(마이크로태스크)에 나가므로 손님에게 닿을 시간을 더 준다
    t.clock.advance(500);
    await until(() =>
      t.objections.some((o) =>
        o.includes("방장 발표의 순서가 반응 시간 겨루기 순서와 달라요."),
      ),
    );
  });

  it("방장이 실제보다 빠르다고 적은 외침은 참가자가 반응 시간을 확인하지 못했다고 남긴다", async () => {
    const t = setup();
    warmUp(t.clock);
    race(t, [{ id: "host", rt: 1_300, report: 300 }]);
    t.clock.advance(2_000);
    await until(() => t.resolved.length === 1);
    // 발표는 시계를 감은 뒤(마이크로태스크)에 나가므로 손님에게 닿을 시간을 더 준다
    t.clock.advance(500);
    expect(t.objections.sort()).toEqual([
      "g1:반응 시간을 확인하지 못함",
      "g2:반응 시간을 확인하지 못함",
    ]);
  });

  it("같은 게임에서 또 확인하지 못해도 한 번만 남긴다", async () => {
    const t = setup();
    warmUp(t.clock);
    for (const board of [1, 2]) {
      t.showAt(board);
      t.pressAt("host", board, 1_300, 300);
      t.clock.advance(2_000);
      await until(() => t.resolved.length === board);
      t.clock.advance(500);
    }
    expect(t.objections.filter((o) => o.startsWith("g1"))).toEqual([
      "g1:반응 시간을 확인하지 못함",
    ]);
  });

  it("방장이 내 반응 시간을 늘려 적은 발표는 나만 확인하지 못했다고 남긴다", async () => {
    const t = setup({
      tamper: (r) => ({
        ...r,
        ...(r.race
          ? {
              race: {
                rt: r.race.rt.map((rt, i) =>
                  r.entries[i]?.claim.seat === 1 ? rt + 1_000 : rt,
                ),
              },
            }
          : {}),
      }),
    });
    warmUp(t.clock);
    race(t, [{ id: "g1", rt: 250 }]);
    t.clock.advance(1500);
    await until(() => t.resolved.length === 1);
    // 발표는 시계를 감은 뒤(마이크로태스크)에 나가므로 손님에게 닿을 시간을 더 준다
    t.clock.advance(500);
    expect(t.objections).toEqual(["g1:반응 시간을 확인하지 못함"]);
  });

  it("내 외침이 방장에게 늦게 닿아 여러 판 뒤에 발표돼도 내가 보낸 것으로 알아본다", async () => {
    // g1의 외침만 방장에게 1.3초 걸려 닿는다. 그사이 판이 13번까지 간다
    const t = setup({
      delay: (from, to, n, message) =>
        from === "g1" && (message as { kind?: unknown }).kind === "claim"
          ? 1300
          : BASE(from, to, n, message),
    });
    const heard: ClaimsResolved[] = [];
    t.hubs.g1.onResolved((r) => heard.push(r));
    warmUp(t.clock);
    race(t, [{ id: "g1", rt: 300 }]);
    // 판 1을 받기까지 60ms, 누르기 300ms, 누르고 있기 확인
    t.clock.advance(60 + 300 + SEND);
    for (let board = 2; board <= 13; board++) {
      t.showAt(board);
      t.clock.advance(100);
    }
    t.clock.advance(1000);
    await until(() => t.resolved.length === 1);
    // 발표는 시계를 감은 뒤(마이크로태스크)에 나가므로 손님에게 닿을 시간을 더 준다
    t.clock.advance(500);
    await until(() => heard.length === 1);
    expect(heard[0]?.entries.map((e) => [e.claim.seat, e.outcome])).toEqual([
      [1, { status: "ignored", reason: "stale" }],
    ]);
    expect(t.objections).toEqual([]);
  });

  it("다시 이어진 뒤 놓친 묶음 뒤에서 기다리다 온 판에 외쳐도 정직한 방장을 짚지 않는다", async () => {
    const t = setup();
    warmUp(t.clock);
    const { host, g1, g2 } = t.hubs;
    g1.hostLost();
    host.observe(1);
    g2.observe(1);
    g1.hostBack();
    // 묶음을 보내는 2초 사이에 2번 판이 나왔고, 1번 판 화면 바로 뒤에 닿는다
    t.clock.advance(100);
    host.observe(2);
    g2.observe(2);
    t.clock.advance(2_000);
    g1.observe(1);
    g1.observe(2);
    t.pressAt("g1", 2, 250);
    t.clock.advance(1_500);
    await until(() => t.resolved.length === 1);
    let checked = false;
    g1.onResolved(() => {
      checked = true;
    });
    t.clock.advance(500);
    await until(() => checked);
    await new Promise((r) => setTimeout(r, 5));
    // 묶음 뒤에서 기다린 2초 + 반응 250 + 청구가 가는 60 − 왕복 120 − 여유 50
    expect(t.resolved[0]?.race?.rt).toEqual([2_000 + 250 + 60 - 120 - 50]);
    expect(t.objections).toEqual([]);
  });

  /** g1이 지금 본 `board`에 250ms 뒤 외치고, 발표를 받아 견줄 때까지 */
  const g1Shouts = async (t: ReturnType<typeof setup>, board: number) => {
    let checked = false;
    t.hubs.g1.onResolved(() => {
      checked = true;
    });
    t.pressAt("g1", board, 250);
    t.clock.advance(1_500);
    await until(() => t.resolved.length === 1);
    t.clock.advance(500);
    await until(() => checked);
    await new Promise((r) => setTimeout(r, 5));
    return t.resolved[0]?.race?.rt[0];
  };

  it("끊긴 채 새 게임이 시작돼 첫 판을 늦게 보고 외쳐도 정직한 방장을 짚지 않는다", async () => {
    const t = setup();
    warmUp(t.clock);
    const { host, g1, g2 } = t.hubs;
    g1.hostLost();
    for (const h of [host, g1, g2]) h.reopen();
    host.observe(0);
    g2.observe(0);
    t.clock.advance(3_000);
    g1.hostBack();
    g1.observe(0);

    expect(await g1Shouts(t, 0)).toBeGreaterThan(3_000);
    expect(t.objections).toEqual([]);
  });

  it.each([
    ["날짜 시계가 1초 앞으로 가도", { date: 1_000, steady: 0 }],
    ["날짜 시계가 1초 뒤로 가도", { date: -1_000, steady: 0 }],
    ["잠들어 고른 시계가 1초 멈춰도", { date: 0, steady: -1_000 }],
  ])("내 기기의 %s 방장의 반응 시간을 그대로 확인한다", async (_name, skew) => {
    const t = setup();
    warmUp(t.clock);
    const { host, g1, g2 } = t.hubs;
    // g1은 판을 1.5초 늦게 받고, 그사이 시계가 벌어진다
    host.observe(1);
    g2.observe(1);
    t.clock.advance(1_000);
    t.skew.g1 = skew;
    t.clock.advance(500);
    g1.observe(1);

    expect(await g1Shouts(t, 1)).toBeGreaterThan(1_500);
    expect(t.objections).toEqual([]);
  });

  it("내 기기의 날짜 시계가 1초 앞으로 가도 방장 외침의 반응 시간을 그대로 확인한다", async () => {
    const t = setup();
    warmUp(t.clock);
    race(t, [{ id: "host", rt: 1_300 }]);
    t.clock.advance(700);
    t.skew.g1 = { date: 1_000, steady: 0 };
    t.clock.advance(1_300);
    await until(() => t.resolved.length === 1);
    t.clock.advance(500);
    expect(t.objections).toEqual([]);
  });

  it("방장의 날짜 시계가 1초 앞으로 가도 내 반응 시간은 그대로 발표된다", async () => {
    const t = setup();
    warmUp(t.clock);
    t.showAt(1);
    t.clock.advance(60);
    t.skew.host = { date: 1_000, steady: 0 };

    expect(await g1Shouts(t, 1)).toBe(250);
  });

  it("방장이 핑 답에 판 번호를 싣지 않으면 내 외침의 반응 시간을 확인하지 못했다고 남긴다", async () => {
    const t = setup({ noBoard: true });
    warmUp(t.clock);
    t.showAt(1);
    t.clock.advance(60);

    await g1Shouts(t, 1);
    expect(t.objections).toEqual(["g1:반응 시간을 확인하지 못함"]);
  });

  it("앞 게임에서 판 번호를 듣지 못한 것은 새 게임에 남지 않는다", async () => {
    const answers = { noBoard: true };
    const t = setup(answers);
    warmUp(t.clock);
    answers.noBoard = false;
    t.nextGame("host", "g1", "g2");
    t.clock.advance(1_000);

    await g1Shouts(t, 0);
    expect(t.objections).toEqual([]);
  });

  it("방장이 첫 판을 내기 전에 한 답에는 판 번호가 없어도 된다", async () => {
    const t = setup();
    const { host, g1 } = t.hubs;
    host.reopen();
    g1.reopen();
    t.clock.advance(1_000);
    host.observe(0);
    g1.observe(0);

    await g1Shouts(t, 0);
    expect(t.objections).toEqual([]);
  });

  it("행동과 함께 줄을 선 핑의 답이 방장의 외침을 앞질러도 방장 외침의 반응 시간을 그대로 확인한다", async () => {
    let slow = false;
    const t = setup({
      unordered: true,
      // 방장의 말이 g1에게 1.5초 늦게 닿는 동안, 줄을 선 답만 제때 닿는다
      delay: (from, to, n, message) =>
        slow && from === "host" && to === "g1" && !isOrdered(message)
          ? 1_500
          : BASE(from, to, n, message),
    });
    warmUp(t.clock);
    t.showAt(1);
    t.clock.advance(60);
    slow = true;
    t.pressAt("host", 1, 200);
    t.clock.advance(1_000);
    // 외칠 것이 있어야 행동 앞에 핑을 보낸다
    t.hubs.g1.claim({}, { seen: 1, rtMs: 850 });
    t.hubs.g1.beforeAct("host", 1);
    t.clock.advance(3_000);
    await until(() => t.resolved.length === 2);
    t.clock.advance(2_000);
    expect(t.objections).toEqual([]);
  });

  it("참가자의 핑은 방장에게만 간다", () => {
    const to = new Set<string>();
    const t = setup({
      delay: (from, peer, n, message) => {
        if (from === "g1" && kindOf(message) === "claim-ping") to.add(peer);
        return BASE(from, peer, n, message);
      },
    });
    warmUp(t.clock);
    expect([...to]).toEqual(["host"]);
  });

  it("참가자의 핑은 첫 화면을 받기 전에는 2초, 그 뒤에는 0.5초마다 간다", () => {
    let pings = 0;
    const t = setup({
      delay: (from, peer, n, message) => {
        if (from === "g1" && kindOf(message) === "claim-ping") pings++;
        return BASE(from, peer, n, message);
      },
    });
    // 새 게임을 연다: 아직 누구에게도 화면이 없다
    for (const hub of Object.values(t.hubs)) hub.reopen();
    t.clock.advance(6_000);
    expect(pings).toBe(3);
    for (const hub of Object.values(t.hubs)) hub.observe(1);
    // 화면을 받기 전에 정한 핑이 나간 뒤부터 센다
    t.clock.advance(2_000);
    pings = 0;
    t.clock.advance(6_000);
    expect(pings).toBe(12);
  });

  it("방장의 핑은 판을 낸 뒤에도 2초마다 간다", () => {
    let pings = 0;
    const t = setup({
      delay: (from, peer, n, message) => {
        if (
          from === "host" &&
          peer === "g1" &&
          kindOf(message) === "claim-ping"
        )
          pings++;
        return BASE(from, peer, n, message);
      },
    });
    for (const hub of Object.values(t.hubs)) hub.observe(1);
    t.clock.advance(6_000);
    expect(pings).toBe(3);
  });

  it("첫 화면을 받으면 0.5초 뒤에 첫 핑이 간다", () => {
    let pings = 0;
    const t = setup({
      delay: (from, peer, n, message) => {
        if (from === "g1" && kindOf(message) === "claim-ping") pings++;
        return BASE(from, peer, n, message);
      },
    });
    for (const hub of Object.values(t.hubs)) hub.reopen();
    t.clock.advance(100);
    for (const hub of Object.values(t.hubs)) hub.observe(1);
    t.clock.advance(HOST_PING_MS - 1);
    expect(pings).toBe(0);
    t.clock.advance(1);
    expect(pings).toBe(1);
  });

  describe("핑의 답은 보낸 차례로 온다", () => {
    /** `ms` 동안 방장의 답이 g1에게 가지 않다가 다시 간다 */
    const silent = (
      t: ReturnType<typeof setup>,
      host: { noPong?: boolean },
      ms: number,
    ) => {
      host.noPong = true;
      t.clock.advance(ms);
      host.noPong = false;
      t.clock.advance(1_000);
    };
    const UNSURE = ["g1:반응 시간을 확인하지 못함"];

    it("뒤 핑에만 답했으면 다음 화면이 온 때 확인하지 못했다고 남긴다", () => {
      const host = { noPong: false };
      const t = setup(host);
      warmUp(t.clock);
      silent(t, host, 1_000);
      t.hubs.g1.observe(0);
      expect(t.objections).toEqual([]);
      t.showAt(1);
      t.clock.advance(100);
      expect(t.objections).toEqual(UNSURE);
    });

    it("한 판 더 뒤에도 새 게임에서 건너뛴 답을 남긴다", () => {
      const host = { noPong: false };
      const t = setup(host);
      for (const hub of Object.values(t.hubs)) hub.observe(5);
      warmUp(t.clock);
      t.nextGame("host", "g1", "g2");
      t.clock.advance(1_000);
      silent(t, host, 1_000);
      t.showAt(1);
      t.clock.advance(100);
      expect(t.objections).toEqual(UNSURE);
    });

    it("첫 화면을 받기 전에 보낸 핑은 세지 않는다", () => {
      const host = { noPong: false };
      const t = setup(host);
      for (const hub of Object.values(t.hubs)) hub.reopen();
      host.noPong = true;
      t.clock.advance(3_000);
      host.noPong = false;
      for (const board of [0, 1]) {
        for (const hub of Object.values(t.hubs)) hub.observe(board);
        t.clock.advance(1_000);
      }
      expect(t.objections).toEqual([]);
    });

    it("보내지 못한 핑은 세지 않는다", () => {
      const options = { noPing: false };
      const t = setup(options);
      warmUp(t.clock);
      options.noPing = true;
      t.clock.advance(1_000);
      options.noPing = false;
      t.clock.advance(1_000);
      t.showAt(1);
      t.clock.advance(100);
      expect(t.objections).toEqual([]);
    });

    it("행동과 함께 줄을 선 핑의 답이 앞질러도 건너뛴 것으로 세지 않는다", () => {
      let slow = false;
      const t = setup({
        unordered: true,
        delay: (from, to, n, message) =>
          slow && from === "host" && to === "g1" && !isOrdered(message)
            ? 1_500
            : BASE(from, to, n, message),
      });
      warmUp(t.clock);
      slow = true;
      t.hubs.g1.claim({}, { seen: 0, rtMs: 7_000 });
      t.hubs.g1.beforeAct("host", 1);
      t.clock.advance(3_000);
      t.hubs.g1.observe(1);
      expect(t.objections).toEqual([]);
    });

    it("모두 답했으면 아무것도 남기지 않는다", () => {
      const t = setup();
      warmUp(t.clock);
      t.showAt(1);
      t.clock.advance(1_000);
      expect(t.objections).toEqual([]);
    });

    it("끊긴 사이에 답을 받지 못한 핑은 세지 않는다", () => {
      const host = { noPong: false };
      const t = setup(host);
      warmUp(t.clock);
      host.noPong = true;
      t.clock.advance(1_000);
      t.hubs.g1.hostLost();
      t.hubs.g1.hostBack();
      t.hubs.g1.observe(0);
      host.noPong = false;
      t.clock.advance(1_000);
      t.showAt(1);
      t.clock.advance(100);
      expect(t.objections).toEqual([]);
    });

    it("내 화면이 가려진 동안 보낸 핑은 세지 않는다", () => {
      const options = { noPong: false, hidden: false };
      const t = setup(options);
      warmUp(t.clock);
      options.hidden = true;
      // 가리기 전에 보낸 핑의 답은 다 받는다
      t.clock.advance(200);
      silent(t, options, 1_000);
      options.hidden = false;
      t.showAt(1);
      t.clock.advance(1_000);
      expect(t.objections).toEqual([]);
    });

    it.each([
      [7_900, UNSURE],
      [8_100, []],
    ])("앞 핑을 보내고 %dms 뒤에 뒤 핑의 답이 오면 %j", (late, expected) => {
      let slow = false;
      const host = {
        noPong: false,
        delay: ((from, to, n, message) =>
          slow && from === "host" && to === "g1" && kindOf(message) !== "claim"
            ? late - HOST_PING_MS - 60
            : BASE(from, to, n, message)) as DelayFn,
      };
      const t = setup(host);
      warmUp(t.clock);
      // 가던 답이 다 닿은 뒤 핑 하나만 답을 받지 못한다
      t.clock.advance(HOST_PING_MS - 60);
      host.noPong = true;
      t.clock.advance(HOST_PING_MS);
      host.noPong = false;
      slow = true;
      t.clock.advance(12_000);
      for (const hub of Object.values(t.hubs)) hub.observe(1);
      expect(t.objections).toEqual(expected);
    });

    it("연결이 오래 막혀 사라진 답은 세지 않는다", () => {
      let stuckUntil = 0;
      const host = {
        noPong: false,
        delay: ((from, to, n, message) =>
          from === "host" && to === "g1"
            ? Math.max(60, stuckUntil - t.clock.now())
            : BASE(from, to, n, message)) as DelayFn,
      };
      const t = setup(host);
      warmUp(t.clock);
      // 막힌 연결이 10초 만에 풀린다: 앞 답 하나는 사라지고 그 뒤 답은 함께 닿는다
      stuckUntil = t.clock.now() + 10_200;
      host.noPong = true;
      t.clock.advance(600);
      host.noPong = false;
      t.clock.advance(11_000);
      for (const hub of Object.values(t.hubs)) hub.observe(1);
      t.clock.advance(1_000);
      expect(t.objections).toEqual([]);
    });

    it("방장이 앞 게임을 닫은 뒤 새 게임을 열어 답하면 앞 게임의 핑은 세지 않는다", () => {
      const t = setup();
      warmUp(t.clock);
      t.showAt(1);
      t.clock.advance(1_000);
      // 방장은 끝난 게임의 통로를 닫고 한 판 더로 다시 열었는데, 앞 게임의 마지막 화면은 아직 오는 중이다
      t.hubs.host.close();
      t.clock.advance(1_000);
      t.hubs.host.reopen();
      t.hubs.host.observe(0);
      t.clock.advance(1_000);
      t.hubs.g1.observe(2);
      expect(t.objections).toEqual([]);
    });

    it("앞 게임에서 답을 건너뛴 것은 새 게임에 남지 않는다", () => {
      const host = { noPong: false };
      const t = setup(host);
      warmUp(t.clock);
      silent(t, host, 1_000);
      t.nextGame("host", "g1", "g2");
      t.showAt(1);
      t.clock.advance(1_000);
      expect(t.objections).toEqual([]);
    });
  });

  describe("새로고침한 방장이 남긴 것(`kept`)", () => {
    /** 방장이 남긴 것만 들고 다시 연다 */
    const reloadHost = (t: ReturnType<typeof setup>, board: number) => {
      const kept = JSON.parse(JSON.stringify(t.hubs.host.kept()));
      t.hubs.host.reopen();
      t.hubs.host.restore(kept);
      t.hubs.host.observe(board);
    };

    it("판은 아직 「늦음」이 아닌 것만 남긴다", () => {
      const t = setup();
      for (let board = 1; board <= 20; board++) t.hubs.host.observe(board);
      expect(t.hubs.host.kept().boards.map(([seen]) => seen)).toEqual([
        18, 19, 20,
      ]);
    });

    it("외침 아이디는 발표한 뒤에 남긴다", async () => {
      const t = setup();
      warmUp(t.clock);
      const shout = t.hubs.g1.claim({}, { seen: 0, rtMs: 250 });
      // 모으는 시간이 지나 순서를 정하는 중이다
      t.clock.advance(1_000);
      expect(t.hubs.host.kept().ids).toEqual([]);
      await until(() => t.resolved.length === 1);
      expect(t.hubs.host.kept().ids).toEqual([[shout?.claimId, 0]]);
    });

    it("되살린 아이디는 다시 새로고침해도 남고, 새 게임에는 남지 않는다", async () => {
      const t = setup();
      warmUp(t.clock);
      const shout = t.hubs.g1.claim({}, { seen: 0, rtMs: 250 });
      t.clock.advance(1_000);
      await until(() => t.resolved.length === 1);
      reloadHost(t, 0);
      expect(t.hubs.host.kept().ids).toEqual([[shout?.claimId, 0]]);
      t.nextGame("host");
      expect(t.hubs.host.kept().ids).toEqual([]);
    });

    it("다음 묶음 번호를 이어 쓴다", async () => {
      const t = setup();
      warmUp(t.clock);
      t.hubs.g1.claim({}, { seen: 0, rtMs: 250 });
      t.clock.advance(1_000);
      await until(() => t.resolved.length === 1);
      reloadHost(t, 0);
      t.hubs.g2.claim({}, { seen: 0, rtMs: 250 });
      t.clock.advance(1_000);
      await until(() => t.resolved.length === 2);
      expect(t.resolved.map((r) => r.batch)).toEqual([0, 1]);
    });

    it("앞 판의 외침도 돌아온 때부터 잰 아래 끝을 씌운다", async () => {
      const t = setup();
      warmUp(t.clock);
      t.hubs.host.observe(1);
      reloadHost(t, 1);
      t.clock.advance(3_000);
      t.hubs.g1.claim({}, { seen: 0, rtMs: 10 });
      t.clock.advance(1_000);
      await until(() => t.resolved.length === 1);
      // 3초 + 청구 60 - 누르고 있기 150 - 왕복 120 - 여유 50
      expect(t.resolved[0]?.race?.rt).toEqual([3_060 - SEND - 120 - 50]);
    });

    it("아이디는 마지막 예순네 개까지 남긴다", async () => {
      const t = setup();
      warmUp(t.clock);
      for (let i = 0; i < 70; i++)
        t.hubs.host.claim({}, { seen: 0, rtMs: 250 });
      t.clock.advance(1_000);
      await until(() => t.resolved.length === 1);
      const { ids } = t.hubs.host.kept();
      expect(ids).toHaveLength(64);
      expect(ids).toEqual(
        t.resolved[0]?.entries.slice(-64).map((e) => [e.claim.claimId, 0]),
      );
    });
  });

  it("새로고침한 방장이 다시 본 판에 외치면 다시 본 때부터 잰 반응 시간을 받아들인다", async () => {
    const t = setup();
    warmUp(t.clock);
    t.showAt(1);
    t.clock.advance(4_000);
    t.hubs.g1.hostLost();
    t.hubs.g1.hostBack();
    t.hubs.g1.observe(1);
    // 방장은 이 판을 이제 막 다시 보고 0.3초 뒤에 외친다
    t.pressAt("host", 1, 300);
    t.clock.advance(1_000);
    await until(() => t.resolved.length === 1);
    t.clock.advance(500);
    expect(t.objections.filter((o) => o.startsWith("g1"))).toEqual([]);
  });

  it("끊긴 것을 안 뒤 끊기기 전에 보낸 화면이 닿아도, 놓친 판을 늦게 본 것을 봐준다", async () => {
    const t = setup();
    warmUp(t.clock);
    const { host, g1, g2 } = t.hubs;
    host.observe(1);
    g2.observe(1);
    g1.hostLost();
    g1.observe(1);
    host.observe(2);
    g2.observe(2);
    t.clock.advance(3_000);
    g1.hostBack();
    g1.observe(2);

    expect(await g1Shouts(t, 2)).toBeGreaterThan(3_000);
    expect(t.objections).toEqual([]);
  });

  it("핑 답이 화면을 앞질러 온 뒤 끊겨도, 그 화면을 늦게 본 것을 모두 봐준다", async () => {
    const t = setup();
    warmUp(t.clock);
    const { host, g1, g2 } = t.hubs;
    // 1번 판 화면이 오지 않는 사이에 핑 둘이 오간다
    host.observe(1);
    g2.observe(1);
    t.clock.advance(HOST_PING_MS * 3);
    g1.hostLost();
    t.clock.advance(1_000);
    g1.hostBack();
    g1.observe(1);

    expect(await g1Shouts(t, 1)).toBeGreaterThan(HOST_PING_MS * 3 + 1_000);
    expect(t.objections).toEqual([]);
  });

  it("방장에게 늦게 닿은 남의 청구의 발표를 끊겨서 놓쳤어도 방장을 짚지 않는다", async () => {
    let dropped = false;
    const t = setup({
      // g2의 청구는 방장에게 4초 뒤에 닿는다
      delay: (from, to, n, message) =>
        from === "g2" && to === "host" ? 4_000 : BASE(from, to, n, message),
      tamper: (r) => {
        dropped = true;
        // 끊긴 g1은 이 발표를 받지 못한다
        return { ...r, game: "lost" };
      },
    });
    warmUp(t.clock);
    const { g1 } = t.hubs;
    t.hubs.g2.claim({}, { seen: 0, rtMs: 250 });
    // g1이 받고 2.1초가 지난 뒤 보낸 핑(3초 뒤)에 방장이 답한다
    t.clock.advance(3_500);
    g1.hostLost();
    t.clock.advance(1_500);
    await until(() => dropped);
    g1.hostBack();
    g1.observe(0);
    t.clock.advance(5_000);
    expect(t.objections.filter((o) => o.startsWith("g1"))).toEqual([]);
  });

  describe("새로고침한 방장이 내가 본 판보다 앞 판으로 돌아왔다", () => {
    /**
     * g1이 2번 판까지 보고 방장과 끊겼다 이어져 `shows`번 판을 받는다. 방장은 g2의 외침을 `at`번 판에서 발표했다고
     * 말한다. g1이 낸 이의와, g1이 그 판정을 앞서 본 것과 다른 판의 것으로 세었는지를 돌려준다
     */
    const heardBack = async (options: {
      restarted?: boolean;
      shows?: number;
      at?: number;
      /** 발표가 화면보다 먼저 닿는다 */
      before?: boolean;
      verdict?: string;
    }) => {
      const { restarted = true, shows = 1, at = 1, before, verdict } = options;
      const t = setup({
        tamper: (r) => ({
          ...r,
          at,
          entries: r.entries.map((e) =>
            verdict ? { ...e, outcome: { status: "judged", verdict } } : e,
          ),
        }),
      });
      warmUp(t.clock);
      const { host, g1, g2 } = t.hubs;
      for (const board of [1, 2])
        for (const hub of [host, g1, g2]) hub.observe(board);
      g1.hostLost();
      g1.hostBack(restarted);
      if (!before) g1.observe(shows);
      let heard = 0;
      g1.onResolved(() => heard++);
      g2.claim({}, { seen: 0, rtMs: 250 });
      t.clock.advance(1_000);
      await until(() => t.resolved.length === 1);
      t.clock.advance(100);
      if (before) {
        expect(heard).toBe(0);
        // 화면이 오지 않은 채 게임이 끝날 수도 있다
        expect(t.rejudged.has("g1")).toBe(true);
        g1.observe(shows);
      }
      expect(heard).toBe(1);
      return {
        objections: t.objections.filter((o) => o.startsWith("g1")),
        rejudged: t.rejudged.has("g1"),
      };
    };

    it.each([
      ["화면 뒤에", false],
      ["화면보다 먼저", true],
    ])(
      "그 판의 발표가 %s 와도 이의하지 않고, 다른 판에서 판정한 것으로 센다",
      async (_when, before) => {
        expect(await heardBack({ before })).toEqual({
          objections: [],
          rejudged: true,
        });
      },
    );

    it.each([
      ["방장의 연결이 그대로면", { restarted: false }, 1, 2],
      ["보여 준 판이 앞 판이 아니면", { shows: 2 }, 1, 2],
      ["먼저 온 발표가 보여 준 판과 다르면", { shows: 2, before: true }, 1, 2],
      ["보여 준 판보다도 앞이면", { at: 0 }, 0, 1],
    ])(
      "%s 발표의 판 번호가 다르다고 이의한다",
      async (_when, options, at, mine) => {
        expect((await heardBack(options)).objections).toEqual([
          `g1:0:방장 발표의 판 번호(${at})가 내가 받은 판(${mine})과 달라요.`,
        ]);
      },
    );

    it("판정이 다르면 이의한다", async () => {
      expect((await heardBack({ verdict: "miss" })).objections).toEqual([
        "g1:0:방장이 2번 자리의 청구(0번 판)를 다르게 판정했어요.",
      ]);
    });

    /** g1은 2번 판까지 보았고, 1번 판으로 돌아온 방장의 첫 화면보다 1번 판의 발표가 먼저 닿았다 */
    const beforeScreen = async (
      by: "g1" | "g2" = "g2",
      tamper: (r: ClaimsResolved) => ClaimsResolved = (r) => r,
    ) => {
      const t = setup({ tamper });
      warmUp(t.clock);
      const { g1 } = t.hubs;
      for (const hub of Object.values(t.hubs)) hub.observe(1);
      g1.observe(2);
      g1.hostLost();
      g1.hostBack(true);
      const heard: number[] = [];
      g1.onResolved((r) => heard.push(r.at));
      t.hubs[by].claim({}, { seen: 1, rtMs: 250 });
      t.clock.advance(1_000);
      await until(() => t.resolved.length === 1);
      t.clock.advance(100);
      return { t, heard };
    };

    it.each(["g1", "g2"] as const)(
      "첫 화면이 늦어도, 먼저 온 발표에 든 %s의 외침은 발표된 것으로 안다",
      async (by) => {
        const { t, heard } = await beforeScreen(by);
        t.clock.advance(15_000);
        t.hubs.g1.observe(1);
        expect(heard).toEqual([1]);
        expect(t.objections.filter((o) => o.startsWith("g1"))).toEqual([]);
      },
    );

    it("발표와 핑 답이 오래 밀렸다가 첫 화면보다 먼저 와도, 그 외침은 발표된 것으로 안다", async () => {
      const options = {
        noPong: false,
        unordered: true,
        delay: ((from, to, n, m) =>
          to === "g1" && kindOf(m) === "claims-resolved"
            ? 12_000
            : BASE(from, to, n, m)) as DelayFn,
      };
      const t = setup(options);
      warmUp(t.clock);
      const { g1 } = t.hubs;
      for (const hub of Object.values(t.hubs)) hub.observe(1);
      g1.observe(2);
      g1.hostLost();
      g1.hostBack(true);
      g1.claim({}, { seen: 1, rtMs: 250 });
      t.clock.advance(1_000);
      await until(() => t.resolved.length === 1);
      options.noPong = true;
      t.clock.advance(12_000);
      options.noPong = false;
      t.clock.advance(15_000);
      g1.observe(1);
      expect(t.objections.filter((o) => o.startsWith("g1"))).toEqual([]);
    });

    it("첫 화면이 늦어도, 먼저 온 발표의 내용은 직접 받은 외침과 견준다", async () => {
      const { t } = await beforeScreen("g2", (r) => ({
        ...r,
        entries: r.entries.map((e) => ({
          ...e,
          claim: { ...e.claim, rtMs: 290 },
        })),
      }));
      t.clock.advance(15_000);
      t.hubs.g1.observe(1);
      expect(t.objections).toContain(
        "g1:null:방장 발표 속 2번 자리 청구가 내가 직접 받은 것과 달라요.",
      );
    });

    it.each([
      ["같은 연결로", false],
      ["또 새로고침해", true],
    ])(
      "첫 화면이 오기 전에 %s 다시 이어져도, 먼저 온 발표를 그 화면으로 본다",
      async (_how, restarted) => {
        const { t, heard } = await beforeScreen();
        t.hubs.g1.hostLost();
        t.hubs.g1.hostBack(restarted);
        t.hubs.g1.observe(1);
        expect(heard).toEqual([1]);
        expect(t.objections.filter((o) => o.startsWith("g1"))).toEqual([]);
      },
    );

    it.each([
      ["같은 연결로", false],
      ["또 새로고침해", true],
    ])(
      "먼저 온 발표를 듣고 %s 다시 이어져 다음 판을 받으면, 이의하지 않고 다른 판에서 판정한 것으로 센다",
      async (_how, restarted) => {
        const { t, heard } = await beforeScreen();
        t.hubs.g1.hostLost();
        t.hubs.g1.hostBack(restarted);
        t.hubs.g1.observe(2);
        expect(heard).toEqual([1]);
        expect(t.objections.filter((o) => o.startsWith("g1"))).toEqual([]);
        expect(t.rejudged.has("g1")).toBe(true);
      },
    );

    it.each([
      ["보인 판까지만 닿았으면 세지 않는다", false],
      ["뒤 판이 닿아 있었으면 다른 판에서 판정한 것으로 센다", true],
    ])(
      "새로고침한 방장의 발표를 듣고 첫 화면이 오기 전에 다시 이어질 때, %s",
      async (_what, arrived) => {
        const t = setup();
        warmUp(t.clock);
        const { g1, g2 } = t.hubs;
        for (const hub of Object.values(t.hubs)) hub.observe(1);
        if (arrived) g1.arrive(2);
        g1.hostLost();
        g1.hostBack(true);
        g2.claim({}, { seen: 1, rtMs: 250 });
        t.clock.advance(1_000);
        await until(() => t.resolved.length === 1);
        t.clock.advance(100);
        g1.hostLost();
        g1.hostBack();
        expect(t.rejudged.has("g1")).toBe(arrived);
      },
    );

    it.each([
      ["내가 본 판의", 1],
      ["내가 본 판보다 앞 판의", 2],
    ])(
      "첫 화면을 기다리는 동안 들은 %s 발표는 512개까지 기억하고, 넘으면 맞춰 보지 못한 것으로 센다",
      (_which, mine) => {
        const t = setup();
        warmUp(t.clock);
        const { host, g1 } = t.hubs;
        for (const hub of Object.values(t.hubs)) hub.observe(1);
        g1.observe(mine);
        g1.hostLost();
        g1.hostBack(true);
        const { transport } = (
          host as unknown as { options: { transport: Transport } }
        ).options;
        const heard: number[] = [];
        g1.onResolved((r) => heard.push(r.batch));
        const tell = (batch: number) => {
          const told = { v: 1, kind: "claims-resolved", game: "race", batch };
          transport.send({ ...told, at: 1, entries: [], race: { rt: [] } });
        };
        for (let batch = 0; batch < 512; batch++) tell(batch);
        t.clock.advance(1_000);
        expect(t.rejudged.has("g1")).toBe(mine === 2);
        tell(512);
        t.clock.advance(1_000);
        expect(t.rejudged.has("g1")).toBe(true);
        g1.observe(1);
        expect(heard).toHaveLength(mine === 2 ? 512 : 513);
      },
    );

    it.each([
      ["같은 연결로 다시 이어져 다음 판을", false],
      ["또 새로고침해 다음 판을", true],
      ["새 게임을 열어 그 게임의 2번 판을", null],
    ])(
      "지금 판의 발표를 들은 뒤, 방장이 %s 첫 화면으로 보여도 이의하지 않는다",
      async (_how, restarted) => {
        const t = setup();
        warmUp(t.clock);
        const { g1, g2 } = t.hubs;
        for (const hub of Object.values(t.hubs)) hub.observe(1);
        g1.hostLost();
        g1.hostBack(true);
        const heard: number[] = [];
        g1.onResolved((r) => heard.push(r.at));
        g2.claim({}, { seen: 1, rtMs: 250 });
        t.clock.advance(1_000);
        await until(() => t.resolved.length === 1);
        t.clock.advance(100);
        expect(heard).toEqual([1]);
        if (restarted === null) g1.reopen();
        else {
          g1.hostLost();
          g1.hostBack(restarted);
        }
        g1.observe(2);
        expect(t.objections.filter((o) => o.startsWith("g1"))).toEqual([]);
      },
    );

    /** 새로고침한 방장이 첫 화면보다 먼저 `at`번 판에서 발표하고, 첫 화면으로 `shows`번 판을 보인다. g1의 이의 */
    const firstScreen = async (at: number, shows: number) => {
      const t = setup({ tamper: (r) => ({ ...r, at }) });
      warmUp(t.clock);
      const { g1, g2 } = t.hubs;
      for (const hub of Object.values(t.hubs)) hub.observe(1);
      g1.hostLost();
      g1.hostBack(true);
      g2.claim({}, { seen: 1, rtMs: 250 });
      t.clock.advance(1_000);
      await until(() => t.resolved.length === 1);
      t.clock.advance(100);
      g1.observe(shows);
      return t.objections.filter((o) => o.startsWith("g1"));
    };

    it("먼저 온 발표의 판 번호가 첫 화면의 판보다 앞이면 이의한다", async () => {
      expect(await firstScreen(1, 2)).toEqual([
        "g1:0:방장 발표의 판 번호(1)가 내가 받은 판(2)과 달라요.",
      ]);
    });

    it("방장이 첫 화면을 보낸 뒤 나아가 발표한 것이 그 화면보다 먼저 와도 이의하지 않는다", async () => {
      expect(await firstScreen(2, 1)).toEqual([]);
    });

    it("발표는 첫 화면을 기다리는 동안에도 들은 차례대로 안다", async () => {
      const t = setup();
      warmUp(t.clock);
      const { host, g1 } = t.hubs;
      g1.observe(2);
      g1.hostLost();
      g1.hostBack(true);
      const heard: number[] = [];
      const checked: number[] = [];
      g1.onHeard((r) => heard.push(r.at));
      g1.onResolved((r) => checked.push(r.at));
      const { transport } = (
        host as unknown as { options: { transport: Transport } }
      ).options;
      for (const at of [1, 2]) {
        const told = { v: 1, kind: "claims-resolved", game: "race", at };
        transport.send({ ...told, batch: at, entries: [], race: { rt: [] } });
      }
      t.clock.advance(1_000);
      expect([heard, checked]).toEqual([[1, 2], [2]]);
      g1.observe(2);
      expect([heard, checked]).toEqual([
        [1, 2],
        [2, 1],
      ]);
    });

    /** 1번 판에서 한 장인 사람이 `ones`일 때의 동점 발표를 들은 뒤, 다시 이어져 처음 본 것과 같은 1번 판을 받는다 */
    const tieThenSameBoard = async (ones: number[], restarted: boolean) => {
      const options = { ones: [OWNER] };
      const t = setup(options);
      warmUp(t.clock);
      const { host, g1, g2 } = t.hubs;
      for (const board of [1, 2])
        for (const hub of [host, g1, g2]) hub.observe(board);
      options.ones = ones;
      for (const g of [g1, g2]) g.hostLost();
      host.reopen();
      for (const board of [0, 1]) host.observe(board);
      for (const g of [g1, g2]) {
        g.hostBack(true);
        g.claim({}, { seen: 1, rtMs: 5_000 });
      }
      t.clock.advance(1_500);
      await until(() => t.resolved.length === 1);
      t.clock.advance(100);
      expect(order(t.resolved[0])).toEqual([1, OWNER]);
      options.ones = [OWNER];
      for (const g of [g1, g2]) {
        g.hostLost();
        g.hostBack(restarted);
        g.observe(1);
      }
      await cryptoIdle();
      return t;
    };

    it("발표를 들은 뒤 새로고침한 방장과 다시 이어져도, 정직한 방장의 순서를 이의하지 않는다", async () => {
      const t = await tieThenSameBoard([1], true);
      expect(t.objections).toEqual([]);
      expect(t.rejudged.has("g1")).toBe(true);
      expect(t.unordered.size).toBe(0);
    });

    it("발표를 들은 뒤 같은 연결로 다시 이어졌으면, 그 순서를 화면의 판과 견준다", async () => {
      const t = await tieThenSameBoard([1], false);
      expect(t.objections).toEqual(
        ["g1", "g2"].map(
          (id) => `${id}:0:방장 발표의 순서가 반응 시간 겨루기 순서와 달라요.`,
        ),
      );
    });

    it("다시 이어진 뒤 새로 들은 발표만 첫 화면의 판 번호와 견준다", async () => {
      const t = setup();
      warmUp(t.clock);
      const { host, g1 } = t.hubs;
      g1.observe(3);
      const { transport } = (
        host as unknown as { options: { transport: Transport } }
      ).options;
      for (const [batch, restarted] of [true, false].entries()) {
        g1.hostLost();
        g1.hostBack(restarted);
        const told = { v: 1, kind: "claims-resolved", game: "race", batch };
        transport.send({ ...told, at: batch, entries: [], race: { rt: [] } });
        t.clock.advance(1_000);
      }
      g1.observe(2);
      expect(t.objections.filter((o) => o.startsWith("g1"))).toEqual([
        "g1:0:방장 발표의 판 번호(1)가 내가 받은 판(2)과 달라요.",
      ]);
    });

    it("한 판 더에서는 앞 게임에서 먼저 온 발표를 보지 않는다", async () => {
      const { t, heard } = await beforeScreen();
      t.nextGame("host", "g1", "g2");
      expect(heard).toEqual([]);
    });

    /** 방장이 새로고침하고, 방장과 g1이 `boards`를 차례로 본다 */
    const comesBack = (t: ReturnType<typeof setup>, ...boards: number[]) => {
      const { host, g1 } = t.hubs;
      t.clock.advance(5_000);
      host.reopen();
      g1.hostLost();
      g1.hostBack(true);
      for (const board of boards)
        for (const hub of [host, g1]) hub.observe(board);
    };

    /** 1번 판까지 보고 방장이 0번 판으로 돌아왔다가 1번 판이 다시 나온다. 그때 한 장인 사람은 `ones`다 */
    const replayed = (ones: number[]) => {
      const options = { ones: [OWNER] };
      const t = setup(options);
      warmUp(t.clock);
      for (const hub of Object.values(t.hubs)) hub.observe(1);
      options.ones = ones;
      comesBack(t, 0, 1);
      return t;
    };

    it("다시 나온 판은 새로 받은 화면으로 안다", async () => {
      const t = replayed([OWNER]);
      expect(await g1Shouts(t, 1)).toBeLessThan(1_000);
      expect(t.objections.filter((o) => o.startsWith("g1"))).toEqual([]);
    });

    it.each([
      ["전과 같으면 세지 않는다", [OWNER], false],
      ["전과 다르면 센다", [1], true],
    ])("다시 나온 판의 외침은, 그 판이 %s", async (_when, ones, rejudged) => {
      const t = replayed(ones);
      await g1Shouts(t, 1);
      expect(t.rejudged.has("g1")).toBe(rejudged);
    });

    /**
     * 모두 1번 판까지 보았다. 새로고침한 방장은 1번 판부터 두어 `shows`번 판에서 참가자와 다시 이어진다. 그 뒤
     * `shouts`(g1과 g2가 본 판과 반응 시간)를 함께 낸다
     */
    const shoutsAfter = async (options: {
      shows: number;
      /** 방장이 다시 둔 판에서 한 장인 사람 */
      ones?: number[];
      shouts?: [board: number, rt: number][];
      /** 방장이 거꾸로 발표한다 */
      reversed?: boolean;
      /** 다시 이어진 뒤 한 판 더를 시작했다 */
      rematch?: boolean;
      /** 방장의 연결 아이디가 바뀌었다 */
      restarted?: boolean;
      /** 방장이 다시 둔 판의 화면이 전에 본 것과 다르다 */
      redone?: boolean;
      /** 참가자와 이어지기 전에 1번이 외침에 걸려 카드를 받아, 2번만 한 장이다 */
      caught?: boolean;
      /** 이어진 뒤 다음 판이 나왔다 */
      next?: boolean;
      /** 이어졌지만 첫 화면이 아직 오지 않았다 */
      waiting?: boolean;
    }) => {
      const { shows, caught, shouts = [], reversed } = options;
      const { ones = caught ? [1, OWNER] : [OWNER] } = options;
      const room = {
        ones: [OWNER],
        tamper: (r: ClaimsResolved) =>
          reversed
            ? {
                ...r,
                entries: [...r.entries].reverse(),
                race: { rt: [...(r.race?.rt ?? [])].reverse() },
              }
            : r,
      };
      const t = setup(room);
      const { host, g1, g2 } = t.hubs;
      const guests = [g1, g2];
      warmUp(t.clock);
      for (const hub of [host, ...guests]) hub.observe(1);
      room.ones = ones;
      t.clock.advance(5_000);
      for (const g of guests) g.hostLost();
      host.reopen();
      for (let board = 0; board <= shows; board++) host.observe(board);
      if (caught) room.ones = [OWNER];
      for (const g of guests) {
        g.hostBack(options.restarted ?? true);
        if (!options.waiting)
          g.observe(options.redone ? { board: shows, redone: true } : shows);
      }
      if (options.next)
        for (const hub of [host, ...guests]) hub.observe(shows + 1);
      if (options.rematch) {
        room.ones = [OWNER];
        t.nextGame("host", "g1", "g2");
        for (const hub of [host, ...guests]) hub.observe(1);
      }
      const [first = [1, 250], second = first] = shouts;
      t.pressAt("g1", ...first);
      t.pressAt("g2", ...second);
      t.clock.advance(1_500);
      await until(() => t.resolved.length === 1);
      expect(t.resolved[0]?.entries.length).toBe(2);
      t.clock.advance(100);
      // 순서를 견주는 해시가 끝나야 결과가 나온다
      await cryptoIdle();
      return {
        objections: t.objections.filter((o) => o.startsWith("g1")),
        rejudged: t.rejudged.has("g1"),
        unordered: t.unordered.has("g1"),
      };
    };

    it("다시 둔 판에서 한 장인 사람이 달라졌어도 정직한 방장에게 이의하지 않는다", async () => {
      const redone = { shows: 1, ones: [1], redone: true };
      expect(await shoutsAfter(redone)).toEqual({
        objections: [],
        rejudged: true,
        unordered: false,
      });
    });

    it.each([
      [
        "다시 둔 판에서 한 장인 사람이 달라지고 그다음 판에서 이어져도",
        { shows: 2, ones: [1] },
      ],
      [
        "연결이 그대로인 방장과 처음 보는 판에서 이어져도",
        { shows: 2, restarted: false, caught: true, shouts: [[2, 250]] },
      ],
      [
        "새로고침한 방장과 처음 보는 판에서 이어져도",
        { shows: 2, caught: true, shouts: [[2, 250]] },
      ],
      [
        "다시 둔 판에서 한 장인 사람이 전에 본 것과 같아도",
        { shows: 1, caught: true, redone: true },
      ],
      [
        "다시 둔 판의 발표가 첫 화면보다 먼저 와도",
        { shows: 1, ones: [1], waiting: true },
      ],
    ] as [string, Parameters<typeof shoutsAfter>[0]][])(
      "%s 정직한 방장에게 이의하지 않는다",
      async (_when, options) => {
        expect(await shoutsAfter(options)).toEqual({
          objections: [],
          rejudged: false,
          unordered: true,
        });
      },
    );

    it("새로고침한 참가자가 처음 본 판의 순서가 아는 것과 달라도 정직한 방장에게 이의하지 않는다", async () => {
      // 방장이 함께 뽑은 차례는 1번이 먼저다. 참가자가 처음 본 화면에서는 2번만 한 장이다
      const t = setup({ ones: [1, OWNER], resumed: [OWNER] });
      const shown = t.clock.now();
      warmUp(t.clock);
      const waited = t.clock.now() - shown;
      for (const id of ["g1", "g2"] as const)
        t.pressAt(id, 0, 250, waited + 250);
      t.clock.advance(1_500);
      await until(() => t.resolved.length === 1);
      t.clock.advance(100);
      await cryptoIdle();
      expect(t.objections).toEqual([]);
      expect([...t.unordered].sort()).toEqual(["g1", "g2"]);
    });

    it("처음 보는 판에서 이어져도, 발표의 순서가 내가 아는 것과 같으면 표시하지 않는다", async () => {
      const first = { shows: 2, restarted: false, shouts: [[2, 250]] };
      expect(
        await shoutsAfter(first as Parameters<typeof shoutsAfter>[0]),
      ).toEqual({ objections: [], rejudged: false, unordered: false });
    });

    it.each([
      ["연결이 그대로인 방장", { shows: 2, restarted: false }],
      ["연결이 그대로인 방장과 이어진 판", { shows: 1, restarted: false }],
      ["같은 판으로 돌아온 방장", { shows: 1 }],
      [
        "연결이 그대로인 방장과 이어진 뒤 나온 판",
        { shows: 2, restarted: false, next: true, shouts: [[3, 250]] },
      ],
      [
        "새로고침한 방장과 이어진 뒤 나온 판",
        { shows: 2, next: true, shouts: [[3, 250]] },
      ],
      [
        "반응 시간이 다른 두 외침",
        {
          shows: 2,
          shouts: [
            [1, 250],
            [1, 300],
          ],
        },
      ],
      [
        "서로 다른 판의 두 외침",
        {
          shows: 2,
          shouts: [
            [0, 250],
            [1, 250],
          ],
        },
      ],
      ["한 판 더의 판", { shows: 2, rematch: true }],
      [
        "앞 게임에서 도중부터 본 번호의 판",
        { shows: 1, redone: true, rematch: true },
      ],
    ] as [string, Parameters<typeof shoutsAfter>[0]][])(
      "순서를 거꾸로 발표하면 이의한다(%s)",
      async (_what, options) => {
        expect(await shoutsAfter({ ...options, reversed: true })).toEqual({
          objections: [
            "g1:0:방장 발표의 순서가 반응 시간 겨루기 순서와 달라요.",
          ],
          rejudged: false,
          unordered: false,
        });
      },
    );

    /** 방장이 거듭 새로고침했고, 참가자가 처음 본 판과 같아 보이는 1번 판에서 이어진다. `first`는 앞서 이어진 첫 화면, `last`는 그 1번 판의 화면 */
    const looksSame = async (first: Screen, last: Screen) => {
      const room = { ones: [OWNER] };
      const t = setup(room);
      const { host, g1, g2 } = t.hubs;
      const guests = [g1, g2];
      warmUp(t.clock);
      for (const hub of [host, ...guests]) hub.observe(1);
      const meets = (screen: Screen) => {
        for (const g of guests) {
          g.hostLost();
          g.hostBack(true);
          g.observe(screen);
        }
      };
      host.reopen();
      room.ones = [1, OWNER];
      for (const board of [0, 1]) host.observe(board);
      const kept = host.kept();
      if (first === 2) host.observe(2);
      meets(first);
      // 1번이 외침에 걸려 카드를 받은 1번 판에서 방장이 한 번 더 새로고침했다
      host.reopen();
      host.restore(kept);
      room.ones = [OWNER];
      host.observe(1);
      meets(last);
      for (const id of ["g1", "g2"] as const) t.pressAt(id, 1, 250);
      t.clock.advance(1_500);
      await until(() => t.resolved.length === 1);
      t.clock.advance(100);
      await cryptoIdle();
      return { objections: t.objections, rejudged: [...t.rejudged].sort() };
    };

    it.each([
      ["그 판", { board: 1, redone: true }, 1],
      ["그다음 판", 2, 1],
      [
        "그 판, 지금 화면은 처음 보는 것",
        { board: 1, redone: true },
        { board: 1, redone: "again" },
      ],
    ] as [string, Screen, Screen][])(
      "거듭 새로고침한 방장의 판이 처음 본 판과 같아 보여도 정직한 방장에게 이의하지 않는다(앞서 이어진 화면은 %s)",
      async (_when, first, last) => {
        expect(await looksSame(first, last)).toEqual({
          objections: [],
          rejudged: ["g1", "g2"],
        });
      },
    );

    it("앞 게임에서 본 번호의 판도 새 게임에서 도중부터 봤으면 정직한 방장에게 이의하지 않는다", async () => {
      const room = { ones: [OWNER] };
      const t = setup(room);
      const { host, g1, g2 } = t.hubs;
      warmUp(t.clock);
      for (const hub of [host, g1, g2]) hub.observe(1);
      t.nextGame("host", "g1", "g2");
      for (const g of [g1, g2]) g.hostLost();
      room.ones = [1, OWNER];
      host.observe(1);
      // 1번이 외침에 걸려 카드를 받은 뒤에 이어진다
      room.ones = [OWNER];
      for (const g of [g1, g2]) {
        g.hostBack();
        g.observe(1);
      }
      for (const id of ["g1", "g2"] as const) t.pressAt(id, 1, 250);
      t.clock.advance(1_500);
      await until(() => t.resolved.length === 1);
      t.clock.advance(100);
      await cryptoIdle();
      expect(t.objections).toEqual([]);
      expect([...t.unordered].sort()).toEqual(["g1", "g2"]);
    });

    it.each([
      ["도중부터 봐도 정직한 방장에게 이의하지 않는다", true],
      ["처음부터 봤는데 순서를 거꾸로 발표하면 이의한다", false],
    ])("돌아온 방장이 다시 낸 판을 %s", async (_when, missed) => {
      const room = {
        ones: [OWNER],
        tamper: (r: ClaimsResolved) =>
          missed ? r : { ...r, entries: [...r.entries].reverse() },
      };
      const t = setup(room);
      const { host, g1, g2 } = t.hubs;
      const guests = [g1, g2];
      warmUp(t.clock);
      for (const hub of [host, ...guests]) hub.observe(1);
      const meets = (board: number, restarted: boolean) => {
        for (const g of guests) {
          g.hostLost();
          g.hostBack(restarted);
          g.observe(board);
        }
      };
      // 방장이 새로고침하기 전의 2번 판도 도중부터 보았다
      meets(2, false);
      host.reopen();
      for (const board of [0, 1]) host.observe(board);
      meets(1, true);
      room.ones = [1, OWNER];
      host.observe(2);
      if (missed) {
        // 1번이 외침에 걸려 카드를 받은 뒤에 다시 이어진다
        room.ones = [OWNER];
        meets(2, false);
      } else for (const g of guests) g.observe(2);
      for (const id of ["g1", "g2"] as const) t.pressAt(id, 2, 250);
      t.clock.advance(1_500);
      await until(() => t.resolved.length === 1);
      t.clock.advance(100);
      await cryptoIdle();
      const told = "0:방장 발표의 순서가 반응 시간 겨루기 순서와 달라요.";
      expect(t.objections.sort()).toEqual(
        missed ? [] : [`g1:${told}`, `g2:${told}`],
      );
      expect([...t.unordered].sort()).toEqual(missed ? ["g1", "g2"] : []);
    });

    /** 모두 1번 판을 본 뒤, 돌아온 방장이 1번 판을 다시 두고 2번 판에서 g1과 이어진다 */
    const meetsLater = (options: Parameters<typeof setup>[0]) => {
      const t = setup(options);
      const { host, g1, g2 } = t.hubs;
      warmUp(t.clock);
      for (const hub of [host, g1, g2]) hub.observe(1);
      comesBack(t);
      for (const board of [0, 1, 2]) host.observe(board);
      g1.observe(2);
      return t;
    };

    it("동점 묶음이 다른 두 외침의 차례를 바꿔 발표하면 이의한다", async () => {
      // 258은 250과 한 묶음이고, 266은 250과 동점이 아니라 다음 묶음이다
      const swapLast = <T>([a, b, c]: T[]) => [a, c, b] as T[];
      const t = meetsLater({
        ones: [0],
        tamper: (r) => ({
          ...r,
          entries: swapLast(r.entries),
          race: { rt: swapLast(r.race?.rt ?? []) },
        }),
      });
      t.pressAt("host", 1, 250);
      t.pressAt("g2", 1, 258);
      t.pressAt("g1", 1, 266);
      t.clock.advance(1_500);
      await until(() => t.resolved.length === 1);
      expect(t.resolved[0]?.race?.rt).toEqual([250, 258, 266]);
      t.clock.advance(100);
      await cryptoIdle();
      expect(t.objections.filter((o) => o.startsWith("g1"))).toEqual([
        "g1:0:방장 발표의 순서가 반응 시간 겨루기 순서와 달라요.",
      ]);
    });

    it.each([
      ["다시 둔 판의 다른 순서, 맞는 순서", [1, 1], [0], "rejudged"],
      ["처음 본 판의 다른 순서, 맞는 순서", [2, 1], [0], "unordered"],
      ["다시 둔 판과 처음 본 판의 다른 순서", [1, 2], [0, 1], "rejudged"],
      ["처음 본 판과 다시 둔 판의 다른 순서", [2, 1], [0, 1], "rejudged"],
    ] as const)(
      "발표를 여럿 받으면 가장 앞선 까닭이 남는다: %s",
      async (_what, boards, differ: readonly number[], doubt) => {
        const room = {
          ones: [OWNER],
          tamper: (r: ClaimsResolved) =>
            differ.includes(r.batch)
              ? { ...r, entries: [...r.entries].reverse() }
              : r,
        };
        const t = setup(room);
        const { host, g1, g2 } = t.hubs;
        warmUp(t.clock);
        for (const hub of [host, g1, g2]) hub.observe(1);
        // 돌아온 방장의 1번 판은 한 장인 사람이 달라졌고, 2번 판은 g1이 끊긴 사이에 나온다
        room.ones = [1];
        comesBack(t);
        for (const board of [0, 1]) host.observe(board);
        g1.observe(1);
        g1.hostLost();
        host.observe(2);
        g1.hostBack();
        g1.observe(2);
        const shown = t.clock.now();
        for (const [batch, board] of boards.entries()) {
          const rt = t.clock.now() - shown + 250;
          for (const id of ["host", "g1"] as const)
            t.pressAt(id, board, 250, rt);
          t.clock.advance(1_500);
          await until(() => t.resolved.length === batch + 1);
          t.clock.advance(100);
          await cryptoIdle();
        }
        expect(t.objections.filter((o) => o.startsWith("g1"))).toEqual([]);
        expect(await t.hubs.g1.ordered()).toBe(doubt);
      },
    );

    it("순서를 견주는 사이 시작된 새 게임은 앞 게임의 발표로 세지 않는다", async () => {
      const t = meetsLater({
        tamper: (r) => ({ ...r, entries: [...r.entries].reverse() }),
      });
      const { g1 } = t.hubs;
      for (const id of ["host", "g1"] as const) t.pressAt(id, 1, 250);
      t.clock.advance(1_500);
      await until(() => t.resolved.length === 1);
      // 발표가 닿아 해시가 도는 사이
      t.clock.advance(100);
      const last = g1.ordered();
      t.nextGame("g1");
      expect(await last).toBe("unordered");
      expect(await g1.ordered()).toBe(null);
      expect(t.unordered.has("g1")).toBe(false);
    });

    /**
     * 모두 0번 판을 보았다. 방장은 `to`번 판까지 냈고 g1은 `seen` 판들만 보았다. 그 뒤 `shouts`를 함께 낸다.
     * `reversed`면 방장이 거꾸로 발표한다
     */
    const partlySeen = async (options: {
      to: number;
      seen: number[];
      shouts: [id: Id, board: number][];
      reversed?: boolean;
    }) => {
      const { to, seen, shouts, reversed } = options;
      // 1번이 한 장이다. 누가 한 장인지 모르는 기기는 함께 뽑아 2번을 앞에 둔다
      const t = setup({
        late: true,
        ones: [1],
        tamper: (r) =>
          reversed ? { ...r, entries: [...r.entries].reverse() } : r,
      });
      const { host, g1 } = t.hubs;
      const shown = t.clock.now();
      warmUp(t.clock);
      for (let board = 1; board <= to; board++) host.observe(board);
      for (const board of seen) g1.observe(board);
      for (const [id, board] of shouts)
        t.pressAt(id, board, 250, t.clock.now() - shown + 250);
      t.clock.advance(1_500);
      await until(() => t.resolved.length === 1);
      expect(t.resolved[0]?.entries.length).toBe(shouts.length);
      t.clock.advance(100);
      await cryptoIdle();
      return {
        objections: t.objections.filter((o) => o.startsWith("g1")),
        unordered: t.unordered.has("g1"),
        order: await g1.ordered(),
      };
    };

    it("한 발표에 여러 판의 외침이 들면 판마다 순서를 맞춰 본다", async () => {
      const shouts: [Id, number][] = [
        ["host", 2],
        ["g1", 2],
        ["g2", 1],
      ];
      expect(
        await partlySeen({ to: 2, seen: [2], shouts, reversed: true }),
      ).toEqual({
        objections: ["g1:0:방장 발표의 순서가 반응 시간 겨루기 순서와 달라요."],
        unordered: false,
        order: null,
      });
    });

    it("보지 못한 판의 동점 외침은 순서가 다르게 나와도 정직한 방장에게 이의하지 않는다", async () => {
      const shouts: [Id, number][] = [
        ["g1", 1],
        ["g2", 1],
      ];
      expect(await partlySeen({ to: 2, seen: [2], shouts })).toEqual({
        objections: [],
        unordered: true,
        order: "unordered",
      });
    });

    it("방장이 잊은 옛 판의 늦은 외침은 순서가 다르게 나와도 세지 않는다", async () => {
      const shouts: [Id, number][] = [
        ["g1", 0],
        ["g2", 0],
      ];
      expect(await partlySeen({ to: 11, seen: [9], shouts })).toEqual({
        objections: [],
        unordered: false,
        order: null,
      });
    });

    it("아직 나오지 않은 판의 동점 외침은 순서가 다르게 나와도 세지 않는다", async () => {
      const shouts: [Id, number][] = [
        ["g1", 3],
        ["g2", 3],
      ];
      expect(
        await partlySeen({ to: 2, seen: [2], shouts, reversed: true }),
      ).toEqual({
        objections: [],
        unordered: false,
        order: null,
      });
    });

    it("거듭 돌아온 방장의 판은 처음 본 판과 견준다", async () => {
      const t = replayed([1]);
      comesBack(t, 0, 1);
      await g1Shouts(t, 1);
      expect(t.rejudged.has("g1")).toBe(true);
    });

    it("거듭 돌아온 방장이 처음 본 판까지 오지 않았으면 다른 판에서 판정한 것으로 센다", async () => {
      const t = setup();
      warmUp(t.clock);
      for (const board of [1, 2])
        for (const hub of Object.values(t.hubs)) hub.observe(board);
      comesBack(t, 1);
      comesBack(t, 0, 1);
      await g1Shouts(t, 1);
      expect(t.rejudged.has("g1")).toBe(true);
    });

    /** 모두 1번 판을 보았고, g1에게 닿은 2번 판이 아직 보이지 않는 사이 방장이 1번 판으로 돌아왔다. 그 뒤 2번 판이 보인다 */
    const shownLate = (options: { ones: number[] }) => {
      const t = setup(options);
      warmUp(t.clock);
      const { g1 } = t.hubs;
      for (const hub of Object.values(t.hubs)) hub.observe(1);
      const before = g1.arrive(2);
      comesBack(t);
      t.hubs.host.observe(1);
      const back = g1.arrive(1);
      g1.observe(2, before);
      g1.observe(1, back);
      return t;
    };

    it("돌아오기 전에 닿은 화면이 늦게 보여도, 발표는 돌아온 판으로 본다", async () => {
      const t = shownLate({ ones: [OWNER] });
      await g1Shouts(t, 1);
      expect(t.objections.filter((o) => o.startsWith("g1"))).toEqual([]);
      expect(t.rejudged.has("g1")).toBe(true);
    });

    it("돌아오기 전에 닿은 화면이 아직 보이지 않아도, 그 앞 판의 발표는 다른 판에서 판정한 것으로 센다", async () => {
      const t = setup();
      warmUp(t.clock);
      for (const hub of Object.values(t.hubs)) hub.observe(1);
      t.hubs.g1.arrive(2);
      comesBack(t, 1);
      await g1Shouts(t, 1);
      expect(t.rejudged.has("g1")).toBe(true);
    });

    it("돌아오기 전에 닿아 늦게 보인 판이 다르게 다시 나오면, 그 판의 외침은 다른 판에서 판정한 것으로 센다", async () => {
      const options = { ones: [OWNER] };
      const t = shownLate(options);
      options.ones = [1];
      for (const id of ["host", "g1"] as const) t.hubs[id].observe(2);
      await g1Shouts(t, 2);
      expect(t.objections.filter((o) => o.startsWith("g1"))).toEqual([]);
      expect(t.rejudged.has("g1")).toBe(true);
    });

    it("돌아온 판보다 앞의 판은 돌아온 뒤에 늦게 보여도 그대로 견준다", async () => {
      const t = setup();
      warmUp(t.clock);
      const { host, g1, g2 } = t.hubs;
      const [one, two] = [g1.arrive(1), g1.arrive(2)];
      g1.arrive(3);
      comesBack(t);
      for (const board of [1, 2])
        for (const hub of [host, g2]) hub.observe(board);
      const back = g1.arrive(2);
      g1.observe(1, one);
      g1.observe(2, two);
      g1.observe(2, back);
      for (const hub of [host, g1, g2]) hub.observe(3);
      await g1Shouts(t, 1);
      expect(t.objections.filter((o) => o.startsWith("g1"))).toEqual([]);
      expect(t.rejudged.has("g1")).toBe(false);
    });

    it("거듭 돌아온 방장이면, 처음 돌아오기 전에 닿아 늦게 보인 판과도 견준다", async () => {
      const options = { ones: [OWNER] };
      const t = setup(options);
      warmUp(t.clock);
      const { host, g1 } = t.hubs;
      const before = g1.arrive(2);
      comesBack(t);
      g1.arrive(0);
      for (const board of [1, 2, 3]) g1.arrive(board);
      comesBack(t);
      const back = g1.arrive(2);
      g1.observe(2, before);
      options.ones = [1];
      host.observe(2);
      g1.observe(2, back);
      await g1Shouts(t, 2);
      expect(t.rejudged.has("g1")).toBe(true);
    });

    it("거듭 돌아온 방장의 판이 늦게 보여도, 처음 본 판과 견준다", async () => {
      const options = { ones: [OWNER] };
      const t = setup(options);
      warmUp(t.clock);
      const { host, g1 } = t.hubs;
      for (const hub of [host, g1]) hub.observe(1);
      comesBack(t, 0);
      const again = g1.arrive(1);
      comesBack(t, 0);
      options.ones = [1];
      g1.observe(1, again);
      for (const hub of [host, g1]) hub.observe(1);
      await g1Shouts(t, 1);
      expect(t.rejudged.has("g1")).toBe(true);
    });

    /** 방장이 2번 판을 냈지만 g1에게는 1번 판까지만 닿았다 */
    const screenBehind = () => {
      const t = setup();
      warmUp(t.clock);
      for (const hub of Object.values(t.hubs)) hub.observe(1);
      t.hubs.host.observe(2);
      return t;
    };

    it.each([
      ["새로고침한 방장이면 기다리지 않는다", true, []],
      [
        "같은 연결의 방장이면 이의한다",
        false,
        ["g1:0:방장이 나오지 않은 판 번호(2)를 말했어요."],
      ],
    ])(
      "끊기기 전에 들은 판의 화면이 다시 이어진 뒤에도 오지 않을 때, %s",
      (_who, restarted, objections) => {
        const t = screenBehind();
        t.clock.advance(HOST_PING_MS * 2);
        t.hubs.g1.hostLost();
        // 돌아온 방장은 1번 판에 있다
        t.hubs.host.reopen();
        t.hubs.host.observe(1);
        t.clock.advance(200);
        t.hubs.g1.hostBack(restarted);
        t.hubs.g1.observe(1);
        for (let i = 0; i < 20; i++) t.clock.advance(RACE_PING_MS);
        expect(t.objections.filter((o) => o.startsWith("g1"))).toEqual(
          objections,
        );
      },
    );

    it.each([
      ["그 앞 판으로 돌아오면 다른 판에서 판정한 것으로 센다", 1, true],
      ["그 판으로 돌아오면 세지 않는다", 2, false],
    ])(
      "2번 판에서 외침을 발표한 방장이 새로고침해 %s",
      async (_where, shows, rejudged) => {
        const t = screenBehind();
        await g1Shouts(t, 1);
        t.hubs.g1.observe(2);
        t.hubs.g1.hostLost();
        t.hubs.g1.hostBack(true);
        t.hubs.g1.observe(shows);
        expect(t.rejudged.has("g1")).toBe(rejudged);
      },
    );

    it.each([
      ["그 앞 판으로 돌아오면 다른 판에서 판정한 것으로 센다", 1, 1, true],
      ["거듭 새로고침해 그 앞 판으로 돌아와도 센다", 2, 1, true],
      ["그 판으로 돌아오면 세지 않는다", 1, 2, false],
    ])(
      "핑 답에서 들은 판의 화면이 오기 전에 방장이 새로고침해, %s",
      (_where, times, shows, rejudged) => {
        const t = screenBehind();
        t.clock.advance(HOST_PING_MS * 2);
        for (let i = 0; i < times; i++) {
          t.hubs.g1.hostLost();
          t.hubs.g1.hostBack(true);
        }
        t.hubs.g1.observe(shows);
        expect(t.rejudged.has("g1")).toBe(rejudged);
      },
    );

    it("돌아온 방장의 발표가 그 판의 화면보다 먼저 와도, 다른 판에서 판정한 것으로 세지 않는다", async () => {
      const t = screenBehind();
      t.hubs.g1.hostLost();
      t.hubs.g1.hostBack(true);
      await g1Shouts(t, 1);
      t.hubs.g1.observe(1);
      expect(t.rejudged.has("g1")).toBe(false);
    });

    it("한 판 더에서는 앞 게임에서 발표한 판을 잊는다", async () => {
      const t = screenBehind();
      await g1Shouts(t, 1);
      t.nextGame("host", "g1", "g2");
      comesBack(t, 0);
      expect(t.rejudged.has("g1")).toBe(false);
    });

    it("한 판 더에서는 앞 게임에서 돌아온 판을 잊는다", async () => {
      const t = replayed([1]);
      t.nextGame("host", "g1", "g2");
      await g1Shouts(t, 0);
      expect(t.rejudged.has("g1")).toBe(false);
    });
  });

  describe("방장과 다시 이어진 참가자가 받은 외침", () => {
    const UNSEEN = "g1:발표를 확인하지 못함";
    const leftOut = (seat: number, board: number) =>
      `g1:0:방장이 ${seat}번 자리의 청구(${board}번 판)를 발표하지 않았어요.`;
    /** g2의 외침이 g1에게 2초 걸려 닿는다. 그 뒤에 보낸 핑의 답도 함께 밀린다 */
    const LATE: DelayFn = (from, to, n, m) =>
      from === "g2" && to === "g1" && kindOf(m) === "claim"
        ? 2_000
        : BASE(from, to, n, m);
    /** g2의 핑 답이 g1에게 오지 않는다(시험이 끝난 뒤에나 닿는다) */
    const SILENT: DelayFn = (from, to, n, m) =>
      from === "g2" && to === "g1" && kindOf(m) === "claim-pong"
        ? 3_600_000
        : BASE(from, to, n, m);
    /** 방장의 발표가 아무에게도 닿지 않는 방에서 모두 1번 판을 본다 */
    const open = (options: NonNullable<Parameters<typeof setup>[0]> = {}) => {
      // 시험이 도중에 바꾸는 칸이 있어 받은 것을 그대로 넘긴다
      options.tamper = (r) => ({ ...r, game: "lost" });
      const t = setup(options);
      warmUp(t.clock);
      for (const hub of Object.values(t.hubs)) hub.observe(1);
      return {
        ...t,
        /** g1만 방장과 끊긴다. 1초 뒤 다시 이어져 지금 판을 받는다 */
        lose: () => {
          t.hubs.g1.hostLost();
          t.clock.advance(1_000);
        },
        back: () => {
          t.hubs.g1.hostBack();
          t.hubs.g1.observe(1);
        },
        /** g2가 외치고, g1이 발표를 기다릴 만큼 기다린 뒤 */
        g2Shouts: (seen: number) => {
          t.hubs.g2.claim({}, { seen, rtMs: 250 });
          t.clock.advance(15_000);
        },
        g1Said: () => t.objections.filter((o) => o.startsWith("g1")),
      };
    };

    it("끊긴 사이에 낸 외침이 다시 이어진 뒤에 닿으면 발표를 확인하지 못했다고 남긴다", () => {
      const t = open({ delay: LATE });
      t.lose();
      t.hubs.g2.claim({}, { seen: 1, rtMs: 250 });
      t.back();
      t.clock.advance(15_000);
      expect(t.g1Said()).toEqual([UNSEEN]);
    });

    it("다시 끊겼다 이어지면 그 사이에 낸 외침도 확인하지 못했다고 남긴다", () => {
      const t = open({ delay: LATE });
      t.lose();
      t.back();
      t.clock.advance(1_000);
      t.lose();
      t.hubs.g2.claim({}, { seen: 1, rtMs: 250 });
      t.back();
      t.clock.advance(15_000);
      expect(t.g1Said()).toEqual([UNSEEN]);
    });

    it("다시 끊기기 전에 보낸 핑의 답은 그 뒤에 낸 외침이라는 근거가 되지 않는다", () => {
      // g2가 g1에게 보내는 것은 모두 2초 걸린다
      const t = open({
        delay: (from, to, n, m) =>
          from === "g2" && to === "g1" ? 2_000 : BASE(from, to, n, m),
      });
      t.lose();
      t.back();
      t.clock.advance(100);
      t.lose();
      t.hubs.g2.claim({}, { seen: 1, rtMs: 250 });
      t.back();
      t.clock.advance(15_000);
      expect(t.g1Said()).toEqual([UNSEEN]);
    });

    it("돌아온 방장이 내가 본 판보다 앞 판을 보여도, 내가 본 판의 늦은 외침은 확인하지 못했다고 남긴다", () => {
      const t = open({ delay: LATE });
      t.lose();
      t.hubs.g2.claim({}, { seen: 1, rtMs: 250 });
      t.hubs.g1.hostBack();
      t.hubs.g1.observe(0);
      t.clock.advance(15_000);
      expect(t.g1Said()).toEqual([UNSEEN]);
    });

    it("발표를 확인하지 못했다는 글을 되풀이하지 않는다", () => {
      const t = open({ delay: SILENT, unordered: true });
      t.lose();
      t.back();
      t.g2Shouts(1);
      t.g2Shouts(1);
      expect(t.g1Said()).toEqual([UNSEEN]);
    });

    it("새 판을 보고 낸 외침은 핑의 답과 상관없이 방장이 발표해야 한다", () => {
      const t = open({ delay: SILENT, unordered: true });
      t.lose();
      t.back();
      for (const hub of Object.values(t.hubs)) hub.observe(2);
      t.g2Shouts(2);
      expect(t.g1Said()).toEqual([leftOut(2, 2)]);
    });

    it("새 게임의 외침은 핑의 답과 상관없이 방장이 발표해야 한다", () => {
      const t = open({ delay: SILENT, unordered: true });
      t.lose();
      t.back();
      t.nextGame("host", "g1", "g2");
      t.g2Shouts(0);
      expect(t.g1Said()).toEqual([leftOut(2, 0)]);
    });

    it("다시 이어진 뒤 내가 낸 외침은 방장이 발표해야 한다", () => {
      const t = open();
      t.lose();
      t.back();
      t.hubs.g1.claim({}, { seen: 1, rtMs: 250 });
      t.clock.advance(15_000);
      expect(t.g1Said()).toEqual([leftOut(1, 1)]);
    });

    it("다시 이어진 뒤 방장이 낸 외침은 핑의 답과 상관없이 방장이 발표해야 한다", () => {
      const t = open({
        unordered: true,
        delay: (from, to, n, m) =>
          from === "host" && to === "g1" && kindOf(m) === "claim-pong"
            ? 2_000
            : BASE(from, to, n, m),
      });
      t.lose();
      t.back();
      t.hubs.host.claim({}, { seen: 1, rtMs: 250 });
      t.clock.advance(15_000);
      expect(t.g1Said()).toEqual([leftOut(0, 1)]);
    });

    it("다시 이어진 때 보낸 핑이 가지 못해도 그 뒤 핑에 답한 사람의 외침은 방장이 발표해야 한다", () => {
      let returned = -1;
      const t = open({
        unordered: true,
        delay: (from, to, n, m) =>
          from === "g1" && to === "g2" && t.clock.now() === returned
            ? 3_600_000
            : BASE(from, to, n, m),
      });
      t.lose();
      returned = t.clock.now();
      t.back();
      t.clock.advance(HOST_PING_MS + 200);
      t.g2Shouts(1);
      expect(t.g1Said()).toEqual([leftOut(2, 1)]);
    });

    it("새 판이 올 때까지만 다른 참가자에게도 핑을 보낸다", () => {
      const to = new Set<string>();
      const t = open({
        delay: (from, peer, n, m) => {
          if (from === "g1" && kindOf(m) === "claim-ping") to.add(peer);
          return BASE(from, peer, n, m);
        },
      });
      t.lose();
      t.back();
      expect([...to]).toEqual(["host", "g2"]);
      for (const hub of Object.values(t.hubs)) hub.observe(2);
      to.clear();
      t.clock.advance(2_000);
      expect([...to]).toEqual(["host"]);
    });

    it("다른 참가자에게 핑을 보내지 못해도 방장이 건너뛴 답을 센다", () => {
      const host = { noPong: false, g2Unreachable: true };
      const t = open(host);
      t.lose();
      t.back();
      t.clock.advance(1_000);
      host.noPong = true;
      t.clock.advance(1_000);
      host.noPong = false;
      t.clock.advance(1_000);
      for (const hub of Object.values(t.hubs)) hub.observe(2);
      expect(t.g1Said()).toEqual(["g1:반응 시간을 확인하지 못함"]);
    });
  });

  describe("한 판 더 뒤에 닿은 앞 게임의 외침", () => {
    /** `from`이 `to`에게 보내는 외침이 1초 걸린다. 보낸 차례대로 닿아, 그 뒤에 보낸 핑과 `claim-held`도 함께 밀린다 */
    const slowShout =
      (from: Id, to: Id): DelayFn =>
      (f, t, n, m) =>
        f === from && t === to && (m as { kind?: string }).kind === "claim"
          ? 1_000
          : BASE(f, t, n, m);

    it("방장은 새 게임의 외침으로 발표하지 않는다", async () => {
      const t = setup({ delay: slowShout("g1", "host") });
      warmUp(t.clock);
      t.hubs.g1.claim({}, { seen: 0, rtMs: 250 });
      t.nextGame("host", "g1", "g2");
      t.clock.advance(10_000);
      await t.hubs.host.settled();
      expect(t.resolved).toEqual([]);
      expect(t.objections).toEqual([]);
    });

    it("다른 참가자는 새 게임에서 발표를 기다리지 않는다", async () => {
      const t = setup({ delay: slowShout("g1", "g2") });
      warmUp(t.clock);
      race(t, [{ id: "g1", rt: 250 }]);
      t.clock.advance(900);
      await until(() => t.resolved.length === 1);
      // 발표가 모두에게 닿은 뒤에 넘어간다
      t.clock.advance(100);
      t.nextGame("host", "g1", "g2");
      t.clock.advance(20_000);
      expect(t.objections).toEqual([]);
    });

    it("동점을 가르는 사이 새 게임이 열리면 그 묶음은 발표하지 않는다", async () => {
      const t = setup();
      warmUp(t.clock);
      race(t, [
        { id: "host", rt: 125 },
        { id: "g1", rt: 120 },
      ]);
      t.clock.advance(125 + SEND + 2 * 60 + RACE_GATHER.marginMs);
      t.nextGame("host", "g1", "g2");
      await t.hubs.host.settled();
      expect(t.resolved).toEqual([]);
    });

    it("새 게임의 발표에 들어 있으면 낸 사람이 이의를 낸다", async () => {
      let old: ClaimsResolved["entries"] = [];
      const t = setup({
        tamper: (r) => {
          if (old.length > 0) return { ...r, entries: old };
          old = r.entries;
          return r;
        },
      });
      warmUp(t.clock);
      race(t, [{ id: "g1", rt: 250 }]);
      t.clock.advance(1_500);
      await until(() => t.resolved.length === 1);
      t.clock.advance(500);
      t.nextGame("host", "g1", "g2");
      t.showAt(1);
      t.pressAt("g2", 1, 250);
      t.clock.advance(1_500);
      await until(() => t.resolved.length === 2);
      t.clock.advance(500);
      expect(t.objections).toContain(
        "g1:0:방장 발표에 내가 보내지 않은 내 청구가 있어요.",
      );
    });

    it("게임 번호가 없는 외침도 새 게임에서 발표된다", async () => {
      const t = setup();
      const old = t.net.join("old");
      warmUp(t.clock);
      t.nextGame("host", "g1", "g2");
      t.clock.advance(250 + SEND);
      old.send({
        v: 1,
        kind: "claim",
        game: "race",
        claimId: "q7Zt0Vb3kLm9XcYd",
        seat: OLD,
        seen: 0,
        body: {},
        rtMs: 250,
      } satisfies ClaimMessage);
      t.clock.advance(1_500);
      await until(() => t.resolved.length === 1);
      t.clock.advance(6_000);
      expect(order(t.resolved[0])).toEqual([OLD]);
      expect(t.objections).toEqual([]);
    });

    it("새 게임의 외침은 앞 게임의 것과 섞이지 않고 발표된다", async () => {
      const t = setup();
      warmUp(t.clock);
      t.nextGame("host", "g1", "g2");
      warmUp(t.clock);
      race(t, [{ id: "g1", rt: 250 }]);
      t.clock.advance(1_500);
      await until(() => t.resolved.length === 1);
      t.clock.advance(6_000);
      expect(order(t.resolved[0])).toEqual([1]);
      expect(t.objections).toEqual([]);
    });
  });

  it("발표에 반응 시간이 없으면(1층 순서로 몰래 돌아가면) 이의", async () => {
    const t = setup({
      tamper: (r) => {
        const { race: _race, ...rest } = r;
        return rest;
      },
    });
    warmUp(t.clock);
    race(t, [{ id: "g1", rt: 250 }]);
    t.clock.advance(1500);
    await until(() => t.resolved.length === 1);
    // 발표는 시계를 감은 뒤(마이크로태스크)에 나가므로 손님에게 닿을 시간을 더 준다
    t.clock.advance(500);
    await until(() =>
      t.objections.includes("g2:0:방장 발표에 반응 시간이 없어요."),
    );
  });
});
