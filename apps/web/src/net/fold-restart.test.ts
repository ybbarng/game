// @vitest-environment node
// 첫 판을 나누다 멈춘 뒤, 누가 문제를 만들었는지 확인하는 동안 다시 시작한다
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import {
  SEEDED_TABLES,
  type SeededRoom,
  type SeededTable,
} from "./dealing-room-fixture";
import { connected, dealing, playAgain, resultOf } from "./fold-start-fixture";
import { START_UNHEARD } from "./guest-room";

const [minhwatu, onecard] = SEEDED_TABLES as [SeededTable, SeededTable];
const CHECKING = {
  seat: null,
  reason: "누가 했는지 확인하는 중",
  pending: true,
};
const FOUND = { seat: 2, reason: "섞기 증명이 맞지 않아요." };

interface Finds {
  fair: { coordinator: { incident(notice: object): void } };
}
const finds = (device: unknown, notice: object) =>
  (device as Finds).fair.coordinator.incident(notice);

/** 방장 기기는 문제를 찾아 멈췄고, 첫째 참가자 기기는 누가 했는지 아직 확인하는 방 */
async function stoppedWhileChecking(): Promise<SeededRoom> {
  const { room, result } = await dealing(minhwatu);
  finds(room.guests[0], CHECKING);
  await until(() => room.incidents.some((i) => !i.own), "방장이 들음");
  finds(room.host, FOUND);
  expect(await result).toBe("첫 판을 나누다 멈췄어요.");
  return room;
}

it("다른 기기가 확인하는 중이면, 마친 뒤에 접고 다시 시작한다", async () => {
  const room = await stoppedWhileChecking();
  const again = room.host.start();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(room.host.gameNo).toBe(1);

  finds(room.guests[0], FOUND);
  await again;
  // 찾은 기기는 접은 게임의 결과로 알린다
  expect(room.audits).toEqual([{ ok: false, reason: FOUND.reason }]);
  expect(await playAgain(room, 2)).toEqual([
    { ok: true, unchecked: START_UNHEARD },
    { ok: true, unchecked: START_UNHEARD },
  ]);
});

it("확인을 기다리는 사이 친구가 모두 나가면 컴퓨터하고만 시작하지 않는다", async () => {
  const room = await stoppedWhileChecking();
  const again = resultOf(room.host.start());
  room.guests[1]?.leave();
  await until(() => connected(room, 2) === false, "손님1이 나감");
  room.guests[0]?.leave();
  expect(await again).toBe("손님1이 나가 게임을 시작하지 못했어요.");
  expect([room.host.told, room.host.match]).toEqual([false, null]);
});

it("다시 시작할 때 친구가 잠깐 끊겨 있으면 돌아오기를 기다려 함께 시작한다", async () => {
  const { room, result } = await dealing(minhwatu);
  finds(room.host, FOUND);
  await result;
  for (const id of ["g0", "g1"]) room.net.disconnect(id);
  await until(
    () => [1, 2].every((seat) => connected(room, seat) === false),
    "끊김",
  );
  const again = resultOf(room.host.start());
  await until(() => room.host.gameNo === 2, "접음");
  for (const id of ["g0", "g1"]) room.net.reconnect(id);
  expect(await again).toBe("시작");
  expect(room.host.lobby().seats.map((s) => s.kind)).toEqual([
    "host",
    "guest",
    "guest",
  ]);
});

it("문제를 찾지 않았는데 첫 판을 나누지 못했으면 멈췄다고 알린다", async () => {
  const room = await onecard.open(1);
  const host = room.host as unknown as {
    createFairHost(...args: unknown[]): {
      host: { presetDeal(): Promise<null> };
    };
  };
  const create = host.createFairHost.bind(host);
  host.createFairHost = (...args) => {
    const fair = create(...args);
    fair.host.presetDeal = async () => null;
    return fair;
  };
  expect(await resultOf(room.host.start())).toBe("첫 판을 나누다 멈췄어요.");
});
