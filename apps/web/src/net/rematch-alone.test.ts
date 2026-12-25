// @vitest-environment node
// 함께하던 친구가 모두 빠진 채 시작하면 컴퓨터하고만 시작하지 않고 멈춘다
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import {
  SEEDED_TABLES,
  type SeededRoom,
  type SeededTable,
} from "./dealing-room-fixture";
import { connected, resultOf } from "./fold-start-fixture";
import { recommitted } from "./start-rematch-fixture";
import { openRoom } from "./start-room-fixture";

const [minhwatu] = SEEDED_TABLES as [SeededTable];
const NOT_BACK = "친구가 모두 돌아오지 않아 게임을 시작하지 못했어요.";

const kinds = ({ host }: SeededRoom) => host.lobby().seats.map((s) => s.kind);

const bothSeats = (room: SeededRoom, here: boolean) =>
  until(
    () => [1, 2].every((seat) => connected(room, seat) === here),
    here ? "돌아옴" : "끊김",
  );

/** 두 친구와 한 게임을 마친 방 */
async function finished(): Promise<SeededRoom> {
  const room = await minhwatu.open(2);
  await room.host.start();
  await until(() => room.guests.every((g) => g.match !== null), "첫 화면");
  room.host.abandon();
  await until(() => room.audits.length === 2, "첫 게임 검증");
  return room;
}

/** 두 친구가 끊긴 채 한 판 더를 눌러 30초 뒤에 멈춘 방 */
async function stopped(): Promise<SeededRoom> {
  const room = await finished();
  for (const id of ["g0", "g1"]) room.net.disconnect(id);
  await bothSeats(room, false);
  const again = resultOf(room.host.rematch());
  await until(() => room.host.gameNo === 2, "준비");
  room.clock.advance(31_000);
  expect(await again).toBe(NOT_BACK);
  return room;
}

it("친구가 모두 돌아오지 않으면 멈추고, 돌아온 뒤에 함께 시작한다", async () => {
  const room = await stopped();
  expect([room.host.told, room.host.match]).toEqual([false, null]);
  for (const id of ["g0", "g1"]) room.net.reconnect(id);
  await bothSeats(room, true);
  expect(await resultOf(room.host.rematch())).toBe("시작");
  expect(kinds(room)).toEqual(["host", "guest", "guest"]);
});

it("끊긴 지 오래된 친구만 있으면 바로 멈추고, 모두 내보내면 컴퓨터하고만 시작한다", async () => {
  const room = await finished();
  for (const id of ["g0", "g1"]) room.net.disconnect(id);
  await bothSeats(room, false);
  room.clock.advance(31_000);
  expect(await resultOf(room.host.rematch())).toBe(NOT_BACK);
  expect(kinds(room)).toEqual(["host", "guest", "guest"]);
  room.host.kick(1);
  room.host.kick(2);
  expect(await resultOf(room.host.rematch())).toBe("시작");
  expect(kinds(room)).toEqual(["host", "bot", "bot"]);
});

it("멈춘 방장이 새로고침해도 친구가 돌아오면 함께 시작한다", async () => {
  const room = await stopped();
  const host = await room.reloadHost();
  expect(host.foldedNotice).toEqual({ why: "lost", all: true, name: null });
  for (const id of ["g0", "g1"]) room.net.reconnect(id);
  await bothSeats(room, true);
  expect(await resultOf(host.start())).toBe("시작");
  expect(kinds(room)).toEqual(["host", "guest", "guest"]);
});

it("친구가 모두 스스로 나갔으면 한 번 멈추고, 다시 누르면 컴퓨터하고만 시작한다", async () => {
  const room = await finished();
  for (const guest of room.guests) guest.leave();
  await bothSeats(room, false);
  expect(await resultOf(room.host.rematch())).toBe(
    "친구가 모두 나가 게임을 시작하지 못했어요.",
  );
  expect(await resultOf(room.host.rematch())).toBe("시작");
  expect(kinds(room)).toEqual(["host", "bot", "bot"]);
});

it("한 명이라도 돌아오면 그 친구와 시작한다", async () => {
  const room = await finished();
  room.net.disconnect("g1");
  await until(() => connected(room, 2) === false, "끊김");
  const again = resultOf(room.host.rematch());
  await until(
    () => room.host.gameNo === 2 && recommitted(room.host, 1),
    "남은 친구의 새 약속",
  );
  room.clock.advance(31_000);
  expect(await again).toBe("시작");
  expect(kinds(room)).toEqual(["host", "guest", "bot"]);
});

it("처음부터 컴퓨터하고만 하던 방은 한 판 더도 그대로 시작한다", async () => {
  const room = await minhwatu.open(0);
  await room.host.start();
  room.host.abandon();
  expect(await resultOf(room.host.rematch())).toBe("시작");
});

it("대기실에서 처음 시작을 알리는 순간 친구가 모두 끊겨도 멈춘다", async () => {
  const room = await minhwatu.open(2);
  const { transport } = room.host as unknown as {
    transport: { send(message: { t?: string }, to?: string): void };
  };
  const send = transport.send.bind(transport);
  let cut = false;
  transport.send = (message, to) => {
    if (message.t === "started" && !cut) {
      cut = true;
      for (const id of ["g0", "g1"]) room.net.disconnect(id);
    }
    send(message, to);
  };
  const starting = resultOf(room.host.start());
  await until(() => cut, "시작을 알림");
  await bothSeats(room, false);
  room.clock.advance(9_000);
  expect(await starting).toBe(NOT_BACK);
  expect(kinds(room)).toEqual(["host", "guest", "guest"]);
});

it("암호화방이 아닌 방도 친구가 돌아오지 않으면 멈추고, 돌아온 뒤에 함께 시작한다", async () => {
  const room = await openRoom();
  await room.start();
  await room.end();
  const seat = () => room.host.lobby().seats[1];
  room.net.disconnect("a");
  await until(() => seat()?.connected === false, "끊김");
  room.clock.advance(31_000);
  expect(await resultOf(room.host.rematch())).toBe(
    "철수가 돌아오지 않아 게임을 시작하지 못했어요.",
  );
  room.net.reconnect("a");
  await until(() => seat()?.connected === true, "돌아옴");
  expect(await resultOf(room.host.rematch())).toBe("시작");
  expect(seat()?.kind).toBe("guest");
  await until(() => room.a.gameNo === 2 && room.a.match !== null, "새 게임");
  room.host.abandon();
  await until(() => room.audits.length === 2, "새 게임 검증");
  expect(room.audits).toEqual([{ ok: true }, { ok: true }]);
});
