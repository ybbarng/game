// @vitest-environment node

import { beginnerBot, intermediateBot } from "@game/mighty-ai";
import type { Action, RuleSet } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { BOARD_CASES, CARD_CASES } from "@/game/bot-plan-fixture";
import { mightyRoomKit } from "@/game/mighty-fair-table";

import { GuestRoom, NOT_FAIR, OTHER_RULES, START_UNHEARD } from "./guest-room";
import type { HostRoom } from "./host-room";
import type { HostMessage } from "./protocol";
import { guestSeatOf, startFactsOf } from "./start-facts";
import {
  openRoom,
  playRound,
  random,
  rules,
  type Tell,
  until,
} from "./start-room-fixture";

/** 가장 낮은 공약만 하나 높은 규칙 */
const otherRules: RuleSet = { ...rules, minGoal: rules.minGoal + 1 };

/** 고를 카드가 둘 이상이면 중수와 늘 다른 카드를 내게 한다 */
function rigBots(host: HostRoom) {
  (host.match as unknown as { bot: unknown }).bot = {
    name: "rigged",
    decide(
      view: Parameters<typeof intermediateBot.decide>[0],
      rng: { seed: number },
    ): Action {
      const action = intermediateBot.decide(view, rng);
      const d = view.decision;
      if (action.type === "play" && d?.kind === "play") {
        const other = d.cards.find((c) => c !== action.card && c !== "JK");
        if (other) return { type: "play", card: other };
      }
      return action;
    },
  };
}

const code = mightyRoomKit.encodeRules(rules);
const usualRules: Tell = (lobby) => ({ ...lobby, ruleCode: code });
const botsAsPeople: Tell = ({ botLevel: _, ...lobby }) => ({
  ...lobby,
  seats: lobby.seats.map((s) =>
    s.kind === "bot" ? { ...s, kind: "guest" as const } : s,
  ),
});

it("시작할 때 들은 값에는 정해 둔 칸만 남긴다", () => {
  const more = { note: "모르는 칸" };
  const facts = startFactsOf(
    {
      ruleCode: code,
      started: false,
      fair: { group: "r255", ...more },
      seats: [{ seat: 0, name: "방장", kind: "host", connected: true }],
      ...more,
    },
    {
      gameNo: 1,
      commitments: [{ seat: 0, hash: "ab", ...more }],
      unheard: false,
      problem: null,
      mySeat: 1,
      hostLink: "host",
    },
  );
  expect(facts).toEqual({
    gameNo: 1,
    ruleCode: code,
    fair: { group: "r255" },
    seats: [{ seat: 0, name: "방장", kind: "host" }],
    mySeat: 1,
    hostLink: "host",
    commitments: [{ seat: 0, hash: "ab" }],
  });
});

it("새로 들어온 참가자는 방장이 이미 시작한 방이라고 해도 시작을 알린 연결을 적는다", async () => {
  const room = await openRoom({
    before: (lobby) => ({ ...lobby, started: true }),
  });
  await room.start();
  expect(room.a.startFacts?.hostLink).toBe("host");
});

it("시작을 직접 들은 참가자만 그때의 방장 연결을 적는다", async () => {
  const room = await openRoom();
  const { token, secret, transport } = await room.join("b", "영희");
  transport.leave();
  // 시작하기 전에 새로고침했다
  const early = room.sit("b-reloaded", {
    name: "영희",
    token,
    secret,
    startFacts: null,
    testRandom: random.guest(1),
  });
  await until(() => early.seat !== null);
  await room.start();
  await room.reload("facts");
  const kept = room.a.startFacts?.hostLink;
  await room.reload("nothing");
  expect(room.a.startFacts?.gameNo).toBe(1);
  expect([
    early.startFacts?.hostLink,
    kept,
    room.a.startFacts?.hostLink,
  ]).toEqual(["host", "host", undefined]);
});

it("내 약속이 참가자 자리에 한 번만 적혀 있을 때만 그 자리를 내 자리로 본다", () => {
  const mine = "a1".repeat(32);
  const seatOf = (...seats: number[]) =>
    guestSeatOf(
      mine,
      seats
        .map((seat) => ({ seat, hash: mine }))
        .concat({ seat: 3, hash: "b2".repeat(32) }),
    );
  expect([seatOf(2), seatOf(), seatOf(1, 2), seatOf(0)]).toEqual([
    2,
    null,
    null,
    null,
  ]);
});

