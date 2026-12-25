// @vitest-environment node
// 부른 말에 제때 답하지 못한 친구는 그다음부터 부르기만 하고 기다리지 않는다. 시작하기 전에 닿으면 앉는다
import { describe, expect, it } from "vitest";

import {
  hearsFull,
  holdMessages,
  seatKinds,
  startedWithout,
} from "./called-back-fixture";
import { resultOf } from "./fold-start-fixture";
import { inside, until } from "./start-room-fixture";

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

describe.each([
  { what: "입장 요청이", kind: "join" as const },
  { what: "새 약속이", kind: "recommit" as const },
])("부른 친구의 $what 늦었으면", ({ kind }) => {
  it("그다음에는 부르기만 하고 기다리지 않는다", async () => {
    const { room, late, full } = await calledTooLate(kind);
    expect(full).toEqual([true]);
    const held = holdMessages(late, "join");
    expect(await resultOf(room.host.rematch())).toBe("시작");
    held.release();
    await until(() => full.length === 2);
    expect(full).toEqual([true, true]);
  });

  it("그다음 시작 전에 닿으면 앉는다", async () => {
    const { room, late } = await calledTooLate(kind);
    const slow = holdMessages(room.a, "recommit");
    const again = resultOf(room.host.rematch());
    await until(slow.asked);
    await until(() => Boolean(inside(room.host).guests.get(2)?.commit));
    slow.release();
    expect(await again).toBe("시작");
    await until(() => late.match !== null);
    expect(seatKinds(room)[2]).toBe("guest");
  });
});

it("오래 답하지 않다가 끊겼다 돌아온 친구도 그다음에는 기다리지 않는다", async () => {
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
  holdMessages(late, "join");
  expect(await resultOf(room.host.rematch())).toBe("시작");
});
