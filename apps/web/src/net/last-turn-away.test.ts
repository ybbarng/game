// @vitest-environment node
/** 턴 게임(마이티·하트) 암호화방: 마지막 턴에 다른 참가자가 끊겨, 정직한 방장이 투표로 게임을 끝냈을 때의 검증 결과 */
import { describe, expect, it } from "vitest";

import type { GuestRoom } from "./guest-room";
import {
  atLastTurn,
  auditsOf,
  endByVote,
  TRICK_TABLES,
  type TrickTable,
  verdictIn,
} from "./trick-room-fixture";
import { neverSends } from "./unopened-round-fixture";

describe("마지막 턴에 다른 참가자가 끊겨 투표로 끝낸 정직한 방장", () => {
  it.each(TRICK_TABLES)(
    "$name: 끊긴 참가자의 열쇠만 없으면 실패가 아니라, 누구 것이 없어 확인하지 못했는지 알린다",
    async (table) => {
      const room = await atLastTurn(table, ({ guests }) => {
        const away = guests[1] as GuestRoom;
        const atLast = () => away.match?.current().trickIndex === table.last;
        neverSends(away as never, "keys", atLast);
      });
      const audits = auditsOf(room.first);
      await endByVote(room);
      expect(await verdictIn(room, audits)).toEqual([
        {
          ok: true,
          unchecked: "손님1님 연결이 끊겨 1판을 확인하지 못했어요.",
        },
      ]);
      expect(room.incidents).toEqual([]);
    },
  );

  it("마이티: 끊긴 참가자가 열쇠를 다 낸 뒤면 통과한다", async () => {
    const [mighty] = TRICK_TABLES as [TrickTable];
    const room = await atLastTurn(mighty);
    const audits = auditsOf(room.first);
    await endByVote(room);
    expect(await verdictIn(room, audits)).toEqual([{ ok: true }]);
    expect(room.incidents).toEqual([]);
  });
});
