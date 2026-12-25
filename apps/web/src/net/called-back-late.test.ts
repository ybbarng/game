// @vitest-environment node
// 부른 말에 제때 답하지 못한 친구는 그다음에 3초까지만 기다린다. 제때 답하면 다시 30초까지 기다린다
import { describe, expect, it, vi } from "vitest";

import {
  type Guest,
  hearsFull,
  holdMessages,
  seatKinds,
  startedWithout,
} from "./called-back-fixture";
import { resultOf } from "./fold-start-fixture";
import { inside, type StartRoom, until } from "./start-room-fixture";

/** 부른 영희의 입장 요청이나 새 약속이 제때 닿지 않아, 기다리는 시간이 지나 시작했다. 늦은 말은 그 뒤에 닿는다 */
async function calledTooLate(kind: "join" | "recommit") {
  const { room, late, reveal } = await startedWithout(false);
  reveal.send();
  await room.end();
  const full = hearsFull(late);
  const held = holdMessages(late, kind);
  const again = resultOf(room.host.rematch());
  await until(held.asked);
  room.clock.advance(31_000);
  expect(await again).toBe("시작");
  expect(seatKinds(room)[2]).toBe("bot");
  held.release();
  await until(() => full.length === 1 && room.a.match !== null);
  await room.end();
  return { room, late, full };
}

/** 방장이 지금 시각으로 준비된 사람을 다시 볼 때까지 */
async function hostLooksAgain({ clock }: StartRoom) {
  const now = vi.spyOn(clock, "now");
  await until(() => now.mock.calls.length > 9);
  now.mockRestore();
}

/** 철수의 새 약속은 방장에게 닿았다 */
const firstReady = ({ host }: StartRoom) =>
  until(() => Boolean(inside(host).guests.get(1)?.commit));

describe.each([
  { what: "입장 요청이", kind: "join" as const },
  { what: "새 약속이", kind: "recommit" as const },
])("부른 친구의 $what 늦었으면", ({ kind }) => {
  it("그다음에는 3초까지만 기다린다", async () => {
    const { room, late, full } = await calledTooLate(kind);
    expect(full).toEqual([true]);
    const held = holdMessages(late, "join");
    const again = resultOf(room.host.rematch());
    await until(held.asked);
    room.clock.advance(3_001);
    expect(await again).toBe("시작");
    held.release();
    await until(() => full.length === 2);
    expect(full).toEqual([true, true]);
  });

  it("그다음에 3초 안에 닿으면 앉는다", async () => {
    const { room, late } = await calledTooLate(kind);
    const held = holdMessages(late, "join");
    const again = resultOf(room.host.rematch());
    await until(held.asked);
    await firstReady(room);
    room.clock.advance(2_900);
    await hostLooksAgain(room);
    held.release();
    expect(await again).toBe("시작");
    await until(() => late.match !== null);
    expect(seatKinds(room)[2]).toBe("guest");
  });
});

describe("늦었다가 다시 앉아 한 게임을 마친 친구", () => {
  /** 영희가 다시 앉은 게임을 마쳤다 */
  async function seatedAgain() {
    const { room, late } = await calledTooLate("join");
    expect(await resultOf(room.host.rematch())).toBe("시작");
    await until(() => late.match !== null && room.a.match !== null);
    return { room, late };
  }

  /** 한 판 더를 누르고 10초 뒤에 영희의 새 약속이 닿는다 */
  async function answersInTenSeconds(room: StartRoom, late: Guest) {
    const held = holdMessages(late, "recommit");
    const again = resultOf(room.host.rematch());
    await until(held.asked);
    room.clock.advance(10_000);
    await hostLooksAgain(room);
    held.release();
    return again;
  }

  it("새 약속을 다시 30초까지 기다린다", async () => {
    const { room, late } = await seatedAgain();
    await room.end();
    expect(await answersInTenSeconds(room, late)).toBe("시작");
    await until(() => late.gameNo === 4 && late.match !== null);
    expect(seatKinds(room)[2]).toBe("guest");
  });

  it("친구가 그 사람뿐이어도 기다렸다가 시작한다", async () => {
    const { room, late } = await seatedAgain();
    room.a.leave();
    await until(() => room.host.lobby().seats[1]?.connected !== true);
    await room.end();
    expect(await answersInTenSeconds(room, late)).toBe("시작");
    await until(() => late.gameNo === 4 && late.match !== null);
    expect(seatKinds(room)).toEqual(["host", "bot", "guest", "bot", "bot"]);
  });
});

it("오래 답하지 않다가 끊겼다 돌아온 친구도 그다음에는 3초까지만 기다린다", async () => {
  const { room, late, reveal } = await startedWithout(false);
  reveal.send();
  await room.end();
  const held = holdMessages(late, "join");
  const again = resultOf(room.host.rematch());
  await until(held.asked);
  room.clock.advance(20_000);
  room.net.disconnect("b", "both");
  expect(await again).toBe("시작");
  const full = hearsFull(late);
  held.release();
  room.net.reconnect("b");
  await until(() => full.length > 0 && room.a.match !== null);
  await room.end();
  const next = holdMessages(late, "join");
  const third = resultOf(room.host.rematch());
  await until(next.asked);
  room.clock.advance(3_001);
  expect(await third).toBe("시작");
});
