// @vitest-environment node
/** 턴 게임 암호화방: 놓친 것을 방장에게 다시 받은 참가자도, 정직한 방장이 마지막 턴에서 끝낸 게임을 통과로 본다 */
import { expect, it } from "vitest";

import { until } from "./fair-room-fixture";
import {
  atLastTurn,
  auditsOf,
  reloadTrickGuest,
  TRICK_TABLES,
  type TrickTable,
  verdictIn,
} from "./trick-room-fixture";
import { countsOpenedKeys, losesToOne } from "./unopened-round-fixture";

const [mighty, hearts] = TRICK_TABLES as [TrickTable, TrickTable];

it("마이티: 다른 참가자의 열쇠가 나에게만 닿지 않았으면 방장에게 다시 청해 통과한다", async () => {
  const room = await atLastTurn(mighty, ({ guests }) => {
    const isKeys = (m: Record<string, unknown>) =>
      m.k === "keys" && m.reason === "audit";
    losesToOne(guests[1] as never, ["host", "g0"], "g0", isKeys);
  });
  const audits = auditsOf(room.first);
  room.host.abandon();
  expect(await verdictIn(room, audits)).toEqual([{ ok: true }]);
  expect(room.incidents).toEqual([]);
});

it("하트: 카드를 내기 시작한 때 참가자 둘이 함께 새로고침해도 마지막 턴까지 가고 통과한다", async () => {
  const room = await hearts.open(2);
  await room.host.start();
  await until(() => room.guests.every((g) => g.match !== null));
  // 하트는 넘겨받은 카드를 열어야 참가자 화면이 이 단계가 된다
  await room.play(() =>
    room.guests.every((g) => g.match?.current().phase === "play"),
  );
  const fresh = [0, 1].map((i) => reloadTrickGuest(hearts, room, i));
  const audits = fresh.map(auditsOf);
  const opened = fresh.map((g) => countsOpenedKeys(g as never));
  await until(() => fresh.every((g) => g.match !== null));
  await room.play(() => opened.every((count) => count() > 0));
  room.host.abandon();
  for (const mine of audits)
    expect(await verdictIn(room, mine)).toEqual([{ ok: true }]);
  expect(room.incidents).toEqual([]);
});
