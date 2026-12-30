import { expect, it } from "vitest";

import { settleDevices, until } from "./fair-room-fixture";
import {
  press,
  pressedLast,
  pressedOnce,
  SCREENS_DIFFER,
} from "./next-round-order-fixture";
import { verdictIn } from "./trick-room-fixture";
import { hostSwallows } from "./unopened-round-fixture";

it("방장이 돌아와 「다음 판」을 먼저 눌러도 게임은 이어지고, 끝 결과는 확인하지 못한 게임이다", async () => {
  const { room, guest, back } = await pressedOnce();
  press(room.host);
  await until(() => pressedLast(room.host) === 0);
  await settleDevices(room.host, room.guests);

  // 다시 이어진 참가자 기기는 앞서 누른 것을 다시 보낸다. 방장이 먼저 누를 때까지 늦게 닿게 한다
  const guestPress = hostSwallows(guest as never, "continue");
  const host = await back();
  await until(() => guestPress.count() === 1);
  press(host);
  await until(() => pressedLast(host) === 0);
  guestPress.release();
  await until(() => pressedLast(host) === 1);
  await settleDevices(host, room.guests);

  host.abandon();
  await verdictIn(room, room.audits);
  expect(room.incidents).toEqual([]);
  expect(room.audits).toEqual([SCREENS_DIFFER]);
});
