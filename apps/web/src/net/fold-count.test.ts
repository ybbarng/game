// @vitest-environment node
// 첫 판을 나누다 되풀이해 접으면, 참가자가 센 횟수가 게임의 결과에 남는다
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import {
  SEEDED_TABLES,
  type SeededRoom,
  type SeededTable,
} from "./dealing-room-fixture";
import { connected, dealing, playAgain, resultOf } from "./fold-start-fixture";
import { reloadTrickGuest } from "./trick-room-fixture";

const [minhwatu] = SEEDED_TABLES as [SeededTable];

const TWICE = "이 게임 전에 2번 시작하지 못했어요.";

/** 다시 시작해 첫 판을 나누는 중이다. 접으면 풀리는 약속을 준다 */
async function dealsAgain({ host }: SeededRoom) {
  const result = resultOf(host.start());
  await until(() => host.fair !== null, "다시 나누는 중");
  return { result };
}

/** 둘째 참가자가 끊긴 채 60초가 지나 접고, 돌아온다 */
async function dropsOut(room: SeededRoom, result: Promise<string>) {
  room.net.disconnect("g1");
  await until(() => connected(room, 2) === false, "끊김");
  room.clock.advance(60_000);
  await result;
  room.net.reconnect("g1");
  await until(() => connected(room, 2) === true, "돌아옴");
  await until(
    () => room.guests.every((g) => g.gameNo === room.host.gameNo),
    "접은 것을 들음",
  );
}

/** 게임을 하고, 첫째 참가자의 결과에 남은 횟수를 준다 */
async function foldsOf(
  room: SeededRoom,
  guests = 2,
  begin?: () => Promise<unknown>,
) {
  let folds: string | undefined;
  room.guests[0]?.on("audit", (result) => {
    folds = result.folds;
  });
  await playAgain(room, guests, begin);
  return folds;
}

/** 둘째 참가자가 두 번 끊겨 두 번 접은 방 */
async function foldedTwice() {
  const { room, result } = await dealing(minhwatu);
  await dropsOut(room, result);
  await dropsOut(room, (await dealsAgain(room)).result);
  return room;
}

it("한 번 접으면 결과에 남기지 않는다", async () => {
  const { room, result } = await dealing(minhwatu);
  await dropsOut(room, result);
  expect(await foldsOf(room)).toBeUndefined();
});

it("두 번 접으면 횟수와 빠진 사람을 남기고, 그 게임을 마치면 새로 센다", async () => {
  const room = await foldedTwice();
  expect(await foldsOf(room)).toBe(`${TWICE} 빠진 사람은 손님1님 2번이에요.`);
  expect(await foldsOf(room, 2, () => room.host.rematch())).toBeUndefined();
});

it("내 기기는 끊긴 것을 보지 못한 사람의 이름을 남기지 않는다", async () => {
  const { room, result } = await dealing(minhwatu);
  room.net.keepUnlinked("g0", "g1");
  await dropsOut(room, result);
  room.net.link("g0", "g1");
  await dropsOut(room, (await dealsAgain(room)).result);
  expect(await foldsOf(room)).toBe(`${TWICE} 빠진 사람은 손님1님 1번이에요.`);
});

it("방장이 내보낸 사람은 빠진 사람으로 세지 않고, 새로고침한 방장은 센다", async () => {
  const { room, result } = await dealing(minhwatu);
  room.host.kick(2);
  await result;
  await until(() => room.guests[0]?.gameNo === 2, "접은 것을 들음");
  await dealsAgain(room);
  await room.reloadHost();
  expect(await foldsOf(room, 1)).toBe(`${TWICE} 빠진 사람은 방장 1번이에요.`);
});

it("새로고침한 참가자도 이어서 센다", async () => {
  const room = await foldedTwice();
  const fresh = reloadTrickGuest(minhwatu as never, room);
  fresh.on("audit", (verdict) => room.audits.push(verdict));
  await until(() => fresh.lobby !== null, "다시 앉음");
  // 마지막에 접은 게임은 끊긴 것을 봤는지 새로고침하며 잊었다
  expect(await foldsOf(room)).toBe(`${TWICE} 빠진 사람은 손님1님 1번이에요.`);
});
