// @vitest-environment node
// 첫 판을 나누다 접은 게임에 있던 사람이 돌아오면 새 게임에 함께한다
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import {
  SEEDED_TABLES,
  type SeededRoom,
  type SeededTable,
} from "./dealing-room-fixture";
import { connected, dealing, playAgain, resultOf } from "./fold-start-fixture";
import { slowWelcome } from "./slow-welcome-fixture";
import { reloadTrickGuest } from "./trick-room-fixture";

const [minhwatu] = SEEDED_TABLES as [SeededTable];

/** 첫째 참가자가 새로고침해 대기실에 다시 앉는다 */
async function reloadsAndSits(room: SeededRoom) {
  const fresh = reloadTrickGuest(minhwatu as never, room);
  fresh.on("audit", (verdict) => room.audits.push(verdict));
  await until(() => fresh.lobby !== null, "다시 앉음");
}

it("나누다 끊긴 사람을 60초 기다려 접고, 그 뒤 돌아와도 새 게임에 함께한다", async () => {
  const { room, result } = await dealing(minhwatu);
  room.net.disconnect("g1");
  await until(() => connected(room, 2) === false, "끊김");
  room.clock.advance(59_999);
  expect(room.host.told).toBe(true);
  room.clock.advance(1);
  expect(await result).toBe("손님1이 돌아오지 않아 게임을 시작하지 못했어요.");

  room.net.reconnect("g1");
  await until(() => connected(room, 2) === true, "돌아옴");
  expect(await playAgain(room, 2)).toEqual([{ ok: true }, { ok: true }]);
  expect(room.incidents).toEqual([]);
});

it("두 번 접은 뒤 돌아온 사람은 나중에 빠진 사람의 이름을 다른 이름으로 알지 않는다", async () => {
  const { room, result } = await dealing(minhwatu);
  room.net.disconnect("g1");
  await until(() => connected(room, 2) === false, "끊김");
  room.clock.advance(60_000);
  await result;

  // 남은 한 명과 다시 시작해, 나누다 그 사람도 내보낸다
  const again = resultOf(room.host.start());
  await until(() => room.host.fair !== null, "다시 나누는 중");
  room.host.kick(1);
  expect(await again).toBe("손님0을 내보내 게임을 시작하지 못했어요.");

  const back = room.guests[1];
  room.net.reconnect("g1");
  await until(() => back?.foldedNotice?.why === "kicked", "돌아옴");
  expect(back?.foldedNotice).toEqual({ why: "kicked", seat: 1, name: null });
});

it("나누다 방장이 새로고침하면 접고, 아무도 돌아오기 전에 시작해도 모두 함께한다", async () => {
  const { room } = await dealing(minhwatu);
  const host = await room.reloadHost();
  expect([
    host.told,
    host.lobby().folded,
    host.lobby().seats.map((s) => s.connected),
  ]).toEqual([false, { why: "reloaded" }, [true, false, false]]);
  expect(await playAgain(room, 2)).toEqual([{ ok: true }, { ok: true }]);
  expect(room.incidents).toEqual([]);
});

it("접힌 뒤 새로고침한 참가자도 새 게임을 끝까지 확인한다", async () => {
  const { room, result } = await dealing(minhwatu);
  room.guests[1]?.leave();
  await result;
  await reloadsAndSits(room);
  expect(await playAgain(room, 1)).toEqual([{ ok: true }]);
  expect(room.incidents).toEqual([]);
});

it("나간 사람이 돌아오다 다시 끊기면 빈자리로 두고, 그 뒤 돌아오면 앉힌다", async () => {
  const { room, result } = await dealing(minhwatu);
  room.guests[0]?.leave();
  await result;
  const { asked, sign } = slowWelcome(room.host);
  reloadTrickGuest(minhwatu as never, room);
  await until(asked, "다시 청함");
  room.net.disconnect("g0-reloaded");
  expect(room.host.lobby().seats[1]?.kind).toBe("bot");
  sign();
  room.net.reconnect("g0-reloaded");
  await until(() => connected(room, 1) === true, "돌아옴");
  await until(() => room.guests[0]?.lobby?.seats[1]?.kind === "guest", "앉음");
  expect(room.incidents).toEqual([]);
});

/** 접은 게임을 모르는 예전 화면의 참가자. 자리가 없다는 알림을 몇 번 들었는지 준다 */
function oldScreen({ host, guests: [guest] }: SeededRoom) {
  const { guests } = host as unknown as {
    guests: Map<number, { folds?: boolean }>;
  };
  for (const seated of guests.values()) seated.folds = false;
  const { transport } = guest as unknown as {
    transport: { send(message: object, to?: string): void };
  };
  const send = transport.send.bind(transport);
  transport.send = (message, to) => {
    const { folds: _, ...old } = message as { folds?: true };
    send(old, to);
  };
  let full = 0;
  guest?.on("full", () => {
    full += 1;
  });
  return () => full;
}

it("접은 게임을 모르는 예전 화면의 참가자는 방장을 짚지 않고 자리를 비우며, 새로고침하면 다시 앉는다", async () => {
  const { room, result } = await dealing(minhwatu);
  const full = oldScreen(room);
  room.guests[1]?.leave();
  await result;
  await until(() => full() > 0, "자리가 빔");
  expect([
    room.host.lobby().seats[1]?.kind,
    room.audits,
    room.incidents,
  ]).toEqual(["bot", [], []]);

  await reloadsAndSits(room);
  expect(await playAgain(room, 1)).toEqual([{ ok: true }]);
  expect(room.incidents).toEqual([]);
});

it("방장이 새로고침해 접으면 예전 화면의 참가자는 첫 답으로 환영을 받고 자리가 없다는 것을 듣는다", async () => {
  const { room } = await dealing(minhwatu);
  const full = oldScreen(room);
  const host = await room.reloadHost();
  const { transport } = host as unknown as {
    transport: { send(message: { t: string }, to?: string): void };
  };
  const send = transport.send.bind(transport);
  const heard: string[] = [];
  transport.send = (message, to) => {
    if (to === "g0") heard.push(message.t);
    send(message, to);
  };
  await until(() => full() > 0, "자리가 빔");
  expect(heard.slice(0, 2)).toEqual(["welcome", "full"]);
  expect([room.audits, room.incidents]).toEqual([[], []]);
});
