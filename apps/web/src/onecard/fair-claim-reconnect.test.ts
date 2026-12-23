// @vitest-environment node
import {
  type Action,
  type OnecardView,
  STANDARD_ONECARD_RULES,
} from "@game/onecard-engine";
import { describe, expect, it } from "vitest";

import { type AnyGuest, setupHwatu, until } from "@/hwatu/fair-room-fixture";
import type { ClaimsResolved } from "@/net/claim";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { MemoryNetwork, type Transport } from "@/net/transport";

import { onecardBotFor, toKitBot } from "./bots";
import { onecardFair } from "./fair";
import { onecardFairTableOf } from "./fair-table";
import { type OnecardKit, onecardKit } from "./kit";

/**
 * 원카드 암호화방: 내가 먹은 카드는 모두의 열쇠가 와야 열리고, 그때까지 화면을 붙잡아 둔다. 그래서 끊기기 전에 받은
 * 화면을 끊긴 뒤에야 보기도 한다. 방장과 손님 둘(철수 g0, 영희 g1)이 두고, 철수가 먹은 카드의 열쇠 하나가 늦게
 * 닿는다. 망은 지연이 없고 시간은 `ManualClock`이라, 벌어지는 시간은 모두 시험이 정한다.
 */

/** 특수 카드가 없어 누가 무엇을 내든 차례가 하나씩 넘어간다 */
const DECK = ["H", "D", "S"].flatMap((suit) =>
  ["3", "4", "5", "6", "8", "9", "10"].map((rank) => `${suit}${rank}`),
) as never;

const kit: OnecardKit = {
  ...onecardKit,
  fairTable: onecardFairTableOf({ ...onecardFair, deckCards: DECK }),
};

const INFLATED = "방장이 내 반응 시간을 늘려 발표했어요.";

/** 철수에게 가는 한 사람의 카드 열쇠를 붙잡아 둘 수 있는 망 */
class HoldingNetwork extends MemoryNetwork {
  private holding: string | null = null;
  private readonly held: (() => void)[] = [];

  /** 이제부터 `from`이 보낸 열쇠를 철수가 받지 못한다 */
  holdKeys(from: string): void {
    this.holding = from;
    this.passed = 0;
  }

  /** 붙잡기 시작한 뒤 막지 않은 사람의 열쇠가 철수에게 닿은 수 */
  passed = 0;

  count(): number {
    return this.held.length;
  }

  /** 붙잡아 둔 열쇠를 철수가 받는다 */
  release(): void {
    this.holding = null;
    for (const deliver of this.held.splice(0)) deliver();
  }

  /** 붙잡아 둔 열쇠가 끊긴 연결과 함께 사라진다 */
  lose(): void {
    this.holding = null;
    this.held.length = 0;
  }

  override join(id?: string): Transport {
    const wire = super.join(id);
    if (id !== "g0") return wire;
    return {
      ...wire,
      onMessage: (handler) =>
        wire.onMessage((message, from) => {
          const keys = (message as { k?: string }).k === "keys";
          if (keys && from === this.holding) {
            this.held.push(() => handler(message, from));
            return;
          }
          handler(message, from);
          if (keys) this.passed++;
        }),
    };
  }
}

/** 고친 방장: 발표하는 반응 시간을 모두 `ms`만큼 늘린다 */
function inflatedHost(net: MemoryNetwork, inflate: { ms: number }) {
  const join = net.join.bind(net);
  net.join = (id) => {
    const wire = join(id);
    if (id !== "host") return wire;
    return {
      ...wire,
      send: (message, to) => {
        const m = message as Partial<ClaimsResolved>;
        wire.send(
          m.kind === "claims-resolved" && m.race
            ? { ...m, race: { rt: m.race.rt.map((rt) => rt + inflate.ms) } }
            : message,
          to,
        );
      },
    };
  };
}

const PLAYERS = ["host", "g0", "g1"] as const;
type Player = (typeof PLAYERS)[number];

