import { ManualClock } from "@game/fair-play";
import { describe, expect, it } from "vitest";

import type { KitClaims } from "@/game/kit";
import type { ClaimsResolved } from "./claim";
import { targetOf } from "./claim-fixture";
import { ClaimHub } from "./claim-hub";
import { DelayedNetwork, type DelayFn } from "./delayed-network";
import type { Transport } from "./transport";

/**
 * 청구 통로 하나하나의 확인(방 없이). 화면은 판 번호 하나(number)이고, 시험이 `observe`로 판을 넘긴다.
 * 방장 기기의 속임은 방장 통로에서 나가는 발표를 고쳐 흉내 낸다.
 */

const spec: KitClaims<
  number,
  null,
  { button: number },
  { target: number },
  string
> = {
  stimulusOf: (view) => view,
  board: (view) => ({ target: targetOf(view) }),
  isBody: (b): b is { button: number } =>
    typeof b === "object" &&
    b !== null &&
    Number.isInteger((b as { button?: unknown }).button),
  judge: (board, claim) =>
    claim.body.button === board.target ? "hit" : "miss",
  action: () => null,
  recorded: () => false,
  rules: { windowMs: 50, staleBoards: 1, graceMs: 5_000 },
};

const seats: Record<string, number> = { host: 0, g1: 1, g2: 2 };

function setup(
  delay: DelayFn = () => 10,
  tamper: (r: ClaimsResolved) => ClaimsResolved = (r) => r,
  extra: {
    /** 방장 기기만 다른 규칙으로(예: 묶음을 늦게 닫는 방장) */
    hostRules?: typeof spec.rules;
    /** 새로고침 뒤 다시 들어온 참가자 */
    resumed?: string[];
    /** 암호화방처럼 발표의 판 번호가 내 화면보다 앞서도 된다(`strictAt`) */
    loose?: boolean;
    /** 방장이 핑 답에 싣는 판 번호를 고친다 */
    tamperPong?: (at: number) => number;
    /** 첫 화면을 아직 받지 못한 참가자 */
    unseen?: string[];
    /** 방장 탭이 첫 핑에 답한 뒤 이 시각까지 잠든다: 그사이 핑의 답은 깨어나는 때 나간다 */
    asleepUntil?: number;
    /** 방장이 보내지 않는 핑 답 */
    mutes?: (pong: { ordered?: boolean }) => boolean;
  } = {},
) {
  const clock = new ManualClock();
  const net = new DelayedNetwork(clock, delay);
  const objections: string[] = [];
  const raws: Record<string, Transport> = {};
  const hub = (id: string, wrap?: (t: Transport) => Transport) => {
    const raw = net.join(id);
    raws[id] = raw;
    const transport = wrap ? wrap(raw) : raw;
    let n = 0;
    return new ClaimHub<number>({
      transport,
      game: "buttons",
      spec:
        id === "host" && extra.hostRules
          ? { ...spec, rules: { ...spec.rules, ...extra.hostRules } }
          : spec,
      resumed: extra.resumed?.includes(id) ?? false,
      strictAt: () => !extra.loose,
      role: id === "host" ? "host" : "guest",
      clock,
      mySeat: () => seats[id] ?? null,
      seatOfPeer: (peer) => seats[peer] ?? null,
      gameNo: () => 1,
      object: (seat, reason) => objections.push(`${id}:${seat}:${reason}`),
      newId: () => `${id}x${n++}`,
    });
  };
  const host = hub("host", (t) => ({
    ...t,
    send: (m, to) => {
      const { kind, at } = m as { kind?: unknown; at?: number };
      const wakesIn = (extra.asleepUntil ?? 0) - clock.now();
      if (kind === "claim-pong" && extra.mutes?.(m as object)) return;
      if (kind === "claims-resolved") t.send(tamper(m as ClaimsResolved), to);
      else if (kind === "claim-pong" && clock.now() > 100 && wakesIn > 0)
        clock.after(wakesIn, () => t.send(m, to));
      else if (kind === "claim-pong" && extra.tamperPong && at !== undefined)
        t.send({ ...(m as object), at: extra.tamperPong(at) }, to);
      else t.send(m, to);
    },
  }));
  const g1 = hub("g1");
  const g2 = hub("g2");
  /** 판을 모두에게 보인다(화면 전달 대신) */
  const show = (board: number) => {
    for (const h of [host, g1, g2]) h.observe(board);
  };
  for (const [id, h] of Object.entries({ host, g1, g2 }))
    if (!extra.unseen?.includes(id)) h.observe(0);
  return { clock, host, g1, g2, show, objections, raws };
}

