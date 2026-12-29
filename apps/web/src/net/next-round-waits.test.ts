// @vitest-environment node
import { expect, it } from "vitest";

import { closeWhenDone } from "./close-when-done";
import { SEEDED_TABLES, type SeededTable } from "./dealing-room-fixture";
import { settleDevices, until } from "./fair-room-fixture";
import { resultOf } from "./fold-start-fixture";
import type { GuestRoom } from "./guest-room";
import type { HostRoom } from "./host-room";
import { hostSwallows } from "./unopened-round-fixture";

const [MINHWATU] = SEEDED_TABLES as [SeededTable];
const mayPress = ({ match }: HostRoom | GuestRoom) =>
  (match?.current().decision as { kind?: string } | null)?.kind === "continue";
const pressedBy = ({ match }: HostRoom) =>
  (match?.actionLog() ?? []).flatMap(({ seat, action }) =>
    (action as { type: string }).type === "continue" ? [seat] : [],
  );

it("돌아온 방장이 누른 「다음 판」은 참가자가 모두 돌아온 뒤에 기록에 든다", async () => {
  const room = await MINHWATU.open(2);
  expect(await resultOf(room.host.start())).toBe("시작");
  await until(() => room.guests.every(({ match }) => match !== null));
  await room.play(() =>
    [room.host as HostRoom, ...room.guests].every(mayPress),
  );
  await settleDevices(room.host, room.guests);

  for (const peer of ["g0", "g1"]) room.net.disconnect(peer, "none");
  for (const guest of room.guests) hostSwallows(guest as never, "continue");
  const host = await room.reloadHost();
  closeWhenDone(host);
  room.net.reconnect("g0");
  await until(() => mayPress(host));
  expect(host.match?.submit({ type: "continue" } as never)).toEqual({
    ok: true,
  });
  await until(() => host.lobby().seats[1]?.connected === true);
  await settleDevices(host, [room.guests[0] as GuestRoom]);
  expect(pressedBy(host)).toEqual([]);

  room.net.reconnect("g1");
  await until(() => pressedBy(host).length > 0);
  expect(pressedBy(host)).toEqual([0]);
  expect(room.incidents).toEqual([]);
});