async function setup() {
  const net = new HoldingNetwork();
  const inflate = { ms: 0 };
  inflatedHost(net, inflate);
  const { host, guests, incidents, clock } = await setupHwatu({
    kit,
    rules: {
      ...STANDARD_ONECARD_RULES,
      players: 3,
      handSize: 5,
      endOnFirst: true,
    },
    guests: 2,
    bot: toKitBot(onecardBotFor(1)),
    botLevel: 1,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
    net,
  });
  await host.start();
  const match = host.match;
  if (!match) throw new Error("시작하지 않았다");
  const [chulsoo, younghee] = guests as [AnyGuest, AnyGuest];
  const viewOf = (who: Player) =>
    (who === "host"
      ? match.current()
      : (who === "g0" ? chulsoo : younghee).match?.current()) as
      | OnecardView
      | undefined;
  const hostTurn = () => (viewOf("host") as OnecardView).turnNo;
  /** 철수 말고 모두가 방장의 지금 판을 보았다 */
  const shown = (who: Player) => viewOf(who)?.turnNo === hostTurn();
  await until(() => PLAYERS.every((p) => viewOf(p) !== undefined), "첫 화면");

  const mover = () => PLAYERS.find((p) => viewOf(p)?.decision === "turn");
  /** 차례인 사람이 카드를 내고(못 내거나 `draw`면 먹고) 판이 하나 넘어간다 */
  const move = async (who: Player, draw = false) => {
    await until(() => viewOf(who)?.decision === "turn", `${who} 차례`);
    const before = hostTurn();
    const play = viewOf(who)?.moves.find((a) => a.type === "play");
    const action: Action = play && !draw ? play : { type: "draw" };
    const seat = who === "host" ? match : guests[who === "g0" ? 0 : 1]?.match;
    await until(() => seat?.submit(action).ok === true, `${who} 두기`);
    await until(() => hostTurn() > before, "다음 판");
  };
  // 철수 차례까지 둔다
  for (;;) {
    await until(() => PLAYERS.every(shown), "모두 같은 판");
    const who = mover() as Player;
    if (who === "g0") break;
    await move(who);
  }
  // 앱 핑이 몇 번 오가 왕복을 안다
  for (let i = 0; i < 3; i++) {
    clock.advance(2_000);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  const resolved: ClaimsResolved[] = [];
  chulsoo.claims?.onResolved((r) => resolved.push(r));
  return {
    net,
    clock,
    inflate,
    incidents,
    move,
    hostClaims: host.claims,
    finish: () => host.finish(),
    /** 방장의 지금 판 번호 */
    turn: hostTurn,
    /** 차례인 사람이 누구든 한 번 둔다 */
    moveNext: async () => {
      await until(() => PLAYERS.every(shown), "모두 같은 판");
      await until(() => mover() !== undefined, "차례인 사람");
      await move(mover() as Player);
    },
    /** 철수가 카드를 먹는데 그 카드를 열 `from`의 열쇠가 막혀, 철수는 화면을 받고도 보지 못한다 */
    drawHeldBy: async (from: Player) => {
      net.holdKeys(from);
      await move("g0", true);
      await until(() => net.count() > 0, "막힌 열쇠");
      await until(() => shown("g1"), "영희 화면");
      await until(
        () => (chulsoo.fair as { waiting?: boolean } | null)?.waiting === true,
        "철수에게 기다리는 화면",
      );
      // 막지 않은 사람의 열쇠까지 처리한 뒤라야, 그 뒤로 옮긴 시계가 막힌 열쇠만 기다린 시간이다
      await until(() => net.passed > 0, "나머지 열쇠");
      await chulsoo.fair?.device.settled();
    },
    chulsooSees: () => until(() => shown("g0"), "철수 화면"),
    /** 철수가 막혔던 화면만 보고 그 뒤 판은 아직 못 봤다 */
    chulsooSeesHeld: () =>
      until(
        () => (chulsoo.fair as { waiting?: boolean } | null)?.waiting === false,
        "막혔던 화면",
      ),
    /** 철수가 지금 판을 보고 `rt` 뒤에 외친다. 방장이 인정한 반응 시간을 돌려준다 */
    shout: async (rt: number) => {
      clock.advance(rt);
      chulsoo.claims?.claim({}, { rtMs: rt });
      await new Promise((resolve) => setTimeout(resolve, 0));
      clock.advance(600);
      await until(() => resolved.length > 0, "발표");
      await new Promise((resolve) => setTimeout(resolve, 0));
      return resolved[0]?.race?.rt[0];
    },
    reasons: () => incidents.map((n) => n.reason),
  };
}

describe("암호화방: 발표의 판 번호를 부풀리는 방장", () => {
  /** 이어져 있던 철수의 외침을, 지금 판을 세 판 뒤라고 속여 늦음으로 버렸다. 엔진에도 넣지 않아 기록과 어긋나지 않는다 */
  async function voidedShout() {
    const t = await setup();
    await t.moveNext();
    await t.chulsooSees();
    const from = t.turn();
    const hub = t.hostClaims as unknown as { latest: number };
    hub.latest = from + 3;
    expect(await t.shout(250)).toBeDefined();
    hub.latest = from;
    expect(t.reasons()).toEqual([]);
    return { ...t, from };
  }

  it("그 판에 닿기 전에 게임이 끝나도 판 끝에 짚는다", async () => {
    const t = await voidedShout();
    t.finish();
    const reason = `방장이 1번 자리의 청구(${t.from}번 판)를 늦게 발표해 늦음으로 버렸어요.`;
    await until(() => t.reasons().includes(reason), "이의");
  });

  it("그 판이 실제로 나올 때 짚는다", async () => {
    const t = await voidedShout();
    const { from } = t;

    t.clock.advance(2_000);
    while (t.turn() < from + 3) {
      await t.moveNext();
      await t.chulsooSees();
    }
    expect(t.reasons()).toContain(
      `방장이 1번 자리의 청구(${from}번 판)를 늦게 발표해 늦음으로 버렸어요.`,
    );
  });
});

describe("암호화방: 화면을 붙잡아 둔 채 끊겼다 돌아온 참가자의 외침", () => {
  it("끊기기 전 화면이 끊긴 동안 보여도, 돌아와 처음 본 판에서 정직한 방장을 짚지 않는다", async () => {
    const t = await setup();
    await t.drawHeldBy("g1");
    t.net.disconnect("g0");
    t.net.release();
    await t.chulsooSeesHeld();
    await t.move("g1");
    t.clock.advance(3_000);
    t.net.reconnect("g0");
    await t.chulsooSees();

    expect(await t.shout(250)).toBeGreaterThan(3_000);
    expect(t.reasons()).toEqual([]);
  });

  it("끊기기 전 화면과 놓친 판을 돌아와서 함께 봐도 정직한 방장을 짚지 않는다", async () => {
    const t = await setup();
    await t.drawHeldBy("g1");
    t.net.disconnect("g0");
    await t.move("g1");
    t.net.lose();
    t.clock.advance(3_000);
    t.net.reconnect("g0");
    await t.chulsooSees();

    expect(await t.shout(250)).toBeGreaterThan(3_000);
    expect(t.reasons()).toEqual([]);
  });

  it("방장의 열쇠가 끊기며 사라져 붙잡아 둔 화면을 돌아와서야 봐도 정직한 방장을 짚지 않는다", async () => {
    const t = await setup();
    await t.drawHeldBy("host");
    t.net.disconnect("g0");
    t.net.lose();
    t.clock.advance(3_000);
    t.net.reconnect("g0");
    await t.chulsooSees();

    expect(await t.shout(250)).toBeGreaterThan(3_000);
    expect(t.reasons()).toEqual([]);
  });

  it("끊기지 않아도, 다른 참가자의 열쇠가 늦어 판을 늦게 보면 정직한 방장을 짚지 않는다", async () => {
    const t = await setup();
    await t.drawHeldBy("g1");
    t.clock.advance(1_000);
    t.net.release();
    await t.chulsooSees();

    expect(await t.shout(250)).toBeGreaterThan(1_000);
    expect(t.reasons()).toEqual([]);
  });

  it("방장이 자기 열쇠를 붙잡아 판을 늦게 보이고 그만큼 늘리면 짚는다", async () => {
    const t = await setup();
    await t.drawHeldBy("host");
    t.clock.advance(1_000);
    t.net.release();
    await t.chulsooSees();

    await t.shout(250);
    expect(t.reasons()).toContain(INFLATED);
  });

  it("다른 참가자의 열쇠가 늦은 것보다 더 늘린 방장은 짚는다", async () => {
    const t = await setup();
    await t.drawHeldBy("g1");
    t.clock.advance(1_000);
    t.net.release();
    await t.chulsooSees();
    t.inflate.ms = 400;

    await t.shout(250);
    expect(t.reasons()).toContain(INFLATED);
  });
});
