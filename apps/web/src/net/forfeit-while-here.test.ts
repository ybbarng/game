// @vitest-environment node
// 기다리던 사람이 하나뿐일 때 끝내면 그 사람이 지는 일반방 게임에서, 진 사람의 게임 끝 확인(docs/13-mental-poker.md)
import { baseballBotFor } from "@game/baseball-ai";
import { STANDARD_RULES as BASEBALL } from "@game/baseball-engine";
import { ManualClock } from "@game/fair-play";
import { galaxyBotFor } from "@game/galaxy-ai";
import { SHORT_RULES as GALAXY } from "@game/galaxy-engine";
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
import { yutKit } from "@/yut/kit";

import { closeWhenDone } from "./close-when-done";
import { type AuditResult, GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { roomRandom } from "./room-random-fixture";
import { until } from "./start-room-fixture";
import { MemoryNetwork } from "./transport";
import { hostRejects } from "./unopened-round-fixture";

const LOST =
  "나를 기다리던 중에 게임이 끝나 내가 진 것으로 됐어요. 방장 쪽에서 내 연결이 끊긴 것으로 보였을 수도 있어요.";
const LAST =
  "나를 기다리던 중에 게임이 끝나 남은 사람 가운데 내가 꼴찌가 됐어요. 방장 쪽에서 내 연결이 끊긴 것으로 보였을 수도 있어요.";

const GAMES = [
  {
    name: "숫자야구",
    kit: baseballKit,
    rules: BASEBALL,
    bot: baseballBotFor(1),
    lost: LOST,
  },
  { name: "윷놀이", kit: yutKit, rules: YUT, bot: yutBotFor(1), lost: LOST },
  {
    name: "은하",
    kit: galaxyOnlineKit,
    rules: { ...GALAXY, players: 2 },
    bot: galaxyBotFor(1),
    lost: LAST,
  },
];

/** 시작해서 컴퓨터가 방장의 약속을 내, 참가자의 약속만 남았다 */
async function openRoom({ kit, rules, bot }: (typeof GAMES)[number]) {
  const net = new MemoryNetwork();
  const clock = new ManualClock();
  const random = roomRandom("forfeit-while-here");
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
  const audits: AuditResult[] = [];
  const guests: AnyGuest[] = [];
  const fairStore = memoryFairStore();
  closeWhenDone(host, guests);
  /** 참가자가 들어온다. `old`가 있으면 그 탭을 새로고침한 것이다 */
  const enter = (id: string, old?: AnyGuest): AnyGuest => {
    const guest: AnyGuest = new GuestRoom({
      kit,
      transport: net.join(id),
      clock,
      name: "철수",
      token: old?.token ?? null,
      ...(old ? { secret: old.secret, startFacts: old.keptStart } : {}),
      fairStore,
      testRandom: random.guest(guests.length),
    } as never);
    guest.on("audit", (r) => audits.push(r));
    guests.push(guest);
    return guest;
  };
  const guest = enter("guest");
  await until(() => guest.seat !== null && guest.lobby !== null);
  await host.start();
  await until(() => guest.match !== null);
  const view = host.match?.current();
  const promise = bot.decide(view as never, { seed: 1 } as never);
  expect(host.match?.submit(promise as never)).toEqual({ ok: true });
  await until(() => host.match?.actionLog().length === 1);
  return { net, host, guest, enter, audits };
}

describe.each(GAMES)("$name: 나를 기다리던 중에 게임이 끝나 졌다", (game) => {
  it("끊긴 사이 끝났으면 기록에는 문제가 없다", async () => {
    const { net, host, audits } = await openRoom(game);
    net.disconnect("guest");
    await until(() => host.lobby().seats[1]?.connected === false);
    host.abandon();
    net.reconnect("guest");
    await until(() => audits.length > 0);
    expect(audits).toEqual([{ ok: true }]);
  });

  it("방장만 끊김을 알아챈 사이 끝났어도 기록에는 문제가 없다", async () => {
    const { net, host, audits } = await openRoom(game);
    net.disconnect("guest", "others");
    await until(() => host.lobby().seats[1]?.connected === false);
    host.abandon();
    net.reconnect("guest");
    await until(() => audits.length > 0);
    expect(audits).toEqual([{ ok: true }]);
  });

  it("새로고침하는 사이 끝났어도 기록에는 문제가 없다", async () => {
    const { net, host, guest, enter, audits } = await openRoom(game);
    net.disconnect("guest");
    await until(() => host.lobby().seats[1]?.connected === false);
    host.abandon();
    enter("guest-again", guest);
    await until(() => audits.length > 0);
    expect(audits).toEqual([{ ok: true }]);
  });

  it("이어져 있는 사이 끝났으면 확인하지 못했다고 한다", async () => {
    const { host, audits } = await openRoom(game);
    host.abandon();
    await until(() => audits.length > 0);
    expect(audits).toEqual([{ ok: true, unchecked: game.lost }]);
  });

  it("확인하지 못한 결과는 끝난 뒤 새로고침해도 같다", async () => {
    const { net, host, guest, enter, audits } = await openRoom(game);
    host.abandon();
    await until(() => audits.length > 0);
    net.disconnect("guest");
    guest.leave();
    enter("guest-again", guest);
    await until(() => audits.length > 1);
    expect(audits).toEqual([
      { ok: true, unchecked: game.lost },
      { ok: true, unchecked: game.lost },
    ]);
  });

  it("끊겼다 이어져 보낸 약속이 거절된 뒤 끝났어도 확인하지 못했다고 한다", async () => {
    const { net, host, guest, audits } = await openRoom(game);
    net.disconnect("guest");
    await until(() => host.lobby().seats[1]?.connected === false);
    net.reconnect("guest");
    await until(() => host.lobby().seats[1]?.connected === true);
    const refused = hostRejects(host as never, guest as never, "commit");
    const mine = game.bot.decide(
      guest.match?.current() as never,
      { seed: 2 } as never,
    );
    expect(guest.match?.submit(mine as never)).toEqual({ ok: true });
    await until(() => guest.match?.awaiting() === false);
    expect(refused.count()).toBe(1);
    host.abandon();
    await until(() => audits.length > 0);
    expect(audits).toEqual([{ ok: true, unchecked: game.lost }]);
  });
});
