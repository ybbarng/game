// @vitest-environment node
// 접은 게임에서 빠진 사람의 이름은 내 기기도 그 사람이 끊긴 것을 봤을 때만 남는다
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { SEEDED_TABLES, type SeededTable } from "./dealing-room-fixture";
import { dealsAgain, dropsOut, foldsOf, TWICE } from "./fold-count-fixture";
import { dealing } from "./fold-start-fixture";

const [minhwatu] = SEEDED_TABLES as [SeededTable];

it("내 기기는 끊긴 것을 보지 못한 사람의 이름을 남기지 않는다", async () => {
  const { room, result } = await dealing(minhwatu);
  room.net.keepUnlinked("g0", "g1");
  await dropsOut(room, result);
  room.net.link("g0", "g1");
  await dropsOut(room, (await dealsAgain(room)).result);
  const [mine] = await foldsOf(room);
  expect(mine).toBe(`${TWICE} 손님1이 1번 빠졌어요.`);
});

it("내가 모두와 끊겼던 게임은 빠진 사람의 이름을 남기지 않는다", async () => {
  const { room, result } = await dealing(minhwatu);
  await dropsOut(room, result, { meToo: true });
  await dropsOut(room, (await dealsAgain(room)).result);
  const [mine] = await foldsOf(room);
  expect(mine).toBe(`${TWICE} 손님1이 1번 빠졌어요.`);
});

it("방장이 내보낸 사람은 빠진 사람으로 세지 않고, 새로고침한 방장은 센다", async () => {
  const { room, result } = await dealing(minhwatu);
  room.host.kick(2);
  await result;
  await until(() => room.guests[0]?.gameNo === 2, "접은 것을 들음");
  await dealsAgain(room);
  await room.reloadHost();
  const [mine] = await foldsOf(room, 1);
  expect(mine).toBe(`${TWICE} 방장이 1번 빠졌어요.`);
});
