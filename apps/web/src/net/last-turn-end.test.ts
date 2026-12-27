// @vitest-environment node
/**
 * 턴 게임(마이티·하트) 암호화방: 정직한 방장이 마지막 턴에서 게임을 끝내면, 처음부터 지켜본 참가자도 새로고침한 참가자도
 * 통과한다. 다른 참가자가 끊겼을 때는 last-turn-away.test.ts, 놓친 것을 다시 받을 때는 last-turn-caught-up.test.ts, 고친
 * 방장은 withheld-keys.test.ts가 본다. 게임마다 따로 짠 코드(자리의 열쇠 기록)를 지나는 것은 두 게임으로, 방의 공통 코드만
 * 지나는 것은 한 게임으로 본다
 */
import { describe, expect, it } from "vitest";

import {
  atLastTurn,
  auditsOf,
  leaveMidway,
  reloadAndRejoin,
  TRICK_TABLES,
  type TrickTable,
  verdictIn,
} from "./trick-room-fixture";

describe("마지막 턴에서 끝낸 정직한 방장", () => {
  it.each(TRICK_TABLES)(
    "$name: 참가자가 새로고침한 뒤에 그만둬도 통과한다",
    async (table) => {
      const room = await atLastTurn(table, undefined, 1);
      const audits = auditsOf(await reloadAndRejoin(table, room));
      room.host.abandon();
      expect(await verdictIn(room, audits)).toEqual([{ ok: true }]);
      expect(room.incidents).toEqual([]);
    },
  );

  it("마이티: 처음부터 지켜본 참가자는 방장이 나가도 통과한다", async () => {
    const [mighty] = TRICK_TABLES as [TrickTable];
    const room = await atLastTurn(mighty, undefined, 1);
    const audits = auditsOf(room.first);
    await leaveMidway(room);
    expect(await verdictIn(room, audits)).toEqual([{ ok: true }]);
    expect(room.incidents).toEqual([]);
  });
});
