// @vitest-environment node
/** 턴 게임 암호화방: 놓친 열쇠를 방장에게 다시 받은 참가자도, 정직한 방장이 마지막 턴에서 끝낸 게임을 통과로 본다 */
import { expect, it } from "vitest";

import {
  atLastTurn,
  auditsOf,
  TRICK_TABLES,
  type TrickTable,
  verdictIn,
} from "./trick-room-fixture";
import { losesToOne } from "./unopened-round-fixture";

it("마이티: 다른 참가자의 열쇠가 나에게만 닿지 않았으면 방장에게 다시 청해 통과한다", async () => {
  const [mighty] = TRICK_TABLES as [TrickTable];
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
