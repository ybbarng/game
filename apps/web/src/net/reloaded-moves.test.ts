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
import { memoryHostStore } from "./host-store";
import { reloadTab } from "./reload-tab";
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

type Send = (message: Record<string, unknown>, to?: string) => void;
/** 이 기기가 보내는 말을 `change`를 거쳐 보낸다 */
function resend(
  device: AnyHost | AnyGuest,
  change: (send: Send) => Send,
): void {
  const { transport } = device as unknown as { transport: { send: Send } };
  transport.send = change(transport.send.bind(transport));
}

/** 방장과 철수가 하는 일반방. `spoil`은 시작하기 전에 방장 기기를 고친다 */
async function openRoom(
  { kit, rules, bot }: (typeof GAMES)[number],
  spoil: (host: AnyHost) => void = () => {},
) {
  const net = new MemoryNetwork();
  const clock = new ManualClock();
  const random = roomRandom("reloaded-moves");
  const saved = memoryHostStore();
  let tab = reloadTab(saved);
  const openHost = (id: string, restore?: unknown): AnyHost =>
    new HostRoom({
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
  let host = openHost("host");
  spoil(host);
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
      fairStore: store,
      testRandom: random.guest(guests.length),
    } as never);
    guest.on("audit", (r) => audits.push(r));
    guests.push(guest);
    return guest;
  };
  let guest = enter("guest1");
  await until(() => guest.seat !== null && guest.lobby !== null);
  await host.start();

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
    host: () => host,
    log,
    audits,
    /** 철수의 탭에 남은 것 */
    store,
    guest: () => guest,
    hostMoves: () => move(host),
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
      net.disconnect(`guest${guests.length}`);
      guest.leave();
    },
    comeBack: async () => {
      guest = enter(`guest${guests.length + 1}`, guest);
      await until(() => guest.match !== null);
    },
    /** 새로고침하지 않고 연결만 끊긴다 */
    goOffline: async () => {
      net.disconnect(`guest${guests.length}`);
      await until(() => host.lobby().seats[1]?.connected === false);
    },
    comeOnline: async () => {
      net.reconnect(`guest${guests.length}`);
      await until(() => host.lobby().seats[1]?.connected === true);
    },
    reloadHost: async () => {
      net.disconnect("host");
      tab.reload(host);
      tab = reloadTab(saved);
      host = openHost("host-again", saved.load());
      closeWhenDone(host, []);
      await until(() => host.lobby().seats[1]?.connected === true);
    },
    verdict: async () => {
      host.abandon();
      await until(() => audits.length > 0);
      return audits;
    },
  };
  return room;
}

const UNKNOWN = "새로고침하기 전에 내가 한 행동은 확인하지 못했어요.";
const firstScreen = (room: { guest(): AnyGuest }) =>
  until(() => room.guest().match !== null);