describe("시작할 때 들은 값으로 끝까지 확인한다", () => {
  it.each([false, true])(
    "규칙이 다르면 첫 화면에서 바로 알린다(암호화방 %s)",
    async (fair) => {
      const room = await openRoom({
        fair,
        rules: otherRules,
        before: usualRules,
      });
      await room.start();
      expect(room.audits).toEqual([{ ok: false, reason: OTHER_RULES }]);
    },
  );

  it("컴퓨터 수는 시작할 때 들은 규칙으로 다시 계산한다", async () => {
    const room = await openRoom({
      rules: otherRules,
      before: usualRules,
      view: (view) => ({ ...view, rules }),
    });
    await room.start();
    await playRound(room);
    expect(await room.finish()).toEqual([
      { ok: false, reason: expect.stringMatching(/컴퓨터가 둘 수와 달라요/) },
    ]);
  });

  it.each([false, true])(
    "컴퓨터 수는 시작할 때 들은 단계로 다시 계산한다(암호화방 %s)",
    async (fair) => {
      const room = await openRoom({
        fair,
        bot: beginnerBot,
        after: (lobby) => ({ ...lobby, botLevel: 0 }),
      });
      await room.start();
      await playRound(room);
      expect(await room.finish()).toEqual([
        { ok: false, reason: expect.stringMatching(/컴퓨터가 둘 수와 달라요/) },
      ]);
    },
    20_000,
  );

  it("컴퓨터 자리는 시작할 때 들은 자리로 본다", async () => {
    const room = await openRoom({
      after: botsAsPeople,
      log: (log) => log.map(({ bot: _, ...entry }) => entry),
    });
    await room.start();
    rigBots(room.host);
    await playRound(room);
    expect(await room.finish()).toEqual([
      {
        ok: false,
        reason: expect.stringMatching(/컴퓨터 자리를 사람이 뒀어요/),
      },
    ]);
  });

  it("암호화방이라고 들었으면 일반방 화면을 문제로 알린다", async () => {
    const room = await openRoom({
      before: (lobby) => ({ ...lobby, fair: { group: "r255" } }),
    });
    await room.start();
    expect(room.audits).toEqual([{ ok: false, reason: NOT_FAIR }]);
  });

  it("새로고침한 뒤에도 시작할 때 들은 자리로 본다", async () => {
    const room = await openRoom({
      after: botsAsPeople,
      log: (log) => log.map(({ bot: _, ...entry }) => entry),
    });
    await room.start();
    rigBots(room.host);
    await room.reload("facts");
    await playRound(room);
    expect(await room.finish()).toEqual([
      {
        ok: false,
        reason: expect.stringMatching(/컴퓨터 자리를 사람이 뒀어요/),
      },
    ]);
  });
});

it("시작한 뒤에는 자리 구성이 그대로다. 새로고침한 뒤와 게임이 끝난 뒤에도 같다", async () => {
  const room = await openRoom({
    after: (lobby) => ({
      ...lobby,
      seats: lobby.seats.map((s) =>
        s.kind === "guest" ? { ...s, kind: "bot" as const } : s,
      ),
    }),
  });
  await room.join("b", "영희");
  await room.start();
  /** 대기실 소식을 다시 들은 뒤의 자리 */
  const kinds = async () => {
    let heard = false;
    const off = room.a.on("lobby", () => {
      heard = true;
    });
    room.tellAgain();
    await until(() => heard);
    off();
    return room.a.lobby?.seats.map((s) => s.kind);
  };
  const seated = ["host", "guest", "guest", "bot", "bot"];
  expect(await kinds()).toEqual(seated);
  await room.reload("facts");
  expect(await kinds()).toEqual(seated);
  await room.end();
  await until(() => room.a.keptStart?.over === true);
  expect(await kinds()).toEqual(seated);
  await room.reload("facts");
  expect(await kinds()).toEqual(seated);
});