describe("ClaimHub", () => {
  it("발표가 직접 받은 청구보다 먼저 와도, 나중에 같으면 이의가 없다", () => {
    const { clock, g1, g2, objections } = setup((from, to) =>
      from === "g1" && to === "g2" ? 500 : 10,
    );
    const got: ClaimsResolved[] = [];
    g2.onResolved((r) => got.push(r));
    g1.claim({ button: targetOf(0) });
    clock.advance(100);
    expect(got).toHaveLength(1);
    clock.advance(6_000);
    expect(objections).toEqual([]);
  });

  it("방장이 판정을 바꾸면 이의", () => {
    const { clock, g1, objections } = setup(undefined, (r) => ({
      ...r,
      entries: r.entries.map((e) => ({
        ...e,
        outcome: { status: "judged", verdict: "miss" },
      })),
    }));
    g1.claim({ button: targetOf(0) });
    clock.advance(200);
    expect(objections).toEqual([
      "g1:0:방장이 1번 자리의 청구(0번 판)를 다르게 판정했어요.",
      "g2:0:방장이 1번 자리의 청구(0번 판)를 다르게 판정했어요.",
    ]);
  });

  it("방장이 내 자리로 가짜 청구를 넣으면 내가 이의를 낸다", () => {
    const { clock, host, objections } = setup(undefined, (r) => ({
      ...r,
      entries: [
        ...r.entries,
        {
          claim: {
            ...(r.entries[0]?.claim as ClaimsResolved["entries"][0]["claim"]),
            claimId: "zzfake",
            seat: 1,
          },
          // 판정은 맞게 적어 "가짜 청구"만 드러나는지 본다
          outcome: { status: "judged", verdict: "hit" },
        },
      ],
    }));
    host.claim({ button: targetOf(0) });
    clock.advance(200);
    expect(objections).toEqual([
      "g1:0:방장 발표에 내가 보내지 않은 내 청구가 있어요.",
    ]);
  });

  it("방장이 판 번호를 줄여 옛 판 청구를 받아 주면 이의", () => {
    const { clock, g1, show, objections } = setup(undefined, (r) => ({
      ...r,
      at: 0,
      entries: r.entries.map((e) => ({
        ...e,
        outcome: { status: "judged", verdict: "hit" },
      })),
    }));
    g1.claim({ button: targetOf(0) });
    show(1);
    show(2);
    clock.advance(200);
    expect(objections).toEqual([
      "g1:0:방장 발표의 판 번호(0)가 내가 받은 판(2)과 달라요.",
      "g2:0:방장 발표의 판 번호(0)가 내가 받은 판(2)과 달라요.",
    ]);
  });

  it("발표 속 내 청구의 판 번호가 내가 보낸 것과 다르면 나는 방장을 짚는다", () => {
    const { clock, g1, show, objections } = setup(undefined, (r) => ({
      ...r,
      entries: r.entries.map((e) => ({
        // 판정은 바꾼 판에 맞게 적어 내용이 다른 것만 드러나는지 본다
        claim: { ...e.claim, seen: 0 },
        outcome: { status: "judged", verdict: "hit" },
      })),
    }));
    show(1);
    g1.claim({ button: targetOf(0) });
    clock.advance(200);
    expect(objections).toEqual([
      "g1:0:방장 발표에 내가 보내지 않은 내 청구가 있어요.",
      "g2:null:방장 발표 속 1번 자리 청구가 내가 직접 받은 것과 달라요.",
    ]);
  });

  it("방장 발표 속 청구 내용이 직접 받은 것과 다르면 이의(누구 탓인지는 가리지 못함)", () => {
    const { clock, g1, objections } = setup(undefined, (r) => ({
      ...r,
      entries: r.entries.map((e) => ({
        ...e,
        claim: { ...e.claim, body: { button: targetOf(1) } },
        outcome: { status: "judged", verdict: "miss" },
      })),
    }));
    g1.claim({ button: targetOf(0) });
    clock.advance(200);
    expect(objections).toContain(
      "g2:null:방장 발표 속 1번 자리 청구가 내가 직접 받은 것과 달라요.",
    );
  });

  it("방장이 처리 순서를 바꿔 발표하면 이의", () => {
    const { clock, g1, g2, objections } = setup(undefined, (r) => ({
      ...r,
      entries: [...r.entries].reverse(),
    }));
    g1.claim({ button: targetOf(0) });
    g2.claim({ button: targetOf(0) });
    clock.advance(200);
    expect(objections).toEqual([
      "g1:0:방장 발표의 처리 순서가 정해진 순서와 달라요.",
      "g2:0:방장 발표의 처리 순서가 정해진 순서와 달라요.",
    ]);
  });

  it("방장이 유예 안에서 발표를 미뤄 판을 두 번 넘기면, 청구한 사람이 늦음으로 버렸다고 이의를 낸다", () => {
    // 이 방장은 묶음 창을 3초로 늘려(이의 유예 5초 안이라 "빠뜨림"으로는 안 잡힌다) 발표를 미룬다.
    const { clock, g1, show, objections } = setup(undefined, undefined, {
      hostRules: { windowMs: 3_000 },
    });
    const got: ClaimsResolved[] = [];
    g1.onResolved((r) => got.push(r));
    g1.claim({ button: targetOf(0) });
    clock.advance(2_000);
    show(1);
    clock.advance(500);
    show(2);
    clock.advance(2_000);
    expect(got[0]?.entries[0]?.outcome).toEqual({
      status: "ignored",
      reason: "stale",
    });
    // 지켜본 사람(g2)은 청구가 방장에게 언제 닿았는지 몰라 청구한 사람에게 맡긴다
    expect(objections).toEqual([
      "g1:0:방장이 1번 자리의 청구(0번 판)를 늦게 발표해 늦음으로 버렸어요.",
    ]);
  });

  describe("화면이 발표보다 늦을 수 있는 방(암호화방)에서 늦음으로 버린 청구", () => {
    const NO_BOARD = "0:방장이 나오지 않은 판 번호(2)를 말했어요.";
    /** 방장이 발표의 판 번호를 두 판 부풀리고, 판정도 그 번호로 맞춘다 */
    const inflated = (r: ClaimsResolved): ClaimsResolved => ({
      ...r,
      at: r.at + 2,
      entries: r.entries.map((e) => ({
        ...e,
        outcome: { status: "ignored", reason: "stale" },
      })),
    });
    /** g1만 아직 화면을 못 받은 채 방장 판이 2번까지 넘어간다 */
    const overtake = (t: ReturnType<typeof setup>) => {
      for (const h of [t.host, t.g2])
        for (const board of [1, 2]) h.observe(board);
    };

    it("판 번호를 부풀린 것이면 청구한 사람도, 지켜본 사람도 이의", () => {
      const t = setup(undefined, inflated, { loose: true });
      t.g1.claim({ button: targetOf(0) });
      t.clock.advance(3_000);
      expect(t.objections).toEqual([]);
      t.clock.advance(1_000);
      expect(t.objections).toEqual([`g1:${NO_BOARD}`, `g2:${NO_BOARD}`]);
    });

    it("핑 답의 판 번호까지 같이 부풀려도 이의", () => {
      const t = setup(undefined, inflated, {
        loose: true,
        tamperPong: (at) => at + 2,
      });
      t.g1.claim({ button: targetOf(0) });
      t.clock.advance(4_000);
      expect(t.objections).toEqual([`g1:${NO_BOARD}`, `g2:${NO_BOARD}`]);
    });

    it("다시 이어져 받은 첫 화면이 그 판보다 앞이면 그때부터 세어 이의", () => {
      const t = setup(undefined, inflated, { loose: true });
      t.g1.claim({ button: targetOf(0) });
      t.clock.advance(100);
      t.g1.hostLost();
      t.g1.hostBack();
      t.clock.advance(1_000);
      t.g1.observe(1);
      t.clock.advance(4_000);
      expect(t.objections).toContain(`g1:${NO_BOARD}`);
    });

    it("정직한 방장의 화면이 큰 메시지 뒤에서 2.5초 밀리고 발표만 먼저 왔으면 이의가 없다", () => {
      const t = setup(undefined, undefined, { loose: true });
      const got: ClaimsResolved[] = [];
      t.g1.onResolved((r) => got.push(r));
      t.g1.claim({ button: targetOf(0) });
      overtake(t);
      t.clock.advance(2_500);
      expect(got[0]?.entries[0]?.outcome).toEqual({
        status: "ignored",
        reason: "stale",
      });
      t.g1.observe(2);
      t.clock.advance(5_000);
      expect(t.objections).toEqual([]);
    });

    it("발표 뒤 연결이 끊김 알림 없이 10초 멈추거나 내 탭이 잠들었다 깨어나도 정직한 방장에게 이의가 없다", () => {
      // 타이머는 그대로 돌고 방장의 말만 멈춘다. 깨어난 탭에서 타이머가 밀린 메시지보다 먼저 도는 것과 같다
      let slow = 10;
      const t = setup((from) => (from === "host" ? slow : 10), undefined, {
        loose: true,
      });
      t.g1.claim({ button: targetOf(0) });
      overtake(t);
      t.clock.advance(100);
      slow = 10_000;
      t.clock.advance(10_000);
      t.clock.advance(1_000);
      expect(t.objections).toEqual([]);
      t.g1.observe(2);
      t.clock.advance(20_000);
      expect(t.objections).toEqual([]);
    });

    it("다시 이어진 뒤 화면이 놓친 메시지 묶음에 7초 밀리고 발표만 먼저 왔으면 이의가 없다", () => {
      // 175KB 묶음 뒤에 선 화면은 250kbps WebRTC에서 7~10초 늦었다. 발표는 줄을 서지 않아 먼저 온다
      const t = setup(undefined, undefined, { loose: true });
      t.g1.hostLost();
      t.clock.advance(1_000);
      t.g1.hostBack();
      t.g1.claim({ button: targetOf(0) });
      overtake(t);
      t.clock.advance(7_000);
      t.g1.observe(2);
      t.clock.advance(5_000);
      expect(t.objections).toEqual([]);
    });

    it("끊긴 사이 그 판을 건너뛰고 더 뒤 판을 먼저 받아도 이의가 없다", () => {
      const t = setup(undefined, undefined, { loose: true });
      t.g1.claim({ button: targetOf(0) });
      overtake(t);
      t.clock.advance(100);
      t.g1.hostLost();
      t.clock.advance(10_000);
      t.g1.hostBack();
      t.host.observe(3);
      t.g1.observe(3);
      t.clock.advance(5_000);
      expect(t.objections).toEqual([]);
    });

    it("화면은 바로 닿았지만 카드를 여느라 늦게 보였으면 이의가 없다", () => {
      const t = setup(undefined, undefined, { loose: true });
      t.g1.claim({ button: targetOf(0) });
      overtake(t);
      const arrivals = [1, 2].map((board) => t.g1.arrive(board));
      t.clock.advance(5_000);
      t.g1.observe(1, arrivals[0]);
      t.g1.observe(2, arrivals[1]);
      t.clock.advance(5_000);
      expect(t.objections).toEqual([]);
    });

    it("한 판 더를 시작하면 앞 게임에서 들은 판 번호는 기다리지 않는다", () => {
      const t = setup(undefined, inflated, { loose: true });
      t.show(5);
      t.g2.claim({ button: targetOf(5) });
      t.clock.advance(100);
      // 앞 게임의 판 번호가 실린 핑 답이 오는 중에 새 게임을 시작한다
      t.g1.claim({ button: targetOf(5) });
      t.clock.advance(15);
      for (const h of [t.host, t.g1, t.g2]) h.reopen();
      t.show(0);
      t.clock.advance(10_000);
      expect(t.objections).toEqual([]);
    });
  });

  describe("청구가 가는 길만 끊김 알림 없이 3초 막힌 정직한 방장", () => {
    /** g1 → 방장 길만 막힌다. 그사이 판이 2초·2.5초에 넘어가 정직하게 늦음이 된다 */
    function blocked(seen: number, boards: readonly number[]) {
      let toHost = 3_000;
      const t = setup((from, to) =>
        from === "g1" && to === "host" ? toHost : 10,
      );
      const got: ClaimsResolved[] = [];
      t.g1.onResolved((r) => got.push(r));
      t.show(seen);
      t.g1.claim({ button: targetOf(seen) }, { seen });
      toHost = 10;
      t.clock.advance(2_000);
      for (const board of boards) {
        t.show(board);
        t.clock.advance(500);
      }
      t.clock.advance(10_000);
      expect(got[0]?.entries[0]?.outcome).toEqual({
        status: "ignored",
        reason: "stale",
      });
      return t.objections;
    }

    it("청구한 사람도 지켜본 사람도 이의가 없다", () => {
      expect(blocked(0, [1, 2])).toEqual([]);
    });

    it("이미 한 판 지난 옛 판을 보고 외쳤어도 이의가 없다", () => {
      const t = setup();
      t.show(1);
      t.g1.claim({ button: targetOf(0) }, { seen: 0 });
      t.show(2);
      t.clock.advance(10_000);
      expect(t.objections).toEqual([]);
    });
  });

  describe("발표를 받기 전에 끊김 알림 없이 길이 막힌 정직한 방장", () => {
    /** 외치고 0.1초도 되기 전에 `blocked` 길이 12초 막혔다가, 밀린 것이 차례대로 닿는다 */
    function stalled(
      claimer: "g1" | "g2",
      blocked: (from: string, to: string) => boolean,
    ) {
      let slow = 10;
      const t = setup((from, to) => (blocked(from, to) ? slow : 10));
      const got: ClaimsResolved[] = [];
      t.g1.onResolved((r) => got.push(r));
      slow = 12_000;
      t[claimer].claim({ button: targetOf(0) });
      t.clock.advance(100);
      slow = 10;
      t.clock.advance(30_000);
      expect(got).toHaveLength(1);
      return t.objections;
    }

    // 잠들었다 깨어난 내 탭에서 타이머가 밀린 메시지보다 먼저 도는 것도 이와 같다
    it("방장에서 오는 길이 막히면 외친 사람이 이의하지 않는다", () => {
      expect(
        stalled("g1", (from, to) => from === "host" && to === "g1"),
      ).toEqual([]);
    });

    it("방장에서 오는 길이 막히면 남의 외침을 지켜본 사람도 이의하지 않는다", () => {
      expect(
        stalled("g2", (from, to) => from === "host" && to === "g1"),
      ).toEqual([]);
    });

    it("방장이 외친 뒤 발표가 오는 길이 막혀도 이의하지 않는다", () => {
      let slow = 10;
      const t = setup((from, to) =>
        from === "host" && to === "g1" ? slow : 10,
      );
      t.host.claim({ button: targetOf(0) });
      slow = 12_000;
      t.clock.advance(100);
      slow = 10;
      t.clock.advance(30_000);
      expect(t.objections).toEqual([]);
    });

    it("외침이 가는 길이 막히면 외친 사람도 지켜본 사람도 이의하지 않는다", () => {
      expect(
        stalled("g1", (from, to) => from === "g1" && to === "host"),
      ).toEqual([]);
    });
  });

  describe("외침을 받았는지 묻는 핑에 답하지 않는 방장", () => {
    const DEAF =
      "g1:0:방장이 내 행동은 받으면서 확인 요청에는 두 번 이어 답하지 않았어요. 외침을 빼거나 늦췄는지 확인할 수 없어요.";
    const omitted = (id: string) =>
      `${id}:0:방장이 1번 자리의 청구(0번 판)를 발표하지 않았어요.`;
    const isPing = (m: unknown) =>
      (m as { kind?: string }).kind === "claim-ping";

    /** 철수(g1)가 외친 뒤 `acts`번 둔다. 둘 때마다 0.1초 뒤 그 행동이 든 화면이 온다 */
    function shoutAndAct(t: ReturnType<typeof setup>, acts: number, from = 1) {
      t.g1.claim({ button: targetOf(0) });
      for (let nth = from; nth < from + acts; nth++) {
        t.g1.beforeAct("host", nth);
        t.clock.advance(100);
        t.g1.acted(nth);
      }
    }

    it("발표했더라도, 외친 뒤 둔 두 수가 반영됐는데 답이 없으면 한 게임에 한 번 이의", () => {
      const t = setup(undefined, undefined, { mutes: () => true });
      const got: ClaimsResolved[] = [];
      t.g1.onResolved((r) => got.push(r));
      shoutAndAct(t, 1);
      expect(got).toHaveLength(1);
      expect(t.objections).toEqual([]);
      shoutAndAct(t, 4, 2);
      expect(t.objections).toEqual([DEAF]);
    });

    it("화면에서 내 행동 수를 빼고 보내도 짚는다", () => {
      const t = setup(undefined, undefined, { mutes: () => true });
      t.g1.claim({ button: targetOf(0) });
      for (const nth of [1, 2]) {
        t.g1.beforeAct("host", nth);
        t.clock.advance(100);
        t.g1.acted(undefined);
      }
      expect(t.objections).toEqual([DEAF]);
    });

    it("외침은 숨기고 행동 앞의 핑에만 답하면, 외침을 받은 것이 드러나 빠뜨림으로 이의", () => {
      const t = setup(undefined, undefined, {
        hostRules: { windowMs: 60_000 },
        mutes: (pong) => !pong.ordered,
      });
      for (let nth = 1; nth <= 5; nth++) {
        if (nth === 1) t.g1.claim({ button: targetOf(0) });
        t.g1.beforeAct("host", nth);
        t.clock.advance(3_000);
        t.g1.acted(nth);
      }
      expect(t.objections).toEqual([omitted("g1")]);
    });

    it("외침을 받았다고 답한 뒤 입을 다물고 발표하지 않아도 이의", () => {
      let answers = 1;
      const t = setup(undefined, undefined, {
        hostRules: { windowMs: 60_000 },
        mutes: () => answers-- <= 0,
      });
      shoutAndAct(t, 0);
      t.clock.advance(3_000);
      for (const nth of [1, 2]) {
        t.g1.beforeAct("host", nth);
        t.clock.advance(100);
        t.g1.acted(nth);
      }
      expect(t.objections).toEqual([DEAF]);
    });

    it("내 행동이 아직 반영되지 않았으면(대신 둔 수는 세지 않는다) 이의가 없다", () => {
      const t = setup(undefined, undefined, { mutes: () => true });
      t.g1.claim({ button: targetOf(0) });
      for (let i = 0; i < 4; i++) {
        t.g1.beforeAct("host", 1);
        t.clock.advance(100);
        t.g1.acted(0);
      }
      expect(t.objections).toEqual([]);
    });

    it("답 하나가 화면보다 늦게 닿는 옛 방장에게는 이의가 없다", () => {
      const t = setup();
      t.g1.claim({ button: targetOf(0) });
      for (const nth of [1, 2, 3]) {
        t.g1.beforeAct("host", nth);
        // 답(왕복 20ms)보다 화면이 먼저
        t.g1.acted(nth);
        t.clock.advance(30);
      }
      expect(t.objections).toEqual([]);
    });

    it.each([
      [
        "끊겼다 이어지면",
        (g1: ClaimHub<number>) => {
          g1.hostLost();
          g1.hostBack();
        },
      ],
      ["한 판 더를 시작하면", (g1: ClaimHub<number>) => g1.reopen()],
    ])("%s 그 전에 물은 것은 세지 않는다", (_, again) => {
      const t = setup(undefined, undefined, { mutes: () => true });
      shoutAndAct(t, 1);
      t.g1.beforeAct("host", 2);
      again(t.g1);
      t.g1.acted(2);
      t.g1.beforeAct("host", 3);
      t.clock.advance(100);
      t.g1.acted(3);
      expect(t.objections).toEqual([]);
    });

    it("행동 앞의 핑은 외침의 확인이 끝나기 전까지만 보낸다", () => {
      const pings: unknown[] = [];
      const t = setup((from, _to, _n, m) => {
        if (from === "g1" && (m as { ordered?: true }).ordered && isPing(m))
          pings.push(m);
        return 10;
      });
      t.g1.beforeAct("host", 1);
      expect(pings).toHaveLength(0);
      t.g1.claim({ button: targetOf(0) });
      t.g1.beforeAct("host", 2);
      expect(pings).toHaveLength(1);
      t.clock.advance(200);
      t.g1.beforeAct("host", 3);
      expect(pings).toHaveLength(1);
    });

    /** 철수의 첫 외침이 방장에게만 가지 않는다 */
    const lost = () => {
      const t = setup();
      const wire = t.raws.g1 as Transport;
      const send = wire.send.bind(wire);
      let first = true;
      wire.send = (m, to) => {
        const missed = first && (m as { kind?: string }).kind === "claim";
        if (missed) first = false;
        send(m, missed ? "g2" : to);
      };
      return { ...t, send };
    };
    const held = (claimId: string) => ({
      v: 1,
      kind: "claim-held",
      game: "buttons",
      claimId,
    });

    it("방장에게 가지 못한 외침은, 다시 이어진 뒤 핑의 답이 와도 받은 것으로 알리지 않는다", () => {
      const t = lost();
      t.g1.claim({ button: targetOf(0) });
      t.g1.hostLost();
      t.g1.hostBack();
      // 다시 이어진 뒤 다른 외침을 내며 보낸 핑에 방장이 답한다
      t.g1.observe(0);
      t.g1.claim({ button: targetOf(0) });
      t.clock.advance(20_000);
      expect(t.objections).toEqual([]);
    });

    it("외친 사람이 방장이 받았다고 하면 지켜본 사람은 그 말을 믿는다", () => {
      const t = lost();
      // 외친 기기는 닫아, 거짓말하는 메시지만 나가게 한다
      const claim = t.g1.claim({ button: targetOf(0) });
      t.g1.close();
      t.send(held(claim?.claimId ?? ""));
      t.clock.advance(20_000);
      expect(t.objections).toEqual([omitted("g2")]);
    });

    it("외친 사람의 말이 유예 5초보다 늦게 와도, 그때부터 발표를 기다려 보고 짚는다", () => {
      const t = lost();
      const claim = t.g1.claim({ button: targetOf(0) });
      t.g1.close();
      t.clock.advance(7_000);
      t.send(held(claim?.claimId ?? ""));
      // 이 규칙에서 방장은 받은 뒤 1.55초 안에 발표한다
      t.clock.advance(1_500);
      expect(t.objections).toEqual([]);
      t.clock.advance(500);
      expect(t.objections).toEqual([omitted("g2")]);
    });

    it("외친 사람이 같은 말을 되풀이해도 처음 들은 때부터 센다", () => {
      const t = lost();
      const claim = t.g1.claim({ button: targetOf(0) });
      t.g1.close();
      t.send(held(claim?.claimId ?? ""));
      t.clock.advance(4_000);
      t.send(held(claim?.claimId ?? ""));
      t.clock.advance(1_100);
      expect(t.objections).toEqual([omitted("g2")]);
    });

    it("외침을 방장에게 보내지 못했으면, 뒤에 보낸 핑의 답이 와도 이의가 없다", () => {
      const t = setup();
      const wire = t.raws.g1 as Transport;
      const send = wire.send.bind(wire);
      // 보내기 버퍼가 10초 막혀 그사이 방장에게 보낸 것이 모두 실패한다
      wire.send = (m, to, onLost) => {
        if (t.clock.now() >= 10_000) return send(m, to);
        send(m, "g2");
        t.clock.after(10_000 - t.clock.now(), () => onLost?.("host"));
      };
      t.g1.claim({ button: targetOf(0) });
      t.clock.advance(10_500);
      t.g1.claim({ button: targetOf(0) });
      t.clock.advance(20_000);
      expect(t.objections).toEqual([]);
    });

    it("다른 참가자에게만 보내지 못한 외침을 방장이 빼면 외친 사람이 이의", () => {
      const t = setup(undefined, undefined, {
        hostRules: { windowMs: 60_000 },
      });
      const wire = t.raws.g1 as Transport;
      const send = wire.send.bind(wire);
      wire.send = (m, to, onLost) => {
        if ((m as { kind?: string }).kind !== "claim") return send(m, to);
        send(m, "host");
        t.clock.after(1, () => onLost?.("g2"));
      };
      t.g1.claim({ button: targetOf(0) });
      t.clock.advance(20_000);
      expect(t.objections).toEqual([omitted("g1")]);
    });

    it("외친 사람이 아닌 사람이 받았다고 하면 믿지 않는다", () => {
      const t = lost();
      const claim = t.g1.claim({ button: targetOf(0) });
      t.g1.close();
      t.raws.host?.send(held(claim?.claimId ?? ""));
      t.clock.advance(20_000);
      expect(t.objections).toEqual([]);
    });
  });

  describe("방장이 낸 외침", () => {
    it("방장이 자기 외침을 빼고 발표하면 참가자마다 한 번씩 이의", () => {
      const t = setup(undefined, undefined, {
        hostRules: { windowMs: 60_000 },
      });
      t.host.claim({ button: targetOf(1) });
      t.clock.advance(20_000);
      const omitted = "0:방장이 0번 자리의 청구(0번 판)를 발표하지 않았어요.";
      expect(t.objections).toEqual([`g1:${omitted}`, `g2:${omitted}`]);
    });

    it("외침만 받고 끊겨 발표를 놓친 참가자는 이의하지 않는다", () => {
      const t = setup();
      const wire = t.raws.host as Transport;
      const send = wire.send.bind(wire);
      wire.send = (m, to) =>
        send(
          m,
          (m as { kind?: string }).kind === "claims-resolved" ? "g2" : to,
        );
      t.host.claim({ button: targetOf(1) });
      t.clock.advance(20);
      t.g1.hostLost();
      t.g1.hostBack();
      t.g1.observe(0);
      t.clock.advance(20_000);
      expect(t.objections).toEqual([]);
    });
  });

  describe("행동 앞에 줄을 세운 핑", () => {
    /** 방장이 줄을 세운 답을 `ms` 늦게 보낸다(앞에 큰 메시지가 있다) */
    function queuedBehind(t: ReturnType<typeof setup>, ms: number) {
      const wire = t.raws.host as Transport;
      const send = wire.send.bind(wire);
      wire.send = (m, to) => {
        if ((m as { ordered?: true }).ordered)
          t.clock.after(ms, () => send(m, to));
        else send(m, to);
      };
    }

    it("줄에서 기다린 시간은 왕복으로 재지 않는다", () => {
      const t = setup();
      queuedBehind(t, 3_000);
      t.g1.claim({ button: targetOf(0) });
      t.g1.beforeAct("host", 1);
      t.clock.advance(5_000);
      expect(t.g1.rttOf("host")).toEqual({ min: 20, recentMax: 20 });
    });

    it("이 핑에만 답하며 판 번호를 부풀리면, 그 판이 나오지 않아 이의", () => {
      const t = setup(undefined, undefined, {
        loose: true,
        tamperPong: (at) => at + 2,
        mutes: (pong) => !pong.ordered,
      });
      t.g1.claim({ button: targetOf(0) });
      for (let nth = 1; nth <= 4; nth++) {
        t.g1.beforeAct("host", nth);
        t.clock.advance(1_100);
        t.g1.acted(nth);
      }
      expect(t.objections).toEqual([
        "g1:0:방장이 나오지 않은 판 번호(2)를 말했어요.",
      ]);
    });

    it("판 번호를 듣기 전에 보낸 것의 답은, 화면이 아직 오는 중일 수 있어 세지 않는다", () => {
      const t = setup(undefined, undefined, { loose: true });
      queuedBehind(t, 3_055);
      t.g1.claim({ button: targetOf(0) });
      t.g1.beforeAct("host", 1);
      for (const h of [t.host, t.g2])
        for (const board of [1, 2]) h.observe(board);
      // 보통 핑의 답이 두 번 센 뒤(2.06초) 줄을 선 답이 3.075초에 닿고, 보통 핑의 셋째 답은 3.08초에 온다
      t.clock.advance(3_078);
      t.g1.observe(2);
      t.clock.advance(5_000);
      expect(t.objections).toEqual([]);
    });
  });

  it("외침을 받고 잠든 방장이 깨어나 핑에 먼저 답하고 발표해도 이의가 없다", () => {
    const { clock, g1, objections } = setup(undefined, undefined, {
      // 묶음을 닫는 타이머가 밀린 핑의 답보다 5ms 늦게 돈다
      hostRules: { windowMs: 9_995 },
      asleepUntil: 10_000,
    });
    const got: ClaimsResolved[] = [];
    g1.onResolved((r) => got.push(r));
    g1.claim({ button: targetOf(0) });
    clock.advance(20_000);
    expect(got).toHaveLength(1);
    expect(objections).toEqual([]);
  });

  it("외침을 발표하지 않은 방장이 핑에 답하면, 외친 사람과 지켜본 사람이 한 번씩 이의", () => {
    const omit = (id: string) =>
      `${id}:0:방장이 1번 자리의 청구(0번 판)를 발표하지 않았어요.`;
    const { clock, g1, objections } = setup(undefined, undefined, {
      hostRules: { windowMs: 60_000 },
    });
    g1.claim({ button: targetOf(0) });
    clock.advance(20_000);
    expect(objections).toEqual([omit("g1"), omit("g2")]);
  });

  it("판 번호를 판마다 부풀려도 이의는 한 게임에 한 번만 낸다", () => {
    const t = setup(undefined, undefined, {
      loose: true,
      tamperPong: (at) => at + 100,
    });
    for (let board = 1; board <= 4; board++) {
      t.g1.claim({ button: targetOf(board - 1) });
      t.clock.advance(6_000);
      t.show(board);
    }
    expect(t.objections).toEqual([
      "g1:0:방장이 나오지 않은 판 번호(100)를 말했어요.",
    ]);
  });

  it("처음 들어와 화면을 기다리는 동안 핑 답이 여러 번 닿아도 정직한 방장에게 이의가 없다", () => {
    const t = setup(undefined, undefined, { loose: true, unseen: ["g1"] });
    t.g2.claim({ button: targetOf(0) });
    t.clock.advance(100);
    // 첫 화면이 큰 묶음 뒤에 서 있고, 그사이 말은 계속 닿는다
    for (let i = 0; i < 6; i++) {
      t.g2.claim({ button: targetOf(0) });
      t.clock.advance(1_500);
    }
    t.g1.observe(0);
    t.clock.advance(5_000);
    expect(t.objections).toEqual([]);
  });

  it("끊기기 전에 센 말은 다시 이어진 뒤 첫 화면부터 새로 센다", () => {
    const t = setup(undefined, undefined, { loose: true });
    t.g1.claim({ button: targetOf(0) });
    for (const h of [t.host, t.g2])
      for (const board of [1, 2]) h.observe(board);
    // 핑 답이 두 번 닿은 뒤 끊긴다
    t.clock.advance(2_500);
    t.g1.hostLost();
    t.g1.hostBack();
    t.clock.advance(1_000);
    // 놓친 묶음에 든 앞 화면이 먼저, 지금 화면은 1.5초 뒤에 닿는다
    t.g1.observe(1);
    t.clock.advance(1_500);
    t.g1.observe(2);
    t.clock.advance(5_000);
    expect(t.objections).toEqual([]);
  });

  it("발표를 미루면서 늦지 않은 것처럼 핑 답의 판 번호를 앞당기면, 그 판이 나오지 않아 이의", () => {
    const t = setup(undefined, undefined, {
      hostRules: { windowMs: 4_500 },
      tamperPong: (at) => at + 2,
    });
    t.g1.claim({ button: targetOf(0) });
    t.clock.advance(4_000);
    expect(t.objections).toEqual([
      "g1:0:방장이 나오지 않은 판 번호(2)를 말했어요.",
    ]);
  });

  it("청구가 방장에게 늦게 닿아 정직하게 늦음이 된 것은 이의가 없다", () => {
    const { clock, g1, show, objections } = setup((from, to) =>
      from === "g1" && to === "host" ? 300 : 10,
    );
    const got: ClaimsResolved[] = [];
    g1.onResolved((r) => got.push(r));
    g1.claim({ button: targetOf(0) });
    clock.advance(100);
    show(1);
    clock.advance(100);
    show(2);
    clock.advance(3_000);
    expect(got[0]?.entries[0]?.outcome).toEqual({
      status: "ignored",
      reason: "stale",
    });
    expect(objections).toEqual([]);
  });

  it("새로고침 뒤 다시 들어온 기기는 그 전 판의 내 청구를 모름으로 보고, 그 뒤 판의 가짜 청구만 이의한다", () => {
    const fake =
      (seen: number) =>
      (r: ClaimsResolved): ClaimsResolved => ({
        ...r,
        entries: [
          ...r.entries,
          {
            claim: {
              ...(r.entries[0]?.claim as ClaimsResolved["entries"][0]["claim"]),
              claimId: `zzold${seen}`,
              seat: 1,
              seen,
            },
            outcome: r.entries[0]
              ?.outcome as ClaimsResolved["entries"][0]["outcome"],
          },
        ],
      });
    // 0번 판: 새로고침 전에 g1이 냈을 수 있는 청구(아이디를 모른다)
    const before = setup(undefined, fake(0), { resumed: ["g1"] });
    before.host.claim({ button: targetOf(0) });
    before.clock.advance(200);
    expect(before.objections).toEqual([]);
    // 1번 판: 새로고침 뒤에 처음 본 판(0)보다 뒤라 이 통로가 낸 것만 있을 수 있다
    const after = setup(undefined, fake(1), { resumed: ["g1"] });
    after.show(1);
    after.host.claim({ button: targetOf(1) });
    after.clock.advance(200);
    expect(after.objections).toEqual([
      "g1:0:방장 발표에 내가 보내지 않은 내 청구가 있어요.",
    ]);
  });

  it("방장과만 끊긴 사이 남의 청구를 받고 발표를 놓쳐도 이의가 없고, 화면을 다시 받은 뒤 빠뜨린 것은 이의한다", () => {
    // 고친 방장이 1번 판부터 2번 자리 청구를 뺀다. 0번 판의 발표는 끊긴 g1에게 가지 않는다
    let linked = false;
    const { clock, g1, g2, show, objections, raws } = setup(undefined, (r) => ({
      ...r,
      entries: r.entries.filter((e) => e.claim.seen === 0),
    }));
    const wire = raws.host as Transport;
    const send = wire.send.bind(wire);
    wire.send = (m, to) =>
      send(
        m,
        !linked && (m as { kind?: unknown }).kind === "claims-resolved"
          ? "g2"
          : to,
      );
    g2.claim({ button: targetOf(0) });
    clock.advance(20);
    g1.hostLost();
    clock.advance(6_000);
    expect(objections).toEqual([]);

    linked = true;
    g1.hostBack();
    show(1);
    // 사람이 새 판을 보고 누르는 데 걸리는 시간
    clock.advance(200);
    g2.claim({ button: targetOf(1) });
    clock.advance(6_000);
    expect(objections.filter((o) => o.startsWith("g1:"))).toEqual([
      "g1:0:방장이 2번 자리의 청구(1번 판)를 발표하지 않았어요.",
    ]);
  });

  it("다시 이어진 뒤 발표가 화면보다 먼저 와도 판 번호가 다르다고 이의하지 않는다", () => {
    const { clock, host, g1, g2, objections } = setup();
    g1.hostLost();
    host.observe(1);
    g2.observe(1);
    g1.hostBack();
    g2.claim({ button: targetOf(1) });
    clock.advance(200);
    g1.observe(1);
    expect(objections).toEqual([]);
  });

  it("끊겨서 늦음이 되는 판을 늦게 받았으면 방장이 발표를 미뤘다고 이의하지 않는다", () => {
    // 청구가 방장에게 늦게 닿아 정직하게 늦음이 됐고, 발표는 g1이 화면을 다시 받은 뒤에 닿는다
    const { clock, host, g1, g2, objections } = setup((from, to) =>
      from === "g2" && to === "host" ? 300 : from === "host" ? 400 : 10,
    );
    const got: ClaimsResolved[] = [];
    g1.onResolved((r) => got.push(r));
    g2.claim({ button: targetOf(0) });
    clock.advance(20);
    g1.hostLost();
    for (const board of [1, 2]) {
      clock.advance(50);
      host.observe(board);
      g2.observe(board);
    }
    clock.advance(400);
    g1.hostBack();
    g1.observe(2);
    clock.advance(6_000);
    expect(got[0]?.entries[0]?.outcome).toEqual({
      status: "ignored",
      reason: "stale",
    });
    expect(objections).toEqual([]);
  });

  it("받은 청구 기억은 발표로 정리되고 옛 판이면 지워져 쌓이지 않는다", () => {
    const { clock, host, g1, g2, show, objections } = setup();
    for (let board = 1; board <= 40; board++) {
      show(board);
      g1.claim({ button: targetOf(board) });
      g2.claim({ button: 0 });
      clock.advance(200);
    }
    // 발표로 정리된 청구는 받은 목록·발표 사본에서 빠지고, 아이디는 판정에 쓸 판 근처 것만 남는다
    for (const h of [g1, g2]) expect(h.memorySize()).toBeLessThanOrEqual(40);
    expect(host.memorySize()).toBeLessThanOrEqual(20);
    // 지운 옛 판의 청구가 늦게 다시 와도 이의(빠뜨림)를 내지 않는다
    g1.claim({ button: 0 }, { seen: 2 });
    clock.advance(6_000);
    expect(objections).toEqual([]);
  });

  it("남의 자리를 사칭한 청구는 모두가 버린다(발표에도 없고 이의도 없다)", () => {
    const { clock, host, raws, objections } = setup();
    const got: ClaimsResolved[] = [];
    host.onResolved((r) => got.push(r));
    // 1번 자리 기기가 2번 자리 청구라고 보낸다
    raws.g1?.send({
      v: 1,
      kind: "claim",
      game: "buttons",
      claimId: "spoof1",
      seat: 2,
      seen: 0,
      body: { button: targetOf(0) },
    });
    clock.advance(6_000);
    expect(got).toEqual([]);
    expect(objections).toEqual([]);
  });
});