describe.each(GAMES)("$name", (game) => {
  it("행동을 한 뒤 새로고침하고 이어 두면 문제가 없다", async () => {
    const room = await openRoom(game);
    await firstScreen(room);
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
    await firstScreen(room);
    await room.playTo(1);
    await room.guestsTurn();
    room.closeTab();
    await until(() => room.host().lobby().seats[1]?.connected === false);
    room.clock.advance(30_000);
    await until(() => room.log().some((e) => e.bot === true));
    await room.comeBack();
    await room.playTo(3);
    expect(await room.verdict()).toEqual([{ ok: true }]);
  });

  it("방장에게 닿지 않은 행동은 새로고침한 뒤 다시 보낸다", async () => {
    const room = await openRoom(OMOK_ROOM);
    await firstScreen(room);
    await room.guestsTurn();
    const line = losesUntilBack(room.guest(), (m) => m.t === "action");
    room.guestMoves();
    expect(line.count()).toBe(1);
    room.closeTab();
    await room.comeBack();
    await until(() => room.log().some((e) => e.seat === 1));
    expect(await room.verdict()).toEqual([{ ok: true }]);
  });

  it("두 번 새로고침해도 문제가 없다", async () => {
    const room = await openRoom(OMOK_ROOM);
    await firstScreen(room);
    for (const count of [1, 2]) {
      await room.playTo(count);
      room.closeTab();
      await room.comeBack();
    }
    await room.playTo(3);
    expect(await room.verdict()).toEqual([{ ok: true }]);
  });

  it("시작을 듣고 첫 화면을 받기 전에 새로고침해도 문제가 없다", async () => {
    const room = await openRoom(OMOK_ROOM, (host) =>
      resend(host, (send) => (message, to) => {
        if (message.t !== "snapshot" || to !== "guest1") send(message, to);
      }),
    );
    await until(() => room.guest().keptStart != null);
    room.closeTab();
    await room.comeBack();
    await room.playTo(2);
    expect(await room.verdict()).toEqual([{ ok: true }]);
  });

  it("방장도 새로고침했어도 문제가 없다", async () => {
    const room = await openRoom(OMOK_ROOM);
    await firstScreen(room);
    await room.playTo(1);
    room.closeTab();
    await room.comeBack();
    await room.reloadHost();
    await room.playTo(2);
    room.closeTab();
    await room.comeBack();
    await room.playTo(3);
    expect(await room.verdict()).toEqual([{ ok: true }]);
  });

  it("한 판 더 한 게임에서 새로고침해도 문제가 없다", async () => {
    const room = await openRoom(OMOK_ROOM);
    await firstScreen(room);
    await room.playTo(2);
    const first = room.guest().match;
    await room.verdict();
    await room.host().rematch();
    await until(() => ![null, first].includes(room.guest().match));
    await room.playTo(1);
    room.closeTab();
    await room.comeBack();
    await room.playTo(2);
    room.host().abandon();
    await until(() => room.audits.length > 1);
    expect(room.audits).toEqual([{ ok: true }, { ok: true }]);
  });

  /** 철수의 수를 방장 기기가 다른 자리에 둔다 */
  const misplaces = (host: AnyHost) => {
    const match = host.match as NonNullable<AnyHost["match"]>;
    const submitAs = match.submitAs.bind(match);
    match.submitAs = (seat: number) => submitAs(seat, { type: "place", at: 0 });
  };

  it.each([
    ["", undefined],
    [" 방장이 다른 게임 번호를 말해도", 5],
  ])(
    "새로고침하기 전에 한 행동이 기록과 다르면%s 짚는다",
    async (_when, gameNo) => {
      const room = await openRoom(OMOK_ROOM);
      await firstScreen(room);
      await room.guestsTurn();
      misplaces(room.host());
      room.guestMoves();
      await until(() => room.log().some((e) => e.seat === 1));
      room.closeTab();
      if (gameNo)
        resend(room.host(), (send) => (message, to) => {
          const told = message.t === "welcome" || "gameNo" in message;
          const lobby = message.lobby && { ...message.lobby, gameNo };
          send(
            {
              ...message,
              ...(told ? { gameNo } : {}),
              ...(lobby ? { lobby } : {}),
            },
            to,
          );
        });
      await room.comeBack();
      expect(await room.verdict()).toEqual([
        {
          ok: false,
          reason: "내가 보낸 행동이 기록에서 빠졌거나 바뀌었어요.",
        },
      ]);
    },
  );

  it.each([
    ["새로고침하는", "closeTab", "comeBack"],
    ["끊긴", "goOffline", "comeOnline"],
  ] as const)(
    "%s 사이 내가 두지 않은 수가 내 것으로 기록되면 짚는다",
    async (_when, leave, back) => {
      const room = await openRoom(OMOK_ROOM);
      await firstScreen(room);
      await room.guestsTurn();
      await room[leave]();
      const match = room.host().match as NonNullable<AnyHost["match"]>;
      const view = match.viewFor(1);
      const move = OMOK_ROOM.bot.decide(view as never, { seed: 1 } as never);
      expect(match.submitAs(1, move as never).ok).toBe(true);
      await room[back]();
      await room.playTo(3);
      expect(await room.verdict()).toEqual([
        { ok: false, reason: "기록 속 내 행동이 내가 보낸 것과 달라요." },
      ]);
    },
  );
});

