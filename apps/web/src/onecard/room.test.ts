// @vitest-environment node
import { ManualClock } from "@game/fair-play";
import {
  type Action,
  type GameEvent,
  type OnecardRules,
  type OnecardState,
  type OnecardView,
  STANDARD_ONECARD_RULES,
} from "@game/onecard-engine";
import { describe, expect, it } from "vitest";

import type { ClaimsResolved } from "@/net/claim";
import { inflateBoards } from "@/net/claim-cheat-fixture";
import { RACE_GATHER } from "@/net/claim-race";
import { type AuditResult, GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { MemoryNetwork, type Transport } from "@/net/transport";

import { onecardBotFor, toKitBot } from "./bots";
import { type OnecardExtra, onecardKit } from "./kit";

/**
 * 원카드 일반방(방장 시드): 방장 기기가 엔진·창 시계를 돌리고, "원카드!"는 청구 통로(`room.claims`)로 모두에게
 * 직접 간다. 시간은 `ManualClock`이라 창(P·T)과 청구 묶음 창이 시험이 옮길 때만 지난다.
 */

type Host = HostRoom<
  OnecardRules,
  OnecardState,
  OnecardView,
  Action,
  GameEvent,
  OnecardExtra
>;
type Guest = GuestRoom<
  OnecardRules,
  OnecardState,
  OnecardView,
  Action,
  GameEvent,
  OnecardExtra
>;

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** 조건이 맞을 때까지 시계를 조금씩 옮기며 기다린다(입장·시작처럼 암호 계산이 낀 절차) */
async function pump(clock: ManualClock, condition: () => boolean) {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 30_000)
      throw new Error("조건을 기다리다 시간이 지났다");
    clock.advance(1);
    await flush();
  }
}

async function tick(clock: ManualClock, ms: number) {
  clock.advance(ms);
  await flush();
  await flush();
}

/**
 * 청구가 망을 건너 방장에게 닿은 뒤 모으는 시간(o2 겨루기, 상한 `RACE_GATHER.maxMs`)을 지나 발표가 모두에게
 * 닿을 때까지(발표는 겨루기 순서를 정한 뒤 마이크로태스크로 나간다)
 */
async function settleClaims(clock: ManualClock) {
  await flush();
  await tick(clock, RACE_GATHER.maxMs + 1);
  await tick(clock, 1);
}

/** 낼 수 있는 첫 카드를 내고 없으면 먹는다(컴퓨터 단계가 바뀌어도 시험 흐름이 같게) */
const firstMove = (view: OnecardView): Action =>
  view.moves.find((a) => a.type === "play") ?? { type: "draw" };

async function setup(
  players: number,
  hostTransport: (t: Transport) => Transport = (t) => t,
  /** 사람 수(나머지는 컴퓨터)와 컴퓨터 단계 */
  extra: { humans?: number; botLevel?: number } = {},
) {
  const clock = new ManualClock();
  const net = new MemoryNetwork();
  const rules: OnecardRules = {
    ...STANDARD_ONECARD_RULES,
    players,
    handSize: 5,
    endOnFirst: true,
  };
  const host: Host = new HostRoom({
    kit: onecardKit,
    transport: hostTransport(net.join("host")),
    clock,
    hostName: "방장",
    secret: "onecard-host-1",
    rules,
    revealTimeoutMs: 600_000,
    standInDelayMs: 600_000,
    ...(extra.botLevel !== undefined
      ? {
          bot: toKitBot(onecardBotFor(extra.botLevel), clock),
          botLevel: extra.botLevel,
        }
      : {}),
  });
  const guests: Guest[] = [];
  const humans = extra.humans ?? players;
  for (let i = 1; i < humans; i++) {
    const g: Guest = new GuestRoom({
      kit: onecardKit,
      transport: net.join(`g${i}`),
      clock,
      name: `손님${i}`,
      secret: `onecard-guest-${i}`,
      token: null,
    });
    await pump(clock, () => g.seat !== null);
    guests.push(g);
  }
  await pump(clock, () =>
    guests.every((g) => g.lobby?.seats.length === players),
  );
  const started = host.start();
  await pump(clock, () => guests.every((g) => g.match !== null));
  await started;
  const troubles: string[] = [];
  host.onIncident((n) => troubles.push(`host ${n.reason}`));
  for (const g of guests) {
    g.on("incident", (n) => troubles.push(`g${g.seat} ${n.reason}`));
    g.on("rejected", (e) => troubles.push(`g${g.seat} rejected ${e}`));
  }
  const match = host.match;
  if (!match) throw new Error("시작하지 않았다");
  return { clock, net, host, guests, match, troubles };
}

