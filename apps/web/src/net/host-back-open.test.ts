// @vitest-environment node
/** 일반방: 방장의 브라우저가 꺼졌다 살아나 몇 행동 앞에서 이어 해도, 이어져 있던 참가자의 판이 이어진다. 다시 둔 것이 전과 똑같으면 확인도 이어진다 */
import { baseballBotFor } from "@game/baseball-ai";
import { STANDARD_RULES as BASEBALL } from "@game/baseball-engine";
import { ManualClock } from "@game/fair-play";
import { galaxyBotFor } from "@game/galaxy-ai";
import { SHORT_RULES as GALAXY } from "@game/galaxy-engine";
import { omokBotFor } from "@game/omok-ai";
import { STANDARD_RULES as OMOK } from "@game/omok-engine";
import { yutBotFor } from "@game/yut-ai";
import { STANDARD_RULES as YUT } from "@game/yut-engine";
import { expect, it } from "vitest";

import { baseballKit } from "@/baseball/kit";
import { galaxyOnlineKit } from "@/galaxy/online";
import type { AnyGuest, AnyHost } from "@/hwatu/fair-room-fixture";
import { omokKit } from "@/omok/kit";
import { yutKit } from "@/yut/kit";

import { closeWhenDone } from "./close-when-done";
import { type AuditResult, GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { memoryHostStore } from "./host-store";
import { reloadTab } from "./reload-tab";
import { roomRandom } from "./room-random-fixture";
import { keepStore } from "./stale-store-fixture";
import { until } from "./start-room-fixture";
import { MemoryNetwork } from "./transport";

const GAMES = [
  { name: "오목", kit: omokKit, rules: OMOK, bot: omokBotFor(1) },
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

/** 방장과 철수가 하는 방 */
async function openRoom({ kit, rules, bot }: (typeof GAMES)[number]) {
  const net = new MemoryNetwork();
  const clock = new ManualClock();
  const random = roomRandom("host-back-open");
  const store = memoryHostStore();
  const openTab = (id: string, restore?: unknown) => {
    const tab = reloadTab(store);
    const host: AnyHost = new HostRoom({
      kit,
      transport: net.join(id),
      clock,
      hostName: "방장",
      rules,
      bot,
      botLevel: 1,
      testRandom: random.host,
      store: tab.store,
      ...(restore ? { restore } : {}),
    } as never);
    closeWhenDone(host, []);
    return { tab, host };
  };
  let now = openTab("host");
  const guest: AnyGuest = new GuestRoom({
    kit,
    transport: net.join("guest"),
    clock,
    name: "철수",
    token: null,
    testRandom: random.guest(0),
  } as never);
  closeWhenDone(now.host, [guest]);
  const audits: AuditResult[] = [];
  guest.on("audit", (r) => audits.push(r));
  await until(() => guest.seat !== null && guest.lobby !== null);
  await now.host.start();
  await until(() => guest.match !== null);
  const moves = (): number => now.host.match?.actionLog().length ?? 0;
  /** 같은 화면이면 늘 같은 행동을 한다 */
  const move = (room: AnyHost | AnyGuest) => {
    const view = room.match?.current();
    if (view?.decision)
      room.match?.submit(bot.decide(view, { seed: 7 } as never));
  };
  return {
    guest,
    clock,
    moves,
    hostMoves: () => move(now.host),
    keepStore: () => keepStore(store),
    /** 기록이 `count`개를 넘고 철수가 할 일이 없을 때까지 둘이 둔다 */
    playTo: (count: number) =>
      until(() => {
        if (moves() >= count && !guest.match?.current().decision) return true;
        move(now.host);
        if (!guest.match?.awaiting()) move(guest);
        return false;
      }),
    /** 시간이 조금 흐른 뒤 꺼졌다 돌아오고, 또 다른 만큼 흐른다 */
    comeBack: async () => {
      clock.advance(1_300);
      net.disconnect(now.host.transport.selfId);
      now.tab.reload(now.host);
      now = openTab("host-again", store.load());
      await until(() => now.host.lobby().seats[1]?.connected === true);
      clock.advance(2_100);
    },
    verdict: async () => {
      now.host.abandon();
      await until(() => audits.length > 0);
      return audits;
    },
  };
}

it.each(
  GAMES.flatMap((game) => [0, 1, 4].map((lost) => ({ ...game, game, lost }))),
)(
  "$name: 마지막 $lost 행동을 잃고 돌아와도 이어 두고 문제가 없다",
  async ({ game, lost }) => {
    const room = await openRoom(game);
    await room.playTo(5);
    room.keepStore();
    await room.playTo(5 + lost);
    await room.comeBack();
    await room.playTo(5 + lost + 3);
    expect(await room.verdict()).toEqual([{ ok: true }]);
  },
);

it("개인 시간이 있으면 철수가 다시 누를 때까지 보내지 않고, 그 뒤로 판이 이어진다", async () => {
  const [omok] = GAMES as [(typeof GAMES)[number]];
  const room = await openRoom({
    ...omok,
    rules: { ...OMOK, time: "fast" },
  } as never);
  await room.playTo(4);
  const kept = room.keepStore();
  await room.playTo(kept + 2);
  await room.comeBack();
  room.hostMoves();
  await until(() => room.guest.match?.current().decision);
  expect(room.guest.match?.awaiting()).toBe(false);
  await room.playTo(kept + 2);
  for (const more of [4, 6]) {
    room.clock.advance(20_000);
    await room.playTo(kept + more);
  }
  expect(room.moves()).toBeGreaterThanOrEqual(kept + 6);
  expect(room.guest.match?.awaiting()).toBe(false);
});
