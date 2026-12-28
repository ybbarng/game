// @vitest-environment node
/** 하트 암호화방: 카드를 넘긴 참가자가 새로고침하는 사이 마지막 사람이 넘겨도 게임이 이어진다 */
import { describe, expect, it } from "vitest";

import { until } from "./fair-room-fixture";
import {
  allPicked,
  cards,
  inPlay,
  lastOf,
  matchOf,
  type Room,
  viewOf,
} from "./last-pass-fixture";

/** 둘째가 돌아와 넘긴 카드를 받고 판이 이어진다. 모두 한 번씩만 넘겼다 */
async function goesOn(room: Room) {
  room.comesBack(2);
  await inPlay(room.host, room.first, room.second);
  expect(cards(viewOf(room.second)?.received)).toEqual(
    cards(viewOf(room.first)?.myPass),
  );
  expect(room.passed().sort()).toEqual([0, 1, 2, 3]);
  expect(room.incidents).toEqual([]);
}

describe.each([
  ["다른 참가자", 1],
  ["방장", 0],
] as const)("마지막에 넘긴 사람이 %s", (_who, last) => {
  it("새로고침한 사람이 돌아오면 이어진다", async () => {
    const { room } = await allPicked(last);
    await goesOn(room);
  });

  it("그 사람도 새로고침하면 고른 카드가 그대로 남고, 이어진다", async () => {
    const { room, picked } = await allPicked(last);
    if (last === 0) room.hostReloads();
    else {
      room.first.leave();
      room.comesBack(1);
    }
    await until(
      () => (viewOf(lastOf(room, last))?.hand.length ?? 0) > 0,
      5_000,
    );
    expect(matchOf(lastOf(room, last))?.sending()).toEqual(picked);
    await goesOn(room);
    expect(cards(viewOf(lastOf(room, last))?.myPass)).toEqual(
      cards((picked as { cards: string[] }).cards),
    );
  });
});

it("그사이 방장도 새로고침해도 이어진다", async () => {
  const { room } = await allPicked(1);
  room.hostReloads();
  await goesOn(room);
});
