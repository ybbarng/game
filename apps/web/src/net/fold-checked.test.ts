// @vitest-environment node
// 첫 판을 나누다 찾은 문제를 누가 만들었는지 확인하는 동안에는, 한 명이 빠져도 확인을 마친 뒤에 접는다
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import {
  SEEDED_TABLES,
  type SeededRoom,
  type SeededTable,
} from "./dealing-room-fixture";
import { connected, dealing, playAgain } from "./fold-start-fixture";
import { CHECK_WAIT_MS } from "./host-room";

const [minhwatu] = SEEDED_TABLES as [SeededTable];
const CHECKING = {
  seat: null,
  reason: "누가 했는지 확인하는 중",
  pending: true,
};
const FOUND = { seat: 2, reason: "섞기 증명이 맞지 않아요." };

interface Finds {
  fair: { coordinator: { incident(notice: object): void } };
}
/** 방장 기기가 찾았다 */
const hostFinds = ({ host }: SeededRoom, notice: object) =>
  (host as unknown as Finds).fair.coordinator.incident(notice);
/** 첫째 참가자 기기가 찾았다 */
const guestFinds = ({ guests }: SeededRoom, notice: object) =>
  (guests[0] as unknown as Finds).fair.coordinator.incident(notice);

/** 첫째 참가자가 들은, 방장 기기가 찾은 문제 */
const heard = ({ incidents }: SeededRoom) =>
  incidents.filter((i) => i.reporter === 0 && !i.own).map((i) => i.seat);

it("방장 기기가 확인하는 중에 한 명이 나가면, 확인한 이름을 알린 뒤에 접는다", async () => {
  const { room, result } = await dealing(minhwatu);
  hostFinds(room, CHECKING);
  room.guests[1]?.leave();
  await until(() => room.host.lobby().seats[2]?.connected === false, "나감");
  expect(room.host.told).toBe(true);

  hostFinds(room, FOUND);
  expect(await result).toBe("손님1이 나가 게임을 시작하지 못했어요.");
  await until(() => room.guests[0]?.foldedNotice !== null, "대기실");
  expect(heard(room).at(-1)).toBe(2);
  expect((await playAgain(room, 1))[0]).toMatchObject({ ok: true });
});

it("참가자 기기가 확인하는 중에도 기다렸다 접는다", async () => {
  const { room, result } = await dealing(minhwatu);
  guestFinds(room, CHECKING);
  await until(() => room.incidents.some((i) => !i.own), "방장이 들음");
  room.host.kick(2);
  expect(room.host.told).toBe(true);

  guestFinds(room, FOUND);
  expect(await result).toBe("손님1을 내보내 게임을 시작하지 못했어요.");
  expect(room.incidents.filter((i) => !i.own).at(-1)?.seat).toBe(2);
});

it("두 기기가 확인하는 중이면 둘 다 마친 뒤에 접는다", async () => {
  const { room, result } = await dealing(minhwatu);
  guestFinds(room, CHECKING);
  await until(() => room.incidents.some((i) => !i.own), "방장이 들음");
  hostFinds(room, CHECKING);
  room.host.kick(2);
  hostFinds(room, FOUND);
  expect(room.host.told).toBe(true);

  guestFinds(room, FOUND);
  expect(await result).toBe("손님1을 내보내 게임을 시작하지 못했어요.");
});

it("끊긴 사람을 60초 기다린 때에도 확인하는 중이면, 마친 뒤에 접는다", async () => {
  const { room, result } = await dealing(minhwatu);
  room.net.disconnect("g1");
  await until(() => connected(room, 2) === false, "끊김");
  room.clock.advance(30_000);
  hostFinds(room, CHECKING);
  room.clock.advance(30_000);
  expect(room.host.told).toBe(true);

  hostFinds(room, FOUND);
  expect(await result).toBe("손님1이 돌아오지 않아 게임을 시작하지 못했어요.");
});

it("확인하던 사람까지 나가도 한 번만 접는다", async () => {
  const { room, result } = await dealing(minhwatu);
  guestFinds(room, CHECKING);
  await until(() => room.incidents.some((i) => !i.own), "방장이 들음");
  room.host.kick(2);
  room.guests[0]?.leave();
  expect(await result).toBe("손님1을 내보내 게임을 시작하지 못했어요.");
  expect([room.host.gameNo, room.host.foldedNotice?.seat]).toEqual([2, 2]);
});

it("확인을 마쳤다는 말이 오지 않으면 정한 시간까지만 기다린다", async () => {
  const { room, result } = await dealing(minhwatu);
  guestFinds(room, CHECKING);
  await until(() => room.incidents.some((i) => !i.own), "방장이 들음");
  room.host.kick(2);
  room.clock.advance(CHECK_WAIT_MS - 1);
  expect(room.host.told).toBe(true);
  room.clock.advance(1);
  expect(await result).toBe("손님1을 내보내 게임을 시작하지 못했어요.");
});

it("앞 게임을 확인하는 중이라는 알림은 기다리지 않고 바로 접는다", async () => {
  const { room, result } = await dealing(minhwatu);
  const heardByHost: object[] = [];
  room.host.onIncident((notice) => heardByHost.push(notice));
  const [guest] = room.guests;
  guest?.transport.send(
    {
      t: "incident",
      reporter: guest.seat,
      ...CHECKING,
      gameNo: room.host.gameNo - 1,
    },
    "host",
  );
  await until(() => heardByHost.length > 0, "방장이 들음");
  room.host.kick(2);
  expect(await result).toBe("손님1을 내보내 게임을 시작하지 못했어요.");
});

it("방장 기기가 확인하는 동안은 시작하는 중이고, 마치면 멈춘다", async () => {
  const { room, result } = await dealing(minhwatu);
  hostFinds(room, CHECKING);
  let ended = false;
  void result.then(() => {
    ended = true;
  });
  await until(() => heard(room).length > 0, "참가자가 들음");
  expect(ended).toBe(false);
  hostFinds(room, FOUND);
  expect(await result).toBe("첫 판을 나누다 멈췄어요.");
});
