import { ManualClock } from "@game/fair-play";
import { describe, expect, it } from "vitest";

import { CLAIM_RULES, type ClaimsResolved, SHOUT_TIME_UNSURE } from "./claim";
import { buttonClaims, buttonKit, targetOf } from "./claim-fixture";
import { ANNOUNCE_DUE_MS } from "./claim-hub";
import { GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { roomRandom } from "./room-random-fixture";
import { MemoryNetwork, type Transport } from "./transport";

/**
 * 방장과 끊겼다 돌아온 참가자는 놓친 판을 돌아온 뒤에야 본다. 방장은 판을 낸 때부터, 참가자는 본 때부터 반응 시간을
 * 재므로 둘이 끊긴 만큼 벌어진다. 정직한 방장을 짚지 않고, 끊김보다 더 늘린 방장은 짚는지 방 전체로 본다.
 * 망은 지연이 없고 시간은 `ManualClock`이라, 벌어지는 시간은 모두 시험이 정한 끊김에서 나온다. 철수(a)는 1번 자리.
 */

const FLOOR = 100;
const raceKit: typeof buttonKit = {
  ...buttonKit,
  claims: {
    ...buttonClaims,
    rules: { ...buttonClaims.rules, graceMs: CLAIM_RULES.graceMs },
    race: { isOwner: () => false, floorMs: FLOOR, tieMs: 10, sendDelayMs: 0 },
  },
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** 시계는 그대로 두고, 암호 계산이 낀 절차가 끝나기를 기다린다 */
async function until(condition: () => boolean, what: string) {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 10_000) throw new Error(`${what} 기다리다 멈춤`);
    await flush();
  }
}

/** 고친 방장이 하는 일. 시험 도중에 바꿀 수 있다 */
interface Cheat {
  /** 발표하는 철수의 반응 시간을 이만큼 늘린다 */
  ms: number;
  /** 청구를 발표하지 않는다 */
  mute?: boolean;
  /** 이 종류의 방 메시지를 철수에게 보내지 않는다 */
  drop?: "snapshot" | "welcome";
  /** 방장은 끊긴 것을 모른다(정직한 방장도 이럴 수 있다). 그러면 환영만 하고 지금 화면은 보내지 않는다 */
  unaware?: boolean;
  /** 핑 답에 한 판 앞의 번호를 싣는다 */
  oldPong?: boolean;
}

