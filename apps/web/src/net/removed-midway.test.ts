// @vitest-environment node
/** 방을 떠나거나 방장을 더 기다리지 않게 될 때 게임의 결과를 알린다 */
import { describe, expect, it } from "vitest";

import { type GuestRoom, LEFT_MIDWAY, START_UNHEARD } from "./guest-room";
import type { HostMessage, LobbyState } from "./protocol";
import { openRoom, type StartRoom, until } from "./start-room-fixture";

/** 철수가 겪은 일을 차례대로 */
function hear(guest: GuestRoom): unknown[] {
  const seen: unknown[] = [];
  guest.on("audit", (r) => seen.push(r));
  guest.on("full", () => seen.push("full"));
  guest.on("kicked", () => seen.push("kicked"));
  guest.on("rejected", () => seen.push("rejected"));
  return seen;
}

const say = (room: StartRoom, message: HostMessage) =>
  room.host.transport.send(message, "a");

/** 게임이 이어지는 채로 지금까지의 기록을 공개한다 */
function sendRecordNow({ host }: StartRoom): void {
  const inner = host as unknown as {
    auditMessage(match: unknown): HostMessage;
  };
  host.transport.send(inner.auditMessage(host.match) as never, "a");
}

/** 이름, 빼는 말, 철수가 마지막에 듣는 것, 기록을 받지 못했을 때의 까닭, 끝나지 않은 기록을 받았을 때의 까닭 */
type Removal = [string, (room: StartRoom) => void, string, RegExp, string];
const REMOVALS: Removal[] = [
  [
    "내보냈다",
    (room) => say(room, { t: "kicked" }),
    "kicked",
    /공개하지 않고 나를 내보냈어요/,
    "방장이 끝나지 않은 게임을 두고 나를 내보냈어요.",
  ],
  [
    "나를 빼고 새 게임을 시작했다",
    (room) => say(room, { t: "full" }),
    "full",
    /공개하지 않고 나를 뺀 채 새 게임을 시작했어요/,
    LEFT_MIDWAY,
  ],
  [
    "다른 게임을 시작했다",
    (room) =>
      say(room, {
        t: "lobby",
        lobby: { ...(room.a.lobby as LobbyState), game: "hearts" },
      }),
    "rejected",
    /공개하지 않고 다른 게임을 시작했어요/,
    "방장이 끝나지 않은 게임을 두고 다른 게임을 시작했어요.",
  ],
];

describe.each(REMOVALS)("게임 중에 방장이 %s", (...removal) => {
  const [, remove, last, why, midway] = removal;

  it("기록을 받지 못했으면 검증 실패를 알리고 판을 끝낸다", async () => {
    const room = await openRoom();
    await room.start();
    const seen = hear(room.a);
    remove(room);
    await until(() => seen.includes(last));
    expect(seen).toEqual([
      { ok: false, reason: expect.stringMatching(why) },
      last,
    ]);
    expect(room.a.match?.current().phase).toBe("gameOver");
  });

  it("끝 기록을 받은 뒤면 그 기록을 확인한 결과를 먼저 알린다", async () => {
    const room = await openRoom();
    await room.start();
    const seen = hear(room.a);
    room.host.abandon();
    remove(room);
    await until(() => seen.includes(last));
    expect(seen).toEqual([{ ok: true }, last]);
  });

  describe.each([
    ["보기 전이면", false],
    ["본 뒤면", true],
  ])("끝나지 않은 기록의 결과를 %s", (_when, after) => {
    it("도중에 끝났다고 알린 뒤 검증 실패를 알린다", async () => {
      const room = await openRoom();
      await room.start();
      const seen = hear(room.a);
      sendRecordNow(room);
      if (after) await until(() => seen.length > 0);
      remove(room);
      await until(() => seen.includes(last));
      expect(seen).toEqual([
        { ok: true, midway: true },
        { ok: false, reason: midway },
        last,
      ]);
    });
  });
});

