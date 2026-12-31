import { ManualClock } from "@game/fair-play";
import { describe, expect, it } from "vitest";

import type { KitClaims } from "@/game/kit";
import type { ClaimMessage, ClaimsResolved } from "./claim";
import { ClaimHub, RACE_PING_MS } from "./claim-hub";
import {
  allowedRt,
  MAX_LATENCY_CREDIT_MS,
  RACE_GATHER,
  type RaceItem,
  raceArrange,
} from "./claim-race";
import { DelayedNetwork, type DelayFn } from "./delayed-network";
import type { Transport } from "./transport";

/**
 * 2층(반응 시간 겨루기) 청구 통로(docs/43 7-2). 화면은 판 번호 하나(number). 판마다 한 장인 사람(본인)은 늘 2번 자리.
 * 판을 받는 시각은 시험이 기기마다 정한다(`showAt`). 누름에서 청구를 보내기까지는 `SEND`ms(누르고 있기 확인)다.
 */

const SEND = 150;
const OWNER = 2;

const spec: KitClaims<
  number,
  null,
  Record<string, never>,
  { ones: number[] }
> = {
  stimulusOf: (view) => view,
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
  } = {},
) {
  const clock = new ManualClock();
  const net = new DelayedNetwork(clock, options.delay ?? BASE);
  const objections: string[] = [];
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
    let n = 0;
    return new ClaimHub<number>({
      transport,
      game: "race",
      spec,
      role: id === "host" ? "host" : "guest",
      clock,
      mySeat: () => seats[id] ?? null,
      seatOfPeer: (peer) => seats[peer] ?? null,
      gameNo: () => games[id],
      object: (seat, reason) => objections.push(`${id}:${seat}:${reason}`),
      newId: () => `${id}x${n++}`,
    });
  };
  const games: Record<Id, number> = { host: 1, g1: 1, g2: 1 };
  const hubs = { host: hub("host"), g1: hub("g1"), g2: hub("g2") };
  hubs.host.onResolved((r) => resolved.push(r));
  for (const h of Object.values(hubs)) h.observe(0);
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
    net,
    hubs,
    objections,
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

  it("방장이 자기 반응 시간을 줄여 발표하면 참가자가 이의를 낸다", async () => {
    const t = setup({
      tamper: (r) => ({
        ...r,
        ...(r.race
          ? {
              race: {
                rt: r.race.rt.map((rt, i) =>
                  r.entries[i]?.claim.seat === 0 ? 100 : rt,
                ),
              },
            }
          : {}),
      }),
    });
    warmUp(t.clock);
    race(t, [{ id: "host", rt: 600 }]);
    t.clock.advance(1500);
    await until(() => t.resolved.length === 1);
    // 발표는 시계를 감은 뒤(마이크로태스크)에 나가므로 손님에게 닿을 시간을 더 준다
    t.clock.advance(500);
    await until(() =>
      t.objections.includes("g1:0:방장이 자기 반응 시간을 줄여 발표했어요."),
    );
  });

  it("방장이 내 반응 시간을 부풀려 발표하면 내가 이의를 낸다", async () => {
    const t = setup({
      tamper: (r) => ({
        ...r,
        ...(r.race
          ? {
              race: {
                rt: r.race.rt.map((rt, i) =>
                  r.entries[i]?.claim.seat === 1 ? rt + 400 : rt,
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
    await until(() =>
      t.objections.includes("g1:0:방장이 내 반응 시간을 늘려 발표했어요."),
    );
    expect(t.objections.some((o) => o.startsWith("g2:"))).toBe(false);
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
    t.clock.advance(RACE_PING_MS * 2);
    g1.hostLost();
    t.clock.advance(1_000);
    g1.hostBack();
    g1.observe(1);

    expect(await g1Shouts(t, 1)).toBeGreaterThan(RACE_PING_MS * 2 + 1_000);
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