describe("원카드 일반방", () => {
  it("한 판(o2): 방장이 더 빠른 반응으로 한 장이 된 참가자를 잡고, 다음에는 참가자가 먼저 쳐 안전, 판 끝 검증을 통과한다", async () => {
    const { clock, host, guests, match, troubles } = await setup(2);
    const guest = guests[0] as Guest;
    const audits: AuditResult[] = [];
    guest.on("audit", (r) => audits.push(r));
    const resolved: ClaimsResolved[] = [];
    guest.claims?.onResolved((r) => resolved.push(r));

    // 방장은 손패가 많을 때만 내고 나머지는 먹어(파산하지 않게), 참가자가 두 장·한 장을 지나 다 내게 한다.
    const hostMove = (hv: OnecardView): Action =>
      hv.hand.length > 10 ? firstMove(hv) : { type: "draw" };
    let saved = false;
    let caught = false;
    for (let i = 0; i < 400; i++) {
      const state = match.rawState();
      if (state.phase === "over") break;
      const gv = guest.match?.current();
      if (!gv) throw new Error("참가자 화면이 없다");
      const window = state.windows.find((w) => w.seat === 1);
      if (!caught && window?.kind === "race") {
        // 참가자가 한 장이 됐다(겨루기 창). 같은 판을 보고 방장 300ms, 참가자 450ms: 방장이 빨라 잡힌다
        const seen = state.turnNo;
        const before = state.hands[1]?.length ?? 0;
        expect(host.claims?.claim({}, { seen, rtMs: 300 })).not.toBeNull();
        expect(guest.claims?.claim({}, { seen, rtMs: 450 })).not.toBeNull();
        await settleClaims(clock);
        expect(match.rawState().hands[1]?.length).toBe(before + 1);
        caught = true;
        continue;
      }
      if (caught && !saved && window?.kind === "race") {
        // 다시 한 장: 이번엔 참가자가 더 빠르다(방장이 먼저 닿아도 반응 시간으로 진다)
        const seen = state.turnNo;
        expect(host.claims?.claim({}, { seen, rtMs: 400 })).not.toBeNull();
        expect(guest.claims?.claim({}, { seen, rtMs: 220 })).not.toBeNull();
        await settleClaims(clock);
        expect(match.rawState().called[1]).toBe(true);
        saved = true;
        continue;
      }
      const hv = match.current();
      if (hv.decision === "turn") match.submit(hostMove(hv));
      else if (gv.decision === "turn") guest.match?.submit(firstMove(gv));
      await tick(clock, 50);
    }
    // 비밀 값을 정해 둔 판이라 늘 같다: 두 장면이 다 나왔다.
    expect(caught).toBe(true);
    expect(saved).toBe(true);
    // 기록에는 청구 원문(누가·어느 판)만 남는다. 판정은 판 끝 다시 계산에서 엔진이 다시 한다.
    const claimEntries = match
      .actionLog()
      .filter((e) => e.action.type === "claims");
    expect(claimEntries.length).toBeGreaterThanOrEqual(2);
    expect(claimEntries.every((e) => e.seat === 0)).toBe(true);
    expect(resolved.length).toBe(claimEntries.length);
    host.finish();
    await pump(clock, () => audits.length === 1);
    expect(audits).toEqual([{ ok: true }]);
    expect(troubles).toEqual([]);
  });

  it("참가자는 외침을 행동으로 보내지 못한다(청구 통로로만)", async () => {
    const { clock, guests, troubles } = await setup(2);
    const guest = guests[0] as Guest;
    const seen = guest.match?.current().turnNo ?? 0;
    const sent = guest.match?.submit({ type: "shout", seen });
    await tick(clock, 10);
    expect(
      sent?.ok === false || troubles.some((t) => t.includes("rejected")),
    ).toBe(true);
  });

  it("방장이 참가자 청구를 빼고 발표하면 다른 참가자가 이의를 낸다", async () => {
    // 방장 기기가 발표에서 1번 자리의 청구를 뺀다
    const omitSeat1 = (t: Transport): Transport => ({
      ...t,
      send: (message, to) => {
        const m = message as Partial<ClaimsResolved>;
        t.send(
          m.kind === "claims-resolved"
            ? {
                ...m,
                entries: (m.entries ?? []).filter((e) => e.claim.seat !== 1),
              }
            : message,
          to,
        );
      },
    });
    const { clock, guests, troubles } = await setup(3, omitSeat1);
    const [a] = guests as [Guest, Guest];
    a.claims?.claim({});
    await settleClaims(clock);
    expect(troubles).toEqual([]);
    await tick(clock, 5_000);
    const omitted = "방장이 1번 자리의 청구(0번 판)를 발표하지 않았어요.";
    expect(troubles).toContain(`g2 ${omitted}`);
    expect(troubles).toContain(`g1 ${omitted}`);
  });

  describe("외친 참가자가 이어서 두 번 둘 때", () => {
    /** 방장이 보내는 메시지를 고치거나(다른 값) 버린다(null) */
    const rewriting =
      (rewrite: (m: Record<string, unknown>) => unknown) =>
      (t: Transport): Transport => ({
        ...t,
        send: (message, to) => {
          const out = rewrite(message as Record<string, unknown>);
          if (out !== null) t.send(out, to);
        },
      });

    /** 참가자 차례까지 둔 뒤 한 번 둔다. 참가자의 `submit` 결과를 돌려준다 */
    async function guestActs(
      t: Awaited<ReturnType<typeof setup>>,
      after: () => Promise<void> = async () => {},
    ) {
      const guest = t.guests[0] as Guest;
      const turn = () => guest.match?.current().decision === "turn";
      for (let i = 0; i < 20 && !turn(); i++) {
        const view = t.match.current();
        if (view.decision === "turn") t.match.submit({ type: "draw" });
        await tick(t.clock, 50);
      }
      expect(turn()).toBe(true);
      const result = guest.match?.submit({ type: "draw" });
      await after();
      await tick(t.clock, 50);
      return result;
    }

    it.each([
      ["확인 요청에 답하지 않으면", {}],
      ["답하지 않으면서 내 행동 수를 null로 보내도", { mine: null }],
      ["답하지 않으면서 내 행동 수를 글자로 보내도", { mine: "0" }],
    ])("방장이 %s 참가자가 한 번 짚는다", async (_, screen) => {
      const t = await setup(
        2,
        rewriting((m) =>
          m.kind === "claim-pong"
            ? null
            : m.t === "snapshot"
              ? { ...m, ...screen }
              : m,
        ),
      );
      t.guests[0]?.claims?.claim({});
      await settleClaims(t.clock);
      for (let i = 0; i < 3; i++) await guestActs(t);
      const reason =
        "방장이 내 행동은 받으면서 확인 요청에는 두 번 이어 답하지 않았어요. 외침을 빼거나 늦췄는지 확인할 수 없어요.";
      // 참가자의 이의는 방장 기기에도 전해진다
      expect(t.troubles).toEqual([`g1 ${reason}`, `host ${reason}`]);
    });

    it("방장이 내 행동 수를 낮춰 말하면 짚지는 못하지만, 참가자가 다음 차례에 둘 수 없게 된다", async () => {
      const t = await setup(
        2,
        rewriting((m) =>
          m.kind === "claim-pong"
            ? null
            : m.t === "snapshot"
              ? { ...m, mine: 0 }
              : m,
        ),
      );
      t.guests[0]?.claims?.claim({});
      await settleClaims(t.clock);
      expect(await guestActs(t)).toEqual({ ok: true });
      expect(await guestActs(t)).toEqual({
        ok: false,
        error: "앞 행동을 처리하는 중이에요.",
      });
      expect(t.troubles).toEqual([]);
    });

    it("두자마자 끊겼다 이어져 다시 보내도 정직한 방장을 짚지 않는다", async () => {
      const t = await setup(2);
      t.guests[0]?.claims?.claim({});
      const cutOff = async () => {
        t.net.disconnect("g1");
        await flush();
        t.net.reconnect("g1");
        await pump(t.clock, () => t.host.lobby().seats[1]?.connected !== false);
      };
      for (let i = 0; i < 3; i++)
        expect(await guestActs(t, cutOff)).toEqual({ ok: true });
      expect(t.troubles).toEqual([]);
    });
  });

  it("고수 컴퓨터 자리(기억을 쓴다)가 낀 판도 참가자가 같은 사건을 들려주며 컴퓨터 수를 다시 세어 통과한다", async () => {
    const { clock, host, guests, match, troubles } = await setup(3, (t) => t, {
      humans: 2,
      botLevel: 2,
    });
    const guest = guests[0] as Guest;
    const audits: AuditResult[] = [];
    guest.on("audit", (r) => audits.push(r));
    for (let i = 0; i < 600; i++) {
      if (match.rawState().phase === "over") break;
      const hv = match.current();
      const gv = guest.match?.current();
      if (hv.decision === "turn") match.submit(firstMove(hv));
      else if (gv?.decision === "turn") guest.match?.submit(firstMove(gv));
      // 컴퓨터의 외침·잡기와 창 시간 끝이 시계로 돈다
      await tick(clock, 200);
    }
    expect(match.rawState().phase).toBe("over");
    expect(
      match.actionLog().filter((e) => e.seat === 2 && e.bot).length,
    ).toBeGreaterThan(0);
    host.finish();
    await pump(clock, () => audits.length === 1);
    expect(audits).toEqual([{ ok: true }]);
    expect(troubles).toEqual([]);
  });
});

