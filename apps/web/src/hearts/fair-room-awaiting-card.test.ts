// @vitest-environment node
/** 하트 암호화방: 모두 넘겼지만 나에게 넘긴 사람의 기기가 받을 카드를 아직 열어 주지 못했다 */
import { expect, it } from "vitest";

import { until } from "./fair-room-fixture";
import {
  cards,
  dealt,
  inPlay,
  pass,
  pickOf,
  secondPassed,
  viewOf,
} from "./last-pass-fixture";

it.each(["그대로 있어도", "새로고침해도"])(
  "방장이 %s 넘긴 카드와 보던 손패가 남아 있고, 이어진다",
  async (how) => {
    const room = await dealt(3);
    for (const guest of room.guests) pass(guest);
    await until(() => room.passed().length === 3);
    // 방장에게 넘긴 셋째가 끊긴 것을 방장은 아직 모른다
    room.net.disconnect("g2", "none");
    const before = viewOf(room.host);
    const picked = pickOf(room.host);
    pass(room.host);
    await until(() => room.passed().includes(0));
    await room.idle();
    if (how === "새로고침해도") room.hostReloads();
    expect(room.host.match?.sending()).toEqual(picked);
    expect(room.host.match?.showing()).toEqual(before);

    room.net.reconnect("g2");
    await inPlay(room.host, ...room.guests);
    expect(room.host.match?.sending()).toBeNull();
    expect(cards(viewOf(room.host)?.received)).toEqual(
      cards(viewOf(room.guests[2])?.myPass),
    );
    expect(room.incidents).toEqual([]);
  },
);

it("오래 열리지 않으면 누구 기기를 기다리는지 알리고, 아무도 의심하지 않는다", async () => {
  const room = await secondPassed();
  pass(room.host);
  // 방장이 끊긴 것을 알아채기 전에 첫째가 넘긴다
  room.net.disconnect("g1", "none");
  pass(room.first);
  await inPlay(room.host, room.first);
  room.second.leave();
  room.comesBack(2);
  const waits = () =>
    (
      room.second.fair as unknown as {
        coordinator: { waitingFor(): number[] };
      } | null
    )?.coordinator.waitingFor() ?? [];
  await until(() => waits().length > 0, 5_000);
  const shown: number[][] = [];
  room.second.fair?.coordinator.keyWait?.onChange((d) => shown.push(d));
  // 5초마다 세 번 다시 청하고 그다음에 알린다
  for (let i = 0; i < 4; i++) {
    expect(shown).toEqual([]);
    room.clock.advance(5_000);
    await room.idle();
  }
  expect(shown).toEqual([[1]]);
  expect(room.incidents).toEqual([]);
});
