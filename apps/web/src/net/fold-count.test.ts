// @vitest-environment node
// 첫 판을 나누다 되풀이해 접으면, 참가자가 센 횟수가 게임의 결과에 남는다
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { SEEDED_TABLES, type SeededTable } from "./dealing-room-fixture";
import { dropsOut, foldedTwice, foldsOf, TWICE } from "./fold-count-fixture";
import { dealing } from "./fold-start-fixture";
import { reloadTrickGuest } from "./trick-room-fixture";

const [minhwatu] = SEEDED_TABLES as [SeededTable];

it("한 번 접으면 결과에 남기지 않는다", async () => {
  const { room, result } = await dealing(minhwatu);
  await dropsOut(room, result);
  expect(await foldsOf(room)).toEqual([undefined, undefined]);
});

it("두 번 접으면 횟수와 빠진 사람을 남기고, 그 게임을 마치면 새로 센다", async () => {
  const room = await foldedTwice(minhwatu);
  expect(await foldsOf(room)).toEqual([
    `${TWICE} 손님1이 2번 빠졌어요.`,
    `${TWICE} 내가 2번 빠졌어요.`,
  ]);
  expect(await foldsOf(room, 2, () => room.host.rematch())).toEqual([
    undefined,
    undefined,
  ]);
});

it("새로고침한 참가자도 이어서 센다", async () => {
  const room = await foldedTwice(minhwatu);
  const fresh = reloadTrickGuest(minhwatu as never, room);
  fresh.on("audit", (verdict) => room.audits.push(verdict));
  await until(() => fresh.lobby !== null, "다시 앉음");
  // 마지막에 접은 게임은 끊긴 것을 봤는지 새로고침하며 잊었다
  const [mine] = await foldsOf(room);
  expect(mine).toBe(`${TWICE} 손님1이 1번 빠졌어요.`);
});
