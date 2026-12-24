// @vitest-environment node
/** 일반방: 새로고침한 참가자는 그 전에 한 행동까지 게임 끝 기록에서 확인한다 */
import { baseballBotFor } from "@game/baseball-ai";
import { STANDARD_RULES as BASEBALL } from "@game/baseball-engine";
import { ManualClock } from "@game/fair-play";
import { galaxyBotFor } from "@game/galaxy-ai";
import { SHORT_RULES as GALAXY } from "@game/galaxy-engine";
import { omokBotFor } from "@game/omok-ai";
import { STANDARD_RULES as OMOK } from "@game/omok-engine";
import { yutBotFor } from "@game/yut-ai";
import { STANDARD_RULES as YUT } from "@game/yut-engine";
import { describe, expect, it } from "vitest";

import { baseballKit } from "@/baseball/kit";
import { galaxyOnlineKit } from "@/galaxy/online";
import {
  type AnyGuest,
  type AnyHost,
  memoryFairStore,
} from "@/hwatu/fair-room-fixture";
import { omokKit } from "@/omok/kit";
import { yutKit } from "@/yut/kit";

import { closeWhenDone } from "./close-when-done";
import { type AuditResult, GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { roomRandom } from "./room-random-fixture";
import { until } from "./start-room-fixture";
import { MemoryNetwork } from "./transport";
import { losesUntilBack } from "./unopened-round-fixture";

const OMOK_ROOM = {
  name: "오목",
  kit: omokKit,
  rules: OMOK,
  bot: omokBotFor(1),
};
const GAMES = [
  OMOK_ROOM,
  {
    name: "숫자야구",
    kit: baseballKit,
    rules: BASEBALL,
    bot: baseballBotFor(1),
  },
  { name: "윷놀이", kit: yutKit, rules: YUT, bot: yutBotFor(1) },
  {
    name: "은하",
    kit: galaxyOnlineKit,
    rules: { ...GALAXY, players: 2 },
    bot: galaxyBotFor(1),
  },
];

/** 방장과 철수가 하는 일반방. `stores`가 거짓이면 철수의 탭에 보낸 행동이 남지 않는다 */
async function openRoom(
  { kit, rules, bot }: (typeof GAMES)[number],
  stores = true,
) {
  const net = new MemoryNetwork();
  const clock = new ManualClock();
  const random = roomRandom("reloaded-moves");
  const host: AnyHost = new HostRoom({
    kit,
    transport: net.join("host"),
    clock,
    hostName: "방장",
    rules,
    bot,
    botLevel: 1,
    testRandom: random.host,
  } as never);
  const store = memoryFairStore();
  const audits: AuditResult[] = [];
  const guests: AnyGuest[] = [];
  closeWhenDone(host, guests);
  const enter = (id: string, old?: AnyGuest): AnyGuest => {
    const guest: AnyGuest = new GuestRoom({
      kit,
      transport: net.join(id),
      clock,
      name: "철수",
      token: old?.token ?? null,
      ...(old ? { secret: old.secret, startFacts: old.keptStart } : {}),
      ...(stores ? { fairStore: store } : {}),
      testRandom: random.guest(guests.length),
    } as never);
    guest.on("audit", (r) => audits.push(r));
    guests.push(guest);
    return guest;
  };
  let guest = enter("guest");
  await until(() => guest.seat !== null && guest.lobby !== null);
  await host.start();
  await until(() => guest.match !== null);

  const log = (): { seat: number; bot?: true }[] =>
    host.match?.actionLog() ?? [];
  /** 이 사람 차례면 둔다 */
  const move = (room: AnyHost | AnyGuest) => {
    const view = room.match?.current();
    if (!view?.decision || (room === guest && guest.match?.awaiting())) return;
    room.match?.submit(bot.decide(view, { seed: log().length } as never));
  };
  const room = {
    net,
    clock,
    host,
    log,
    guest: () => guest,
    guestMoves: () => move(guest),
    /** 철수의 행동이 `count`개 기록될 때까지 둘이 둔다 */
    playTo: (count: number) =>
      until(() => {
        if (log().filter((e) => e.seat === 1).length >= count) return true;
        move(host);
        move(guest);
        clock.advance(1);
        return false;
      }),
    /** 철수 차례가 될 때까지 방장이 둔다 */
    guestsTurn: () =>
      until(() => {
        if (guest.match?.current().decision && !guest.match.awaiting())
          return true;
        move(host);
        return false;
      }),
    closeTab: () => {
      net.disconnect("guest");
      guest.leave();
    },
    comeBack: async () => {
      guest = enter("guest-again", guest);
      await until(() => guest.match !== null);
    },
    verdict: async () => {
      host.abandon();
      await until(() => audits.length > 0);
      return audits;
    },
  };
  return room;
}

describe.each(GAMES)("$name", (game) => {
  it("행동을 한 뒤 새로고침하고 이어 두면 문제가 없다", async () => {
    const room = await openRoom(game);
    await room.playTo(2);
    room.closeTab();
    await room.comeBack();
    await room.playTo(3);
    expect(await room.verdict()).toEqual([{ ok: true }]);
    expect(room.log().filter((e) => e.seat === 1)).toHaveLength(3);
  });
});

describe("새로고침한 참가자의 행동", () => {
  it("새로고침하는 사이 컴퓨터가 대신 뒀어도 문제가 없다", async () => {
    const room = await openRoom(OMOK_ROOM);
    await room.playTo(1);
    await room.guestsTurn();
    room.closeTab();
    await until(() => room.host.lobby().seats[1]?.connected === false);
    room.clock.advance(30_000);
    await until(() => room.log().some((e) => e.bot === true));
    await room.comeBack();
    await room.playTo(3);
    expect(await room.verdict()).toEqual([{ ok: true }]);
  });

  it("방장에게 닿지 않은 행동은 새로고침한 뒤 다시 보낸다", async () => {
    const room = await openRoom(OMOK_ROOM);
    await room.guestsTurn();
    const line = losesUntilBack(room.guest(), (m) => m.t === "action");
    room.guestMoves();
    expect(line.count()).toBe(1);
    room.closeTab();
    await room.comeBack();
    await until(() => room.log().some((e) => e.seat === 1));
    expect(await room.verdict()).toEqual([{ ok: true }]);
  });

  it("새로고침하기 전에 한 행동이 기록과 다르면 짚는다", async () => {
    const room = await openRoom(OMOK_ROOM);
    await room.guestsTurn();
    const match = room.host.match as NonNullable<AnyHost["match"]>;
    const submitAs = match.submitAs.bind(match);
    match.submitAs = (seat: number) => submitAs(seat, { type: "place", at: 0 });
    room.guestMoves();
    await until(() => room.log().some((e) => e.seat === 1));
    room.closeTab();
    await room.comeBack();
    expect(await room.verdict()).toEqual([
      {
        ok: false,
        reason: "내가 보낸 행동이 기록에서 빠졌거나 바뀌었어요.",
      },
    ]);
  });

  it("보낸 행동이 탭에 남아 있지 않으면 그 행동은 확인하지 못했다고 한다", async () => {
    const room = await openRoom(OMOK_ROOM, false);
    await room.playTo(1);
    room.closeTab();
    await room.comeBack();
    await room.playTo(2);
    expect(await room.verdict()).toEqual([
      {
        ok: true,
        unchecked: "새로고침하기 전에 내가 한 행동은 확인하지 못했어요.",
      },
    ]);
  });
});