describe("새로고침하기 전에 한 행동이 탭에 남아 있지 않다", () => {
  it("그 행동은 확인하지 못했다고 한다", async () => {
    const room = await openRoom(OMOK_ROOM);
    await firstScreen(room);
    await room.playTo(1);
    room.store.clear();
    room.closeTab();
    await room.comeBack();
    await room.playTo(2);
    expect(await room.verdict()).toEqual([{ ok: true, unchecked: UNKNOWN }]);
  });

  it("그사이 컴퓨터가 대신 둔 수가 있어도 확인하지 못했다고 한다", async () => {
    const room = await openRoom(OMOK_ROOM);
    await firstScreen(room);
    await room.playTo(1);
    await room.guestsTurn();
    room.store.clear();
    room.closeTab();
    await until(() => room.host().lobby().seats[1]?.connected === false);
    room.clock.advance(30_000);
    await until(() => room.log().some((e) => e.bot === true));
    await room.comeBack();
    expect(await room.verdict()).toEqual([{ ok: true, unchecked: UNKNOWN }]);
  });

  it("기록에 내 수가 더 적어도 확인하지 못했다고 한다", async () => {
    const room = await openRoom(OMOK_ROOM);
    await firstScreen(room);
    room.closeTab();
    const saved = room.store.load();
    if (!saved) throw new Error("남은 것이 없다");
    room.store.save({ ...saved, sent: [], lost: 2 });
    await room.comeBack();
    expect(await room.verdict()).toEqual([{ ok: true, unchecked: UNKNOWN }]);
  });

  it("그 뒤에 보낸 행동이 닿지 않은 채 또 새로고침하면 그 행동을 다시 보낸다", async () => {
    const room = await openRoom(OMOK_ROOM);
    await firstScreen(room);
    await room.playTo(1);
    room.store.clear();
    room.closeTab();
    await room.comeBack();
    await room.guestsTurn();
    losesUntilBack(room.guest(), (m) => m.t === "action");
    room.guestMoves();
    room.closeTab();
    await room.comeBack();
    await until(() => room.log().filter((e) => e.seat === 1).length === 2);
    expect(await room.verdict()).toEqual([{ ok: true, unchecked: UNKNOWN }]);
  });

  it("맨 끝 행동만 남았으면 그 앞 행동만 확인하지 못했다고 한다", async () => {
    const room = await openRoom(OMOK_ROOM);
    await firstScreen(room);
    await room.playTo(3);
    room.closeTab();
    const saved = room.store.load();
    if (!saved) throw new Error("남은 것이 없다");
    room.store.save({ ...saved, sent: saved.sent.slice(-1), lost: 2 });
    await room.comeBack();
    await room.playTo(4);
    expect(await room.verdict()).toEqual([{ ok: true, unchecked: UNKNOWN }]);
  });

  it("맨 끝 행동만 남았고 그것이 방장에게 닿지 않았으면 다시 보낸다", async () => {
    const room = await openRoom(OMOK_ROOM);
    await firstScreen(room);
    await room.playTo(2);
    await room.guestsTurn();
    losesUntilBack(room.guest(), (m) => m.t === "action");
    room.guestMoves();
    room.closeTab();
    const saved = room.store.load();
    if (!saved) throw new Error("남은 것이 없다");
    room.store.save({ ...saved, sent: saved.sent.slice(-1), lost: 2 });
    await room.comeBack();
    await until(() => room.log().filter((e) => e.seat === 1).length === 3);
    expect(await room.verdict()).toEqual([{ ok: true, unchecked: UNKNOWN }]);
  });
});

it.each(GAMES.slice(1))(
  "$name: 끝난 뒤에 거절된 행동을 확인하지 못한 결과는 새로고침해도 같다",
  async (game) => {
    const room = await openRoom(game);
    await firstScreen(room);
    await room.guestsTurn();
    let late = () => {};
    resend(room.guest(), (send) => (message, to) => {
      if (message.t === "action") late = () => send(message, to);
      else send(message, to);
    });
    // 철수만 남았을 때 끝내면 철수가 진다
    await until(() => {
      room.hostMoves();
      return !room.host().match?.current().decision;
    });
    room.guestMoves();
    room.host().abandon();
    late();
    await until(() => room.audits.length > 0);
    room.closeTab();
    await room.comeBack();
    await until(() => room.audits.length > 1);
    const unanswered = {
      ok: true,
      unchecked:
        "마지막에 보낸 행동이 게임이 끝나기 전에 방장에게 닿았는지 알 수 없어요.",
    };
    expect(room.audits).toEqual([unanswered, unanswered]);
  },
);
