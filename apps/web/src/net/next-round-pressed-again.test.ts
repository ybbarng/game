import { expect, it } from "vitest";

import { settleDevices, until } from "./fair-room-fixture";
import {
  mayPress,
  press,
  pressedLast,
  pressedOnce,
  SCREENS_DIFFER,
} from "./next-round-order-fixture";
import { verdictIn } from "./trick-room-fixture";
import { losesUntilBack } from "./unopened-round-fixture";

it("돌아온 방장이 먼저 누른 뒤 참가자가 「다음 판」을 다시 누르면 보낸 목록에 하나로 남고, 전과 다르게 고른 것으로 치지 않는다", async () => {
  const { room, guest, back } = await pressedOnce();
  await until(() => pressedLast(room.host) === 1);
  const { selfId } = (guest as unknown as { transport: { selfId: string } })
    .transport;
  const before = guest.match?.sent.length;

  // 기기가 다시 보낸 것은 연결이 또 끊겨 닿지 않는다
  const lost = losesUntilBack(
    guest as never,
    ({ t, action }) =>
      t === "action" && (action as { type?: string }).type === "continue",
  );
  const host = await back();
  await until(() => lost.count() === 1);
  await settleDevices(host, room.guests);
  room.net.disconnect(selfId, "none");
  press(host);
  await until(() => pressedLast(host) === 0);
  lost.back();
  room.net.reconnect(selfId);
  await until(() => mayPress(guest) && guest.match?.awaiting() === false);
  press(guest);
  await until(() => pressedLast(host) === 1);
  await until(() => guest.match?.awaiting() === false);
  expect(guest.match?.sent).toHaveLength(before as number);

  host.abandon();
  await verdictIn(room, room.audits);
  expect(room.incidents).toEqual([]);
  expect(room.audits).toEqual([SCREENS_DIFFER]);
});
