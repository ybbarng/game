// @vitest-environment node
// 한 판 더의 첫 판을 나누다 접어도 처음 시작과 같은 길로 다시 시작한다
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { SEEDED_TABLES, type SeededTable } from "./dealing-room-fixture";
import { connected, dealingAgain, playAgain } from "./fold-start-fixture";

const [minhwatu] = SEEDED_TABLES as [SeededTable];

it("한 명이 나가 접으면 「한 판 더」로 다시 시작한다", async () => {
  const { room, result } = await dealingAgain(minhwatu);
  room.guests[1]?.leave();
  expect(await result).toBe("손님1이 나가 게임을 시작하지 못했어요.");
  expect(await playAgain(room, 1, () => room.host.rematch())).toEqual([
    { ok: true },
  ]);
  expect(room.incidents).toEqual([]);
});

it("60초 동안 돌아오지 않아 접은 뒤 돌아온 사람도 다시 시작한 게임에 함께한다", async () => {
  const { room, result } = await dealingAgain(minhwatu);
  room.net.disconnect("g1");
  await until(() => connected(room, 2) === false, "끊김");
  room.clock.advance(60_000);
  expect(await result).toBe("손님1이 돌아오지 않아 게임을 시작하지 못했어요.");
  room.net.reconnect("g1");
  await until(() => connected(room, 2) === true, "돌아옴");
  expect(await playAgain(room, 2, () => room.host.rematch())).toEqual([
    { ok: true },
    { ok: true },
  ]);
  expect(room.incidents).toEqual([]);
});

it("방장이 새로고침해 접으면 돌아온 사람들과 대기실에서 다시 시작한다", async () => {
  const { room } = await dealingAgain(minhwatu);
  const host = await room.reloadHost();
  expect([host.told, host.foldedNotice?.why]).toEqual([false, "reloaded"]);
  expect(await playAgain(room, 2)).toEqual([{ ok: true }, { ok: true }]);
  expect(room.incidents).toEqual([]);
});