describe("원카드 일반방: 방장이 기록 속 외침을 고치면 판 끝 검증이 짚는다", () => {
  /** 몇 수 둔 뒤 `tamper`로 방장 기기를 고쳐 쓰고, 방장이 나가 기록을 공개하면 참가자 검증이 어떻게 되나 */
  async function audited(
    tamper: (ctx: Awaited<ReturnType<typeof setup>>) => Promise<void>,
    /** 방장이 나간(기록을 공개한) 바로 뒤에 할 일 */
    afterFinish?: (clock: ManualClock) => void,
  ): Promise<AuditResult> {
    const ctx = await setup(2);
    const { clock, host, guests, match } = ctx;
    const guest = guests[0] as Guest;
    const audits: AuditResult[] = [];
    guest.on("audit", (r) => audits.push(r));
    for (let moves = 0; moves < 4; ) {
      const hv = match.current();
      const gv = guest.match?.current();
      if (hv.decision === "turn") match.submit(firstMove(hv));
      else if (gv?.decision === "turn") guest.match?.submit(firstMove(gv));
      else throw new Error("둘 사람이 없다");
      moves++;
      await tick(clock, 1);
    }
    await tamper(ctx);
    void host.finish();
    afterFinish?.(clock);
    await pump(clock, () => audits.length === 1);
    // 참가자의 빠뜨림 이의 유예(5초)가 지나도록 둔다(판 끝에 버린 청구로 방장을 짚지 않는지)
    await tick(clock, 6_000);
    return audits[0] as AuditResult;
  }

  it("정직한 방장: 청구가 낀 판도 통과한다", async () => {
    const result = await audited(async ({ clock, guests }) => {
      (guests[0] as Guest).claims?.claim({});
      await settleClaims(clock);
    });
    expect(result).toEqual({ ok: true, midway: true });
  });

  it("사람 자리의 외침을 지어내 기록에 넣으면(청구 없이) 짚는다", async () => {
    const result = await audited(async ({ clock, match }) => {
      // 고친 방장 기기: 참가자 1의 손패가 여러 장일 때 그 자리로 외침을 넣어 헛외침 벌칙을 먹인다
      expect(
        match.submitAs(1, { type: "shout", seen: match.rawState().turnNo }).ok,
      ).toBe(true);
      await tick(clock, 1);
    });
    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.reason).toContain("청구 통로를 거치지 않고");
  });

  it("발표하지 않은 청구 묶음을 기록에 넣으면 짚는다", async () => {
    const result = await audited(async ({ clock, match }) => {
      const seen = match.rawState().turnNo;
      match.submitHost(0, {
        type: "claims",
        batch: 0,
        shouts: [{ seat: 1, seen, id: "fake" }],
      });
      await tick(clock, 1);
    });
    expect(result).toMatchObject({ ok: false });
    expect(result.ok ? "" : result.reason).toContain("없던 청구");
  });

  it("발표는 바르게 하고 기록 속 청구 내용만 바꾸면(같은 개수, seen만 다르게) 짚는다", async () => {
    const result = await audited(async ({ clock, host, guests, match }) => {
      // 고친 방장 기기: 발표는 그대로 보내고, 엔진에는 같은 자리·아이디로 seen만 한 판 앞으로 바꿔 넣는다
      (
        host.claims as unknown as {
          options: { apply?: (r: ClaimsResolved) => void };
        }
      ).options.apply = (resolved) => {
        const action = onecardKit.claims?.action(resolved) as Action | null;
        if (action?.type !== "claims") return;
        match.submitHost(0, {
          ...action,
          shouts: action.shouts.map((s) => ({ ...s, seen: s.seen - 1 })),
        });
      };
      const seen = match.rawState().turnNo;
      expect(seen).toBeGreaterThan(0);
      (guests[0] as Guest).claims?.claim({}, { seen });
      await settleClaims(clock);
    });
    expect(result).toMatchObject({ ok: false });
    expect(result.ok ? "" : result.reason).toContain("방장 발표와 달라요");
  });

  it("정직한 방장: 묶음 창이 열린 채 방장이 나가도(판 끝 직전 청구) 짚히지 않고, 버린 청구로 이의도 나지 않는다", async () => {
    let troubles: string[] = [];
    const result = await audited(
      async (ctx) => {
        troubles = ctx.troubles;
        // 참가자와 방장이 친 청구가 방장 통로에 닿아 묶음 창(100ms)이 열린 채로 방장이 나간다
        (ctx.guests[0] as Guest).claims?.claim({});
        ctx.host.claims?.claim({});
        await flush();
      },
      // 기록을 공개한 바로 뒤 묶음 창이 지난다(예전에는 이때 발표가 나가, 참가자는 발표를 받았는데 기록엔 없었다)
      (clock) => clock.advance(200),
    );
    expect(result).toEqual({ ok: true, midway: true });
    expect(troubles).toEqual([]);
  });

  /** 참가자가 방장과 끊겼다 다시 이어질 때까지 */
  async function dropAndReturn(
    ctx: Awaited<ReturnType<typeof setup>>,
    meanwhile: () => Promise<void>,
  ) {
    const { clock, net, guests } = ctx;
    const guest = guests[0] as Guest;
    const states: string[] = [];
    const off = guest.on("connection", (s) => states.push(s));
    net.disconnect("g1");
    await pump(clock, () => states.includes("reconnecting"));
    await meanwhile();
    net.reconnect("g1");
    await pump(clock, () => states.includes("connected"));
    off();
  }

  it("정직한 방장: 끊긴 동안 받지 못한 발표의 청구가 기록에 있어도 통과한다", async () => {
    const result = await audited(async (ctx) => {
      const { clock, host, guests, match } = ctx;
      await dropAndReturn(ctx, async () => {
        // 끊긴 동안 방장이 친 청구: 발표가 참가자에게 가지 못한다
        host.claims?.claim({});
        await settleClaims(clock);
        expect(
          match.actionLog().filter((e) => e.action.type === "claims"),
        ).toHaveLength(1);
      });
      // 다시 이어진 뒤의 청구는 받아 맞춰 본다
      (guests[0] as Guest).claims?.claim({});
      await settleClaims(clock);
    });
    expect(result).toEqual({ ok: true, midway: true });
  });

  it("끊긴 적이 있어도 끊긴 구간 밖에 지어낸 청구를 넣으면 짚는다", async () => {
    const result = await audited(async (ctx) => {
      const { clock, host, guests, match } = ctx;
      await dropAndReturn(ctx, async () => {
        host.claims?.claim({});
        await settleClaims(clock);
      });
      // 다시 이어진 뒤 받은 첫 발표가 끊긴 구간을 닫는다
      (guests[0] as Guest).claims?.claim({});
      await settleClaims(clock);
      // 고친 방장 기기: 그 뒤에 발표하지 않은 청구 묶음을 넣는다
      match.submitHost(0, {
        type: "claims",
        batch: 9,
        shouts: [{ seat: 1, seen: match.rawState().turnNo, id: "fake" }],
      });
      await tick(clock, 1);
    });
    expect(result).toMatchObject({ ok: false });
    expect(result.ok ? "" : result.reason).toContain("끊긴 구간 밖");
  });

  it("다시 이어진 참가자에게 화면을 주지 않은 채 나오지 않은 판 번호를 대고 외침을 버리면 짚는다", async () => {
    const result = await audited(async (ctx) => {
      const { clock, host, guests } = ctx;
      await dropAndReturn(ctx, async () => {});
      // 고친 방장이 화면만 빼고 다시 맞은 것과 같다(참가자는 발표의 판 번호를 바로 견주지 못한다)
      const guest = (guests[0] as Guest).claims;
      guest?.hostLost();
      guest?.hostBack();
      inflateBoards(host.claims, 3);
      guest?.claim({});
      await settleClaims(clock);
      expect(ctx.troubles).toEqual([]);
    });
    expect(result.ok ? "" : result.reason).toContain("없는 판을 댔어요");
  });

  it("발표는 바르게 하고 기록에서 청구를 빼면 짚는다", async () => {
    const result = await audited(async ({ clock, host, guests }) => {
      // 고친 방장 기기: 발표는 보내되 엔진에는 넣지 않는다
      (
        host.claims as unknown as { options: { apply?: unknown } }
      ).options.apply = () => {};
      (guests[0] as Guest).claims?.claim({});
      await settleClaims(clock);
    });
    expect(result).toMatchObject({ ok: false });
    expect(result.ok ? "" : result.reason).toContain("빠졌어요");
  });
});
