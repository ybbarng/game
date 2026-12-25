// @vitest-environment node
// 앞 판의 덱까지 모두 다시 보내야 하는 때
import { expect, it } from "vitest";

import { until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import {
  asksInSecondRound,
  MIGHTY,
  resentBy,
  roundOf,
  type Sent,
  transportOf,
  watchSent,
} from "./resend-fixture";
import {
  auditsOf,
  openLongTrickRoom,
  reloadAndRejoin,
  verdictIn,
} from "./trick-room-fixture";

it("새로고침한 참가자는 다시 청해도 앞 판의 것까지 모두 받는다", async () => {
  const room = await openLongTrickRoom(MIGHTY);
  await reloadAndRejoin(MIGHTY, room);
  const resent = await asksInSecondRound(room);
  expect(resent).toContain("1:chain");
  expect(resent).toContain("1:keys");
});

it("끊겼다 돌아온 사람에게는 가진 것을 알려도 모두 다시 보낸다", async () => {
  const room = await openLongTrickRoom(MIGHTY);
  const { net, host, guests } = room;
  const resent = resentBy(room);
  net.disconnect("g0");
  await until(() => host.lobby().seats.some((seat) => !seat.connected));
  watchSent(guests[0], (message) => {
    if (message.t === "join") message.have = [1];
  });
  net.reconnect("g0");
  await until(() => resent.size > 0);
  expect(resent).toContain("1:chain");
});

it("앞 게임에서 보낸 요청이 새 게임에 늦게 닿으면 새 게임의 첫 판을 빼지 않는다", async () => {
  const room = await openLongTrickRoom(MIGHTY);
  const { host, guests } = room;
  const asked: Sent[] = [];
  watchSent(guests[0], (message) => {
    if (message.t === "join") asked.push({ ...message });
  });
  await asksInSecondRound(room);
  expect(asked.map(({ have }) => have)).toEqual([[1]]);

  const audits = auditsOf(guests[0] as GuestRoom);
  host.abandon();
  await verdictIn(room, audits);
  await host.rematch();
  await until(() => roundOf(guests[0]) === 1);
  const resent = resentBy(room);
  let answered = false;
  watchSent(host, ({ t }) => {
    if (t === "fpHistory") answered = true;
  });
  transportOf(guests[0]).send(asked[0] as Sent, "host");
  await until(() => answered);
  expect(resent).toContain("1:chain");
});