async function setup(inflate: Cheat = { ms: 0 }) {
  const clock = new ManualClock();
  const net = new MemoryNetwork();
  const wire = net.join("host");
  const hostTransport: Transport = {
    ...wire,
    onPeerLeave: (handler) =>
      wire.onPeerLeave((id) => {
        if (!inflate.unaware) handler(id);
      }),
    send: (message, to) => {
      const m = message as Partial<ClaimsResolved>;
      if (inflate.mute && m.kind === "claims-resolved") return;
      if (inflate.drop && (message as { t?: string }).t === inflate.drop)
        return;
      const pong = message as { kind?: string; at?: number };
      if (
        inflate.oldPong &&
        pong.kind === "claim-pong" &&
        pong.at !== undefined
      ) {
        wire.send({ ...pong, at: pong.at - 1 }, to);
        return;
      }
      wire.send(
        m.kind === "claims-resolved" && m.race
          ? { ...m, race: { rt: m.race.rt.map((rt) => rt + inflate.ms) } }
          : message,
        to,
      );
    },
  };
  const random = roomRandom("claim-reconnect");
  const host = new HostRoom({
    kit: raceKit,
    transport: hostTransport,
    clock,
    hostName: "방장",
    rules: { players: 2 },
    revealTimeoutMs: 600_000,
    standInDelayMs: 600_000,
    testRandom: random.host,
  });
  const guestWire = net.join("a");
  const a = new GuestRoom({
    kit: raceKit,
    transport: guestWire,
    clock,
    name: "철수",
    token: null,
    testRandom: random.guest(0),
  });
  await until(() => a.seat !== null, "입장");
  await host.start();
  await until(() => a.claims?.latestSeen() === 0, "첫 판");
  const troubles: string[] = [];
  a.on("incident", (n) => troubles.push(n.reason));
  const states: string[] = [];
  a.on("connection", (s) => states.push(s));
  const resolved: ClaimsResolved[] = [];
  a.claims?.onResolved((r) => resolved.push(r));
  // 앱 핑이 몇 번 오가 왕복을 안다
  for (let i = 0; i < 3; i++) {
    clock.advance(2_000);
    await flush();
    await flush();
  }

  const next = () => host.match?.submit({ type: "next" });
  const sees = (board: number) =>
    until(() => a.claims?.latestSeen() === board, `${board}번 판`);
  /** 철수가 지금 본 판에 `rt` 뒤에 외치고, 발표를 받아 견줄 때까지 */
  const shout = async (board: number, rt: number) => {
    const before = resolved.length;
    clock.advance(rt);
    a.claims?.claim({ button: targetOf(board) }, { seen: board, rtMs: rt });
    await flush();
    clock.advance(600);
    await until(() => resolved.length > before, "발표");
    await flush();
    return resolved.at(-1)?.race?.rt[0];
  };
  /** 철수가 새로고침한다: 옛 탭은 나가고 새 탭이 같은 토큰으로 들어온다 */
  const reload = () => {
    a.claims?.close();
    guestWire.leave();
    const again = new GuestRoom({
      kit: raceKit,
      transport: net.join("a2"),
      clock,
      name: "철수",
      token: a.token,
      startFacts: a.startFacts,
      testRandom: random.guest(0),
    });
    const seen = {
      a: again,
      troubles: [] as string[],
      resolved: [] as ClaimsResolved[],
    };
    again.on("incident", (n) => seen.troubles.push(n.reason));
    again.claims?.onResolved((r) => seen.resolved.push(r));
    return seen;
  };
  /** 핑이 오가게 두면서 `ms`를 보낸다 */
  const pass = async (ms: number) => {
    for (let left = ms; left > 0; left -= 2_000) {
      clock.advance(Math.min(left, 2_000));
      await flush();
      await flush();
    }
  };
  return {
    clock,
    net,
    host,
    a,
    troubles,
    states,
    next,
    sees,
    shout,
    reload,
    pass,
  };
}

