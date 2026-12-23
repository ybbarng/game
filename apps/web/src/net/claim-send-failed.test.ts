/** 정직한 방장이 보낸 외침 발표나 화면이, 연결은 살아 있는데 한 사람에게만 닿지 못하고 사라졌다 */
import { ManualClock } from "@game/fair-play";
import { expect, it } from "vitest";

import { CLAIM_RULES } from "./claim";
import { buttonClaims, buttonKit, targetOf } from "./claim-fixture";
import { ANNOUNCE_DUE_MS } from "./claim-hub";
import { closeWhenDone } from "./close-when-done";
import { type AuditResult, GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { roomRandom } from "./room-random-fixture";
import { WireNetwork } from "./wire-network";

const raceKit: typeof buttonKit = {
  ...buttonKit,
  claims: {
    ...buttonClaims,
    rules: { ...buttonClaims.rules, graceMs: CLAIM_RULES.graceMs },
    race: { isOwner: () => false, floorMs: 100, tieMs: 10, sendDelayMs: 0 },
  },
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

async function until(condition: () => boolean, what: string) {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 10_000) throw new Error(`${what} 기다리다 멈춤`);
    await flush();
  }
}

/** 방장과 참가자 둘(철수 1번, 영희 2번). 첫 판까지 */
async function setup() {
  const clock = new ManualClock();
  const net = new WireNetwork();
  const random = roomRandom("claim-send-failed");
  const host = new HostRoom({
    kit: raceKit,
    transport: net.join("host"),
    clock,
    hostName: "방장",
    rules: { players: 3 },
    revealTimeoutMs: 600_000,
    standInDelayMs: 600_000,
    testRandom: random.host,
  });
  const guests: GuestRoom<never, never, never, never, never, never>[] = [];
  const troubles: string[] = [];
  const audits: AuditResult[] = [];
  for (const [i, name] of ["철수", "영희"].entries()) {
    const guest = new GuestRoom({
      kit: raceKit,
      transport: net.join(name),
      clock,
      name,
      token: null,
      testRandom: random.guest(i),
    });
    await until(() => guest.seat !== null, `${name} 입장`);
    guest.on("incident", (n) => troubles.push(`${name}: ${n.reason}`));
    guest.on("audit", (r) => audits.push(r));
    guests.push(guest as never);
  }
  closeWhenDone(host, guests);
  await host.start();
  const sees = (board: number) =>
    until(
      () => guests.every((g) => g.claims?.latestSeen() === board),
      `${board}번 판`,
    );
  await sees(0);
  /** 핑이 오가게 두면서 `ms`를 보낸다 */
  const pass = async (ms: number) => {
    for (let left = ms; left > 0; left -= 2_000) {
      clock.advance(Math.min(left, 2_000));
      await flush();
      await flush();
    }
  };
  await pass(6_000);
  /** `name`에게 가는 이 메시지가 한 번 사라진다 */
  const lose = (name: string, kind: string) => {
    net.failWhen<{ t?: string; kind?: string }>((m, to) => {
      if (to !== name || (m.kind ?? m.t) !== kind || net.failed > 0)
        return false;
      return true;
    });
  };
  const next = () => host.match?.submit({ type: "next" });
  return { clock, net, host, guests, troubles, audits, sees, pass, lose, next };
}

it.each(["철수", "영희"])(
  "철수의 외침을 발표한 것이 %s에게만 닿지 못해도, 다시 이어 아무도 방장을 짚지 않는다",
  async (victim) => {
    const t = await setup();
    t.next();
    await t.sees(1);
    t.lose(victim, "claims-resolved");
    t.clock.advance(250);
    t.guests[0]?.claims?.claim(
      { button: targetOf(1) } as never,
      { seen: 1, rtMs: 250 } as never,
    );
    await flush();
    t.clock.advance(600);
    await until(() => t.net.failed === 1, "사라진 발표");
    await t.pass(ANNOUNCE_DUE_MS * 2);
    t.next();
    await t.pass(ANNOUNCE_DUE_MS * 2);

    expect(t.troubles).toEqual([]);
    expect(t.net.cuts).toBe(1);
    await t.host.finish();
    await until(() => t.audits.length === 2, "게임 끝 검증");
    expect(t.audits.map((a) => a.ok)).toEqual([true, true]);
  },
);

it("새 판 화면이 한 사람에게만 닿지 못해도, 다시 이어 받아 핑 답의 판 번호로 방장을 짚지 않는다", async () => {
  const t = await setup();
  t.lose("영희", "snapshot");
  t.next();
  await until(() => t.net.failed === 1, "사라진 화면");
  await t.sees(1);
  await t.pass(ANNOUNCE_DUE_MS * 2);
  expect(t.troubles).toEqual([]);
  expect(t.net.cuts).toBe(1);
});
