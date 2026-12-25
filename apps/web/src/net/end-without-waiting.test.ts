// @vitest-environment node
// 「기다리지 않고 끝내기」로 끝난 일반방 게임에서, 결과를 듣지 못한 내 수(docs/13-mental-poker.md)
import { baseballBotFor } from "@game/baseball-ai";
import {
  STANDARD_RULES as BASEBALL,
  type BaseballView,
  commitmentOf,
  score,
} from "@game/baseball-engine";
import { ManualClock } from "@game/fair-play";
import { galaxyBotFor } from "@game/galaxy-ai";
import { SHORT_RULES as GALAXY } from "@game/galaxy-engine";
import { yutBotFor } from "@game/yut-ai";
import { STANDARD_RULES as YUT } from "@game/yut-engine";
import { describe, expect, it } from "vitest";

import { baseballKit } from "@/baseball/kit";
import { commitAction as galaxyCommit } from "@/galaxy/chain";
import { galaxyOnlineKit } from "@/galaxy/online";
import type { AnyGuest, AnyHost } from "@/hwatu/fair-room-fixture";
import { commitAction as yutCommit } from "@/yut/chain";
import { yutKit } from "@/yut/kit";

import { closeWhenDone } from "./close-when-done";
import { resultOf } from "./fold-start-fixture";
import { type AuditResult, GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { roomRandom } from "./room-random-fixture";
import { until } from "./start-room-fixture";
import { MemoryNetwork } from "./transport";

const SEED = "9f".repeat(32);
const UNANSWERED_END =
  "마지막에 보낸 행동이 게임이 끝나기 전에 방장에게 닿았는지 알 수 없어요.";

/** 게임마다 시작하자마자 모두가 함께 내는 약속 */
const GAMES = [
  {
    name: "숫자야구",
    kit: baseballKit,
    rules: BASEBALL,
    bot: baseballBotFor(1),
    promise: () => ({
      type: "commit",
      hash: commitmentOf("456", "9f".repeat(16)),
    }),
  },
  {
    name: "윷놀이",
    kit: yutKit,
    rules: YUT,
    bot: yutBotFor(1),
    promise: () => yutCommit(SEED),
  },
  {
    name: "은하",
    kit: galaxyOnlineKit,
    rules: { ...GALAXY, players: 2 },
    bot: galaxyBotFor(1),
    promise: (view: unknown) => galaxyCommit(SEED, view as never),
  },
];

/** 방장과 참가자가 시작해, 방장은 약속을 냈고 참가자의 약속만 남았다 */
async function openRoom({ kit, rules, bot, promise }: (typeof GAMES)[number]) {
  const net = new MemoryNetwork();
  const clock = new ManualClock();
  const random = roomRandom("end-without-waiting");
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
  const guest: AnyGuest = new GuestRoom({
    kit,
    transport: net.join("guest"),
    clock,
    name: "철수",
    token: null,
    testRandom: random.guest(0),
  } as never);
  closeWhenDone(host, [guest]);
  await until(() => guest.seat !== null && guest.lobby !== null);
  const audits: AuditResult[] = [];
  guest.on("audit", (r) => audits.push(r));
  await host.start();
  await until(() => guest.match !== null);
  const send = (match: AnyHost["match"] | AnyGuest["match"]) =>
    expect(match?.submit(promise(match.current()) as never)).toEqual({
      ok: true,
    });
  send(host.match);
  const rounds = host.match?.actionLog().length;
  await until(() => rounds === 1);
  return { net, clock, host, guest, audits, send: () => send(guest.match) };
}

/** 참가자의 수가 방장에게 닿지 못한다 */
function loseActions(host: AnyHost): void {
  const inner = host as unknown as {
    onMessage(message: { t: string }, from: string): void;
  };
  const hear = inner.onMessage.bind(host);
  inner.onMessage = (message, from) => {
    if (message.t !== "action") hear(message, from);
  };
}

/** 방장이 화면에서 기록 속 내 행동 수(`mine`)를 빼고, 끝 기록 바로 앞에 거절을 두 번 보낸다 */
function hideCounts(host: AnyHost): void {
  const { transport } = host as unknown as {
    transport: { send(message: unknown, to?: string): void };
  };
  const pass = transport.send.bind(transport);
  transport.send = (message, to) => {
    const { t, mine: _, ...rest } = message as { t: string; mine?: number };
    if (t === "audit")
      for (let i = 0; i < 2; i++)
        pass({ t: "rejected", error: "게임이 끝났어요.", at: 2 }, "guest");
    pass(t === "snapshot" ? { t, ...rest } : message, to);
  };
}

describe.each(GAMES)("$name: 내가 낸 약속의 답을 듣지 못한 채 끝남", (game) => {
  it.each([
    ["끝 기록을 보낸 뒤", false],
    ["끝 화면과 끝 기록 사이에", true],
  ])(
    "받지 않은 약속을 %s 거절해도 문제없다고 하지 않는다",
    async (_name, between) => {
      const { host, guest, audits, send } = await openRoom(game);
      loseActions(host);
      send();
      const { transport } = host as unknown as {
        transport: { send(message: unknown, to?: string): void };
      };
      const pass = transport.send.bind(transport);
      const reject = () => {
        const last = guest.match?.outbox.at(-1);
        pass(
          { t: "rejected", error: "게임이 끝났어요.", id: last?.id, at: 2 },
          "guest",
        );
      };
      if (between)
        transport.send = (message, to) => {
          if ((message as { t: string }).t === "audit") reject();
          pass(message, to);
        };
      host.abandon();
      if (!between) {
        await until(() => (guest as unknown as { endHeard: boolean }).endHeard);
        reject();
      }
      await until(() => audits.length > 0);
      expect(audits).toEqual([{ ok: true, unchecked: UNANSWERED_END }]);
    },
  );

  it("거절이 두 번 와도 처음 거절된 약속을 기억한다", async () => {
    const { host, guest, audits, send } = await openRoom(game);
    hideCounts(host);
    // 첫 화면에 실린 수도 모르는 것으로 한다
    (guest.match as unknown as { mine: null }).mine = null;
    loseActions(host);
    send();
    host.abandon();
    await until(() => audits.length > 0);
    expect(audits).toEqual([{ ok: true, unchecked: UNANSWERED_END }]);
  });

  it("방장이 바로 나갔으면 확인하지 못했다고 한다", async () => {
    const { host, audits, send } = await openRoom(game);
    loseActions(host);
    send();
    host.abandon();
    await until(() => host.isOver());
    host.close();
    await until(() => audits.length > 0);
    expect(audits).toEqual([{ ok: true, unchecked: UNANSWERED_END }]);
  });

  it("방장이 남아 있는데도 답이 없으면 검증 실패로 알린다", async () => {
    const { host, audits, clock, send } = await openRoom(game);
    loseActions(host);
    send();
    host.abandon();
    await until(() => {
      clock.advance(1_000);
      return audits.length > 0;
    });
    expect(audits).toEqual([
      { ok: false, reason: expect.stringMatching(/보낸/) },
    ]);
  });

  it("끊긴 사이 끝났으면 돌아와 답을 듣고, 끝나기 전에 닿았는지 모른다고 한다", async () => {
    const { net, host, guest, audits, send } = await openRoom(game);
    net.disconnect("guest", "self");
    send();
    host.abandon();
    await until(() => host.isOver());
    net.reconnect("guest");
    await until(() => audits.length > 0);
    expect(audits).toEqual([{ ok: true, unchecked: UNANSWERED_END }]);
    expect(guest.match?.awaiting()).toBe(false);
  });

  it.each([
    ["끝낸 뒤에", false],
    ["끝내고 바로 한 판 더를 시작한 뒤에", true],
  ])(
    "%s 닿은 약속은 바로 답을 듣고, 끝나기 전에 닿았는지 모른다고 한다",
    async (_name, again) => {
      const { host, audits, send } = await openRoom(game);
      send();
      host.abandon();
      if (again) void resultOf(host.rematch());
      // 시계를 보내지 않는다: 30초를 기다리지 않고 풀린다
      await until(() => audits.length > 0);
      expect(audits).toEqual([{ ok: true, unchecked: UNANSWERED_END }]);
    },
  );
});

it("끊겼다 돌아온 게임도 기록에 든 내 행동까지 거절됐으면 검증 실패로 알린다", async () => {
  const { net, host, guest, audits, send } = await openRoom(
    GAMES[0] as (typeof GAMES)[number],
  );
  hideCounts(host);
  (guest.match as unknown as { mine: null }).mine = null;
  send();
  const view = (m: { match: { current(): unknown } | null }) =>
    m.match?.current() as BaseballView;
  await until(() => [host, guest].every((r) => view(r).phase === "play"));
  let state = "connected";
  guest.on("connection", (s) => {
    state = s;
  });
  net.disconnect("guest");
  await until(() => state === "reconnecting");
  net.reconnect("guest");
  await until(() => state === "connected");
  if (view(host).turn === 1) {
    guest.match?.submit({ type: "guess", guess: "789" } as never);
    await until(() => view(host).phase === "answer");
    host.match?.submit({ type: "answer", ...score("456", "789") } as never);
    await until(() => view(host).turn === 0 && view(host).phase === "play");
  }
  host.match?.submit({ type: "guess", guess: "789" } as never);
  await until(() => view(guest).phase === "answer");
  loseActions(host);
  expect(
    guest.match?.submit({ type: "answer", ...score("456", "789") } as never),
  ).toEqual({ ok: true });
  host.abandon();
  await until(() => audits.length > 0);
  expect(audits).toEqual([
    { ok: false, reason: "기록 속 내 행동이 내가 보낸 것과 달라요." },
  ]);
});

it("끝내기가 결과를 정하지 않은 게임이면 버려진 내 수가 있어도 기록에는 문제가 없다", async () => {
  const { host, guest, audits, send } = await openRoom(
    GAMES[0] as (typeof GAMES)[number],
  );
  send();
  const views = () =>
    [host.match, guest.match].map((m) => m?.current() as BaseballView);
  await until(() => views().every((v) => v.phase === "play"));
  if (views()[0]?.turn === 0) {
    host.match?.submit({ type: "guess", guess: "789" } as never);
    await until(() => views()[1]?.phase === "answer");
    guest.match?.submit({ type: "answer", ...score("456", "789") } as never);
    await until(() => views()[1]?.turn === 1);
  }
  loseActions(host);
  guest.match?.submit({ type: "guess", guess: "789" } as never);
  host.abandon();
  await until(() => audits.length > 0);
  expect(host.match?.current()).toMatchObject({ result: null });
  expect(audits).toEqual([{ ok: true }]);
});