describe("끊겼다 돌아온 참가자의 외침", () => {
  it("끊긴 사이에 나온 판을 돌아와서 보고 외쳐도 정직한 방장을 짚지 않는다", async () => {
    const t = await setup();
    t.net.disconnect("a");
    await flush();
    t.next();
    t.clock.advance(3_000);
    t.net.reconnect("a");
    await t.sees(1);

    // 방장은 판을 낸 때부터 재서 끊긴 3초가 들어간다(왕복 0, 여유 50)
    expect(await t.shout(1, 250)).toBe(3_000 + 250 - 50);
    expect(t.troubles).toEqual([]);
  });

  it("방장만 끊김을 알아챘어도 정직한 방장을 짚지 않는다", async () => {
    const t = await setup();
    t.net.disconnect("a", "others");
    await flush();
    t.next();
    t.clock.advance(3_000);
    t.net.reconnect("a");
    await t.sees(1);

    expect(await t.shout(1, 250)).toBe(3_200);
    expect(t.troubles).toEqual([]);
  });

  it("끊긴 동안 누른 외침은 방장에게 가지 못하므로 보내지 않고, 빠뜨렸다고 짚지도 않는다", async () => {
    const t = await setup();
    t.net.disconnect("a");
    await flush();
    const sent = t.a.claims?.claim({ button: targetOf(0) }, { rtMs: 250 });
    t.clock.advance(2_000);
    t.net.reconnect("a");
    await until(() => t.host.lobby().seats[1]?.connected !== false, "재입장");
    await flush();
    t.clock.advance(6_000);
    await flush();

    expect(sent).toBeNull();
    expect(t.troubles).toEqual([]);
  });

  it("새로고침해 돌아온 참가자가 지금 판에 외쳐도 정직한 방장을 짚지 않는다", async () => {
    const t = await setup();
    t.next();
    await t.sees(1);
    // 핑 간격(2초)의 배수로 옮겨 왕복이 0으로 재진다
    t.clock.advance(4_000);
    const back = t.reload();
    await until(() => back.a.claims?.latestSeen() === 1, "다시 받은 판");
    for (let i = 0; i < 2; i++) {
      t.clock.advance(2_000);
      await flush();
      await flush();
    }
    // 새로고침한 뒤 판을 본 때부터 4초, 방장은 판을 낸 때부터 8초
    back.a.claims?.claim({ button: targetOf(1) }, { seen: 1, rtMs: 4_000 });
    await flush();
    t.clock.advance(600);
    await until(() => back.resolved.length === 1, "발표");
    await flush();

    expect(back.resolved[0]?.race?.rt).toEqual([8_000 - 50]);
    expect(back.troubles).toEqual([]);
  });

  it("외친 바로 뒤에 끊겨 발표를 받지 못했으면 정직한 방장을 짚지 않는다", async () => {
    const t = await setup();
    t.a.claims?.claim({ button: targetOf(0) }, { rtMs: 250 });
    await flush();
    t.net.disconnect("a");
    await flush();
    t.clock.advance(3_000);
    t.net.reconnect("a");
    await until(() => t.host.lobby().seats[1]?.connected !== false, "재입장");
    t.clock.advance(6_000);
    await flush();
    expect(t.troubles).toEqual([]);
  });

  it("외침을 발표하지 않은 채 핑에 답하던 방장이 연결을 끊었다 이으면 빠뜨렸다고 짚는다", async () => {
    const t = await setup({ ms: 0, mute: true });
    t.a.claims?.claim({ button: targetOf(0) }, { rtMs: 250 });
    await flush();
    // 발표했어야 할 때가 지나 철수가 묻고, 방장은 답한다
    t.clock.advance(ANNOUNCE_DUE_MS);
    await flush();
    await flush();
    t.net.disconnect("a");
    await flush();
    t.clock.advance(1_000);
    t.net.reconnect("a");
    await until(() => t.host.lobby().seats[1]?.connected !== false, "재입장");
    t.clock.advance(6_000);
    await flush();
    expect(t.troubles).toEqual([
      "방장이 1번 자리의 청구(0번 판)를 발표하지 않았어요.",
    ]);
  });

  it("끊었다 이은 방장이 지금 화면을 보내지 않아도, 그 뒤 외침을 빼면 짚는다", async () => {
    const cheat: Cheat = { ms: 0 };
    const t = await setup(cheat);
    Object.assign(cheat, { mute: true, drop: "snapshot" });
    t.net.disconnect("a");
    await flush();
    t.net.reconnect("a");
    await until(() => t.states.at(-1) === "connected", "재입장");
    t.a.claims?.claim({ button: targetOf(0) }, { rtMs: 250 });
    await t.pass(6_000);
    expect(t.troubles).toEqual([
      "방장이 1번 자리의 청구(0번 판)를 발표하지 않았어요.",
    ]);
  });

  it("끊었다 이은 방장이 지금 화면을 보내지 않아도, 그 뒤 시간까지 봐주지는 않는다", async () => {
    const cheat: Cheat = { ms: 0 };
    const t = await setup(cheat);
    cheat.drop = "snapshot";
    t.net.disconnect("a");
    await flush();
    t.net.reconnect("a");
    await until(() => t.states.at(-1) === "connected", "재입장");
    await t.pass(20_000);
    Object.assign(cheat, { drop: undefined, ms: 3_000 });
    t.next();
    await t.sees(1);

    await t.shout(1, 250);
    expect(t.troubles).toEqual([SHOUT_TIME_UNSURE]);
  });

  it("끊긴 것을 모르는 정직한 방장이 지금 화면 없이 맞아 줘도, 앞 판과 다음 판의 외침에서 짚지 않는다", async () => {
    const t = await setup({ ms: 0, unaware: true });
    t.net.disconnect("a");
    await flush();
    // 이 판은 철수에게 끝내 오지 않는다
    t.next();
    t.clock.advance(3_000);
    t.net.reconnect("a");
    await until(() => t.states.at(-1) === "connected", "재입장");
    // 첫 판을 본 지 9초(핑 셋 6초 + 끊긴 3초)
    t.a.claims?.claim({ button: targetOf(0) }, { rtMs: 9_000 });
    await t.pass(6_000);
    t.next();
    await t.sees(2);

    expect(await t.shout(2, 250)).toBe(250);
    expect(t.troubles).toEqual([]);
  });

  it("방장이 다시 맞아 주지 않으면 다시 연결하는 중으로 알리고, 외침을 보내지 않는다", async () => {
    const cheat: Cheat = { ms: 0 };
    const t = await setup(cheat);
    cheat.drop = "welcome";
    t.net.disconnect("a", "others");
    await flush();
    t.net.reconnect("a");
    await flush();
    expect(t.states).toEqual(["reconnecting"]);
    expect(
      t.a.claims?.claim({ button: targetOf(0) }, { rtMs: 250 }),
    ).toBeNull();
    let left = false;
    t.a.on("hostLeft", () => {
      left = true;
    });
    t.clock.advance(60_000);
    expect(left).toBe(true);
  });

  it("한 판을 오래 생각한 뒤 잠깐 끊겼으면 끊긴 만큼만 봐준다", async () => {
    const inflate = { ms: 0 };
    const t = await setup(inflate);
    for (let i = 0; i < 20; i++) {
      t.clock.advance(2_000);
      await flush();
      await flush();
    }
    t.net.disconnect("a");
    await flush();
    t.next();
    t.clock.advance(1_000);
    t.net.reconnect("a");
    await t.sees(1);
    inflate.ms = 1_000;

    await t.shout(1, 250);
    expect(t.troubles).toEqual([SHOUT_TIME_UNSURE]);
  });

  it("고친 방장이 핑 답의 판 번호를 줄여 말해도 끊긴 만큼만 봐준다", async () => {
    const inflate: Cheat = { ms: 0, oldPong: true };
    const t = await setup(inflate);
    t.next();
    await t.sees(1);
    await t.pass(20_000);
    t.net.disconnect("a");
    await flush();
    t.next();
    t.clock.advance(1_000);
    t.net.reconnect("a");
    await t.sees(2);
    inflate.ms = 5_000;

    await t.shout(2, 250);
    expect(t.troubles).toEqual([SHOUT_TIME_UNSURE]);
  });

  it("반응 시간을 끊긴 시간보다 더 늘려 적은 발표는 확인하지 못했다고 남긴다", async () => {
    const inflate = { ms: 0 };
    const t = await setup(inflate);
    // 끊기기 바로 앞에 판을 받아, 끊긴 시간의 시작을 안다
    t.next();
    await t.sees(1);
    t.net.disconnect("a");
    await flush();
    t.next();
    t.clock.advance(3_000);
    t.net.reconnect("a");
    await t.sees(2);
    inflate.ms = 1_000;

    await t.shout(2, 250);
    expect(t.troubles).toEqual([SHOUT_TIME_UNSURE]);
  });

  it("다시 이어진 뒤 그다음 판의 반응 시간을 늘려 적은 발표는 확인하지 못했다고 남긴다", async () => {
    const inflate = { ms: 0 };
    const t = await setup(inflate);
    t.net.disconnect("a");
    await flush();
    t.next();
    t.clock.advance(3_000);
    t.net.reconnect("a");
    await t.sees(1);
    await t.pass(1_000);
    t.next();
    await t.sees(2);
    inflate.ms = 1_000;

    await t.shout(2, 250);
    expect(t.troubles).toEqual([SHOUT_TIME_UNSURE]);
  });
});
