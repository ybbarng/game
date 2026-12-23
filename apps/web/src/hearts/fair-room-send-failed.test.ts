// @vitest-environment node
// 하트 암호화방: 연결은 살아 있는데 방장이 보낸 것이 한 사람에게만 닿지 못하고 사라졌다
import { heartsNormalBot } from "@game/hearts-ai";
import type { PlayerView } from "@game/hearts-engine";
import { describe, expect, it } from "vitest";

import type { AuditResult } from "@/net/guest-room";
import { recommitted, startRematch } from "@/net/start-rematch-fixture";
import { WireNetwork } from "@/net/wire-network";
import { setup, until } from "./fair-room-fixture";

interface Seat {
  match: {
    current(): unknown;
    submit(action: never): unknown;
  } | null;
}

const viewOf = (room: unknown) =>
  (room as Seat).match?.current() as PlayerView | undefined;
const pass = (room: unknown) =>
  (room as Seat).match?.submit(
    heartsNormalBot.decide(viewOf(room) as PlayerView, { seed: 9 }) as never,
  );

/** 첫 판의 넘길 카드를 고르는 화면까지. 끊긴 참가자와 검증 결과를 자리마다 모은다 */
async function openRoom(guestCount: number) {
  const net = new WireNetwork();
  const room = await setup(
    guestCount,
    undefined,
    50,
    undefined,
    undefined,
    net,
  );
  const audits = room.guests.map(() => [] as AuditResult[]);
  const drops = room.guests.map(() => 0);
  for (const [i, g] of room.guests.entries()) {
    g.on("audit", (r) => audits[i]?.push(r));
    g.on("connection", (s) => {
      if (s === "reconnecting") drops[i] = (drops[i] ?? 0) + 1;
    });
  }
  await room.host.start();
  await until(() =>
    [room.host, ...room.guests].every((r) => viewOf(r)?.hand.length === 13),
  );
  /** `to`에게 가는 이 종류의 메시지가 한 번 사라진다 */
  const lose = (to: string, kind: string) => {
    let lost = false;
    net.failWhen<{ t?: string; k?: string }>((m, target) => {
      if (lost || target !== to || (m.k ?? m.t) !== kind) return false;
      lost = true;
      return true;
    });
  };
  return { ...room, net, audits, drops, lose };
}

describe("한 사람에게만 보내지 못했을 때", () => {
  it("넘긴 카드의 열쇠가 사라져도 다시 이어 받고, 다른 사람의 연결은 그대로다", async () => {
    const t = await openRoom(2);
    t.lose("g0", "handover");
    for (const room of [t.host, ...t.guests]) pass(room);
    await until(() => viewOf(t.guests[0])?.phase === "play", 10_000);

    expect([...(viewOf(t.guests[0])?.received ?? [])].sort()).toEqual(
      [...(viewOf(t.host)?.myPass ?? [])].sort(),
    );
    expect(t.net.cuts).toBe(1);
    expect(t.drops).toEqual([1, 0]);
    expect(t.incidents).toEqual([]);
  });

  it("판 끝 기록이 사라져도 모두 검증을 통과한다", async () => {
    const t = await openRoom(2);
    t.lose("g1", "audit");
    t.host.abandon();
    await until(() => t.audits.every((a) => a.length > 0), 10_000);
    expect(t.audits).toEqual([[{ ok: true }], [{ ok: true }]]);
    expect(t.drops).toEqual([0, 1]);
  });

  it("새 게임을 알리는 말이 사라져도 앞 게임을 검증하고 같은 자리에서 새 게임을 한다", async () => {
    const t = await openRoom(2);
    t.lose("g1", "rematch");
    t.host.abandon();
    await until(() => t.audits.every((a) => a.length > 0), 10_000);
    await t.host.rematch();
    await until(
      () =>
        t.guests.every((g) => g.gameNo === 2 && viewOf(g)?.hand.length === 13),
      10_000,
    );
    expect(t.audits).toEqual([[{ ok: true }], [{ ok: true }]]);
    expect(t.host.lobby().seats.map((s) => s.kind === "bot")).toEqual([
      false,
      false,
      false,
      true,
    ]);
    expect(t.incidents).toEqual([]);
  });

  it("판 끝 기록이 30초 넘게 막히면 나머지가 새 게임을 하고, 막힌 사람은 다시 이어 앞 게임을 검증한다", async () => {
    const t = await openRoom(2);
    let told = 0;
    t.guests[1]?.on("full", () => told++);
    const held = t.net.holdBig<{ t?: string }>(
      (m, to) => to === "g1" && m.t === "audit",
    );
    t.host.abandon();
    await until(() => held.count() > 0, 10_000);
    const { next } = await startRematch(t.host);
    await until(() => recommitted(t.host, 1), 10_000);
    t.clock.advance(30_001);
    await until(() => t.host.lobby().seats[2]?.kind === "bot", 10_000);
    held.fail();
    await next;
    await until(
      () =>
        t.guests[0]?.gameNo === 2 && viewOf(t.guests[0])?.hand.length === 13,
      10_000,
    );
    await until(() => told > 0, 10_000);
    expect(t.audits).toEqual([[{ ok: true }], [{ ok: true }]]);
    expect(t.host.lobby().seats.map((s) => s.kind === "bot")).toEqual([
      false,
      false,
      true,
      true,
    ]);
    expect(t.incidents).toEqual([]);
  });
});

it("돌아온 사람에게 놓친 것을 아직 다 보내지 못했으면 끝내기 투표를 열고, 다 보내면 닫는다", async () => {
  const t = await openRoom(2);
  const seat = t.guests[0]?.seat ?? -1;
  t.net.disconnect("g0");
  await until(() => t.host.lobby().seats[seat]?.connected === false);
  const bundle = t.net.holdBig();
  t.net.reconnect("g0");
  await until(() => bundle.count() > 0, 5_000);
  expect(t.host.lobby().seats[seat]?.connected).toBe(true);
  t.clock.advance(50);
  expect(t.host.lobby().endVote).toEqual({ votes: [] });

  bundle.release();
  await until(() => t.host.lobby().endVote === undefined, 5_000);
});