it("새로고침한 참가자는 약속이 컴퓨터 자리에 적혀 있으면 앉던 자리를 지키고, 게임 끝에 약속이 바뀌었다고 알린다", async () => {
  let reloaded = false;
  const room = await openRoom({
    say: (message) =>
      reloaded && message.t === "started"
        ? {
            ...message,
            commitments: message.commitments.map((c) =>
              c.seat === 1 ? { ...c, seat: 4 } : c,
            ),
          }
        : message,
  });
  await room.start();
  reloaded = true;
  await room.reload("nothing");
  // 4번은 컴퓨터 자리다. 참가자의 자리는 사람이 앉는 자리뿐이다
  expect(room.a.startFacts?.commitments.map((c) => c.seat)).toContain(4);
  expect(room.a.lobby?.seats[4]?.kind).toBe("bot");
  expect(room.a.seat).toBe(1);
  expect(await room.finish()).toEqual([
    { ok: false, reason: "방장이 시작할 때 내 약속을 빼거나 바꿨어요." },
  ]);
});

describe("정직한 방장", () => {
  it("새로고침한 참가자는 남긴 값으로 이어 가고 문제없이 끝난다", async () => {
    const room = await openRoom();
    await room.start();
    await room.reload("facts");
    expect(await room.finish()).toEqual([{ ok: true }]);
  });

  it("시작할 때 들은 값이 남아 있지 않은 참가자는 확인하지 못했다고 알린다", async () => {
    const room = await openRoom();
    await room.start();
    await room.reload("nothing");
    expect(await room.finish()).toEqual([
      { ok: true, unchecked: START_UNHEARD },
    ]);
  });

  it("시작을 알린 뒤에는 규칙과 방 종류를 바꾸지 않고 새 사람도 앉히지 않는다", async () => {
    const room = await openRoom();
    const refused: string[] = [];
    const send = room.host.transport.send;
    room.host.transport.send = (message, to) => {
      send(message, to);
      if ((message as HostMessage).t !== "started") return;
      room.host.setRules(otherRules);
      room.host.setFair({ group: "r255" });
      // 방장 지문을 모르는 옛 링크로 들어온 사람
      const late = new GuestRoom({
        kit: mightyRoomKit,
        transport: room.net.join("late"),
        clock: room.clock,
        name: "영희",
        token: null,
        testRandom: random.guest(1),
      });
      late.on("full", () => refused.push("영희"));
    };
    await room.start();
    await until(() => refused.length > 0);
    expect(room.a.lobby).toMatchObject({ ruleCode: code });
    expect(room.a.lobby?.fair).toBeUndefined();
    expect(room.a.lobby?.seats.map((s) => s.kind)).toEqual([
      "host",
      "guest",
      "bot",
      "bot",
      "bot",
    ]);
    expect(await room.finish()).toEqual([{ ok: true }]);
  });

  it("시작을 듣고 바로 나간 사람의 자리는 컴퓨터가 맡고, 그 수를 다시 계산해 통과한다", async () => {
    const room = await openRoom();
    const leaver = await room.join("b", "영희");
    const send = room.host.transport.send;
    room.host.transport.send = (message, to) => {
      if ((message as HostMessage).t === "started") leaver.leave();
      send(message, to);
    };
    await room.start();
    expect(room.a.startFacts?.seats[2]?.kind).toBe("bot");
    await playRound(room);
    expect(await room.finish()).toEqual([{ ok: true }]);
  });

  it("한 판 더에서는 새로 시작할 때의 값을 듣는다", async () => {
    const room = await openRoom();
    await room.start();
    const first = room.a.startFacts;
    room.host.abandon();
    await room.host.rematch();
    await until(() => room.a.gameNo === 2 && room.a.match !== null);
    const second = room.a.startFacts;
    expect([first?.gameNo, second?.gameNo]).toEqual([1, 2]);
    // 약속은 게임마다 새로 낸다.
    expect(second?.commitments).not.toEqual(first?.commitments);
    expect(second?.seats).toEqual(first?.seats);
  });
});

describe("게임마다 첫 화면에 규칙이 있다", () => {
  const cases = [...CARD_CASES, ...BOARD_CASES].map(
    (c) => [c.kit.id, c] as const,
  );
  it.each(cases)("%s", (_, { kit, rules }) => {
    const { state } = kit.createMatch(rules, 1);
    const view = kit.viewOf(state, 1) as { rules?: unknown };
    const told = kit.decodeRules(kit.encodeRules(rules));
    expect(kit.encodeRules(view.rules)).toBe(
      told.ok ? kit.encodeRules(told.rules) : told.reason,
    );
  });
});
