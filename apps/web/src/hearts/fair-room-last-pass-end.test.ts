// @vitest-environment node
/** 하트 암호화방: 넘긴 참가자가 새로고침해 마지막 넘기기가 기다리는 동안 게임을 끝낸다 */
import { expect, it } from "vitest";

import { until } from "./fair-room-fixture";
import { allPicked, type Room } from "./last-pass-fixture";

const abandon = (room: Room) => room.host.abandon();
const vote = async (room: Room) => {
  room.clock.advance(60_000);
  await until(() => room.first.lobby?.endVote !== undefined, 5_000);
  room.first.vote(true);
  room.host.vote(true);
};

it.each([
  ["방장이 넘기고 그만두면", 0, abandon],
  ["다른 참가자가 넘기고 방장이 그만두면", 1, abandon],
  ["다른 참가자가 넘기고 투표로 끝내면", 1, vote],
] as const)(
  "%s 기다리던 넘기기는 기록에 없고, 참가자의 확인도 문제없다",
  async (_how, last, end) => {
    const { room } = await allPicked(last);
    const results: unknown[] = [];
    room.first.on("audit", (r) => results.push(r));
    await end(room);
    await until(() => results.length > 0, 5_000);
    expect(results).toEqual([{ ok: true }]);
    expect(room.host.isOver()).toBe(true);
    expect(room.passed()).not.toContain(last);
    expect(room.incidents).toEqual([]);
  },
);