describe("끝나지 않은 기록을 받고 방에서 빠진 뒤", () => {
  /** 철수가 빠졌다는 말까지 들었다 */
  async function leftOut() {
    const room = await openRoom();
    await room.start();
    const seen = hear(room.a);
    sendRecordNow(room);
    say(room, { t: "full" });
    await until(() => seen.includes("full"));
    return { room, seen };
  }
  const failures = (seen: unknown[]) =>
    seen.filter((s) => (s as { ok?: boolean }).ok === false);

  it("자리가 없다는 말을 또 들어도 검증 실패는 한 번만 알린다", async () => {
    const { room, seen } = await leftOut();
    say(room, { t: "full" });
    await until(() => seen.filter((s) => s === "full").length === 2);
    expect(failures(seen)).toEqual([{ ok: false, reason: LEFT_MIDWAY }]);
  });

  it("한 판 더에 함께하면 검증 실패를 다시 알리지 않고, 새 게임은 확인하지 못했다고 한다", async () => {
    const { room, seen } = await leftOut();
    room.host.abandon();
    await room.host.rematch();
    await until(() => room.a.match !== null && room.a.gameNo === 2);
    room.host.abandon();
    await until(() => (seen.at(-1) as { ok?: boolean }).ok === true);
    expect(seen).toEqual([
      { ok: true, midway: true },
      { ok: false, reason: LEFT_MIDWAY },
      "full",
      { ok: true, unchecked: START_UNHEARD },
    ]);
  });
});

it("스스로 나가면 결과를 알리지 않는다", async () => {
  const room = await openRoom();
  await room.start();
  const seen = hear(room.a);
  room.a.leave();
  await until(() => room.host.lobby().seats[1]?.connected === false);
  expect(seen).toEqual([]);
});

it("끊긴 방장을 더 기다리지 않게 되면 내 화면에만 알린다", async () => {
  const room = await openRoom();
  const b = await room.join("b", "영희");
  await room.start();
  await until(() => b.match !== null);
  const heard: unknown[] = [];
  b.transport.onMessage((m, from) => {
    if (from === "a") heard.push((m as { t: string }).t);
  });
  const seen = hear(room.a);
  room.net.disconnect("host");
  await until(() => {
    room.clock.advance(1_000);
    return seen.length > 0;
  });
  expect(seen).toEqual([
    {
      ok: false,
      reason: "방장이 판 끝 기록을 공개하지 않고 나가 검증하지 못했어요.",
    },
  ]);
  // 뒤에 보낸 말이 닿았으면 앞서 보낸 것도 다 닿았다
  room.a.transport.send({ t: "뒤에 보낸 말" });
  await until(() => heard.includes("뒤에 보낸 말"));
  expect(heard).not.toContain("auditReport");
});

it("다시 이어진 방장이 화면을 주지 않아도 30초 뒤에는 받은 기록으로 확인한다", async () => {
  const room = await openRoom();
  await room.start();
  const send = room.host.transport.send.bind(room.host.transport);
  room.host.transport.send = (message, to) => {
    if ((message as HostMessage).t !== "snapshot") send(message, to);
  };
  const states: string[] = [];
  room.a.on("connection", (s) => states.push(s));
  room.net.disconnect("a");
  await until(() => states.includes("reconnecting"));
  room.net.reconnect("a");
  await until(() => states.at(-1) === "connected");
  room.host.abandon();
  const guest = room.a as unknown as { earlyEnd: unknown };
  await until(() => guest.earlyEnd !== null);
  room.clock.advance(29_999);
  expect(room.audits).toEqual([]);
  room.clock.advance(1);
  await until(() => room.audits.length > 0);
  expect(room.audits).toHaveLength(1);
});

it("그 30초 사이에 또 끊겼다 이어지면 끊긴 동안을 빼고 남은 시간만 더 기다린다", async () => {
  const room = await openRoom();
  await room.start();
  const send = room.host.transport.send.bind(room.host.transport);
  let ends = 0;
  room.host.transport.send = (message, to) => {
    if ((message as HostMessage).t === "audit") ends++;
    if ((message as HostMessage).t !== "snapshot") send(message, to);
  };
  const states: string[] = [];
  room.a.on("connection", (s) => states.push(s));
  const drop = async () => {
    room.net.disconnect("a");
    await until(() => states.at(-1) === "reconnecting");
  };
  const back = async () => {
    room.net.reconnect("a");
    await until(() => states.at(-1) === "connected");
  };
  await drop();
  await back();
  room.host.abandon();
  const guest = room.a as unknown as { earlyEnd: unknown };
  await until(() => guest.earlyEnd !== null);
  room.clock.advance(20_000);
  await drop();
  room.clock.advance(15_000);
  // 이어진 방장은 끝 기록을 다시 보낸다
  const first = guest.earlyEnd;
  await back();
  await until(() => ends === 2 && guest.earlyEnd !== first);
  room.clock.advance(9_999);
  expect(room.audits).toEqual([]);
  room.clock.advance(1);
  await until(() => room.audits.length > 0);
  expect(room.audits).toHaveLength(1);
});

it("시작하기 전에 내보내면 결과를 알리지 않는다", async () => {
  const room = await openRoom();
  const seen = hear(room.a);
  room.host.kick(1);
  await until(() => seen.length > 0);
  expect(seen).toEqual(["kicked"]);
});
