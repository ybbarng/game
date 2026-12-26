// @vitest-environment node
/** 시작을 준비하는 사이 환영을 듣지 못하고 새로 앉은 사람의 앞자리 */
import { expect, it } from "vitest";

import { hostSeesAnswer, resultOf } from "./fold-start-fixture";
import { openRoom, random, until } from "./start-room-fixture";

it("환영을 듣지 못한 사람은 새 자리에서 시작하고, 앞자리는 컴퓨터가 맡는다", async () => {
  const room = await openRoom();
  const { transport } = room.host;
  const { send } = transport;
  let lost = false;
  transport.send = (message, to) => {
    if (to === "b" && !lost && (message as { t: string }).t === "welcome")
      lost = true;
    else send(message, to);
  };
  const b = room.sit("b", { name: "영희", testRandom: random.guest(1) });
  await until(() => lost);

  // 방장이 시작을 준비하는 사이 영희가 다시 이어져 새로 앉는다.
  const host = room.host as unknown as { seatComers(): Promise<void> };
  const seatComers = host.seatComers.bind(room.host);
  host.seatComers = async () => {
    room.net.disconnect("b");
    room.net.reconnect("b");
    await until(() => b.seat !== null);
    await seatComers();
  };
  const starting = resultOf(room.host.start());
  await until(() => b.seat !== null);
  // 앞자리의 비밀 값은 올 수 없다. 기다리는 시간이 지나면 시작한다.
  await hostSeesAnswer(room, 1);
  await hostSeesAnswer(room, b.seat as number);
  room.clock.advance(1_000);
  expect(await starting).toBe("시작");
  await until(() => b.match !== null);
  expect(
    room.host
      .lobby()
      .seats.map(({ kind, name }) => (kind === "bot" ? kind : name)),
  ).toEqual(["방장", "철수", "bot", "영희", "bot"]);
});
