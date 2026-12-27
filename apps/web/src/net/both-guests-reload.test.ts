// @vitest-environment node
/** 턴 게임(마이티·하트) 암호화방: 카드를 내기 시작한 때 참가자 둘이 함께 새로고침해도 이어 가고, 정직한 방장이 끝낸 게임은 통과한다 */
import { expect, it } from "vitest";

import { until } from "./fair-room-fixture";
import {
  auditsOf,
  reloadTrickGuest,
  TRICK_TABLES,
  type TrickTable,
  verdictIn,
} from "./trick-room-fixture";
import { countsOpenedKeys } from "./unopened-round-fixture";

const [mighty, hearts] = TRICK_TABLES as [TrickTable, TrickTable];

async function reloadBoth(table: TrickTable) {
  const room = await table.open(2);
  await room.host.start();
  await until(() => room.guests.every((g) => g.match !== null));
  // 하트는 넘겨받은 카드를 열어야 참가자 화면이 이 단계가 된다
  await room.play(() =>
    room.guests.every((g) => g.match?.current().phase === "play"),
  );
  const fresh = [0, 1].map((i) => reloadTrickGuest(table, room, i));
  const audits = fresh.map(auditsOf);
  const opened = fresh.map((g) => countsOpenedKeys(g as never));
  await until(() => fresh.every((g) => g.match !== null));
  return { room, fresh, audits, opened };
}

it("마이티: 다음 턴으로 이어지고, 거기서 그만둬도 통과한다", async () => {
  const { room, fresh, audits } = await reloadBoth(mighty);
  await room.play(() =>
    fresh.every((g) => g.match?.current().trickIndex === 1),
  );
  room.host.abandon();
  for (const mine of audits)
    expect(await verdictIn(room, mine)).toEqual([{ ok: true }]);
  expect(room.incidents).toEqual([]);
});

it("하트: 마지막 턴까지 가서 그만둬도 통과한다", async () => {
  const { room, audits, opened } = await reloadBoth(hearts);
  await room.play(() => opened.every((count) => count() > 0));
  room.host.abandon();
  for (const mine of audits)
    expect(await verdictIn(room, mine)).toEqual([{ ok: true }]);
  expect(room.incidents).toEqual([]);
});
