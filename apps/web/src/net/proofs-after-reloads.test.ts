// @vitest-environment node
/** 암호화방: 참가자와 방장이 차례로 새로고침해도, 방장은 그 참가자가 앞서 낸 섞기 증명을 다시 갖는다 */
import { expect, it } from "vitest";

import { SEEDED_TABLES, type SeededTable } from "./dealing-room-fixture";
import type { FairLog } from "./fair-log";
import { settleDevices, until } from "./fair-room-fixture";
import type { HostRoom } from "./host-room";
import type { FairMessage } from "./protocol";
import { reloadAndRejoin } from "./trick-room-fixture";

/** 방장이 이 자리에서 받아, 돌아온 참가자에게 다시 보낼 섞기 증명 */
const proofsFrom = (host: HostRoom, seat: number): FairMessage[] =>
  (host as unknown as { fpLog: FairLog }).fpLog.items
    .filter((e) => e.from === seat && e.message.k === "sproof")
    .map((e) => e.message);

it("새로고침한 참가자는 새로고침하기 전에 낸 섞기 증명도 새로고침한 방장에게 다시 보낸다", async () => {
  const [minhwatu] = SEEDED_TABLES as [SeededTable];
  const room = await minhwatu.open(1);
  await room.host.start();
  await until(() => room.guests.every((g) => g.match !== null));
  // 섞기 증명은 내 카드가 열리지 않아도 10초 뒤에는 낸다
  room.clock.advance(10_000);
  await settleDevices(room.host, room.guests);
  const seat = room.guests[0]?.seat as number;
  const sent = proofsFrom(room.host, seat);
  expect(sent.length).toBeGreaterThan(0);

  await reloadAndRejoin(minhwatu as never, room);
  const host = await room.reloadHost();
  await until(() => host.lobby().seats.every((s) => s.connected));
  await until(() => proofsFrom(host, seat).length >= sent.length);
  expect(proofsFrom(host, seat)).toEqual(expect.arrayContaining(sent));
});
