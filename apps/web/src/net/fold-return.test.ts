// @vitest-environment node
// 첫 판을 나누다 접은 게임에 있던 사람이 돌아오면 새 게임에 함께한다
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import {
  SEEDED_TABLES,
  type SeededRoom,
  type SeededTable,
} from "./dealing-room-fixture";
import { connected, dealing, playAgain } from "./fold-start-fixture";
import { FOLDED_TEXTS } from "./folded-start";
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
  expect(await result).toBe(FOLDED_TEXTS.lost);

  room.net.reconnect("g1");
  await until(() => connected(room, 2) === true, "돌아옴");
  expect(await playAgain(room, 2)).toEqual([{ ok: true }, { ok: true }]);
  expect(room.incidents).toEqual([]);
});

it("나누다 방장이 새로고침하면 접고, 돌아온 사람들과 새로 시작한다", async () => {
  const { room } = await dealing(minhwatu);
  const host = await room.reloadHost();
  await until(() => host.lobby().seats.every((s) => s.connected), "돌아옴");
  expect([host.told, host.lobby().folded]).toEqual([false, "reloaded"]);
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

it("접은 게임을 모르는 예전 화면의 참가자는 방장을 짚지 않고 자리를 비우며, 새로고침하면 다시 앉는다", async () => {
  const { room, result } = await dealing(minhwatu);
  const { guests } = room.host as unknown as {
    guests: Map<number, { folds?: boolean }>;
  };
  for (const guest of guests.values()) guest.folds = false;
  let full = 0;
  room.guests[0]?.on("full", () => {
    full += 1;
  });
  room.guests[1]?.leave();
  await result;
  await until(() => full > 0, "자리가 빔");
  expect([
    room.host.lobby().seats[1]?.kind,
    room.audits,
    room.incidents,
  ]).toEqual(["bot", [], []]);

  await reloadsAndSits(room);
  expect(await playAgain(room, 1)).toEqual([{ ok: true }]);
  expect(room.incidents).toEqual([]);
});
