// @vitest-environment node
/** 턴 게임(마이티·하트) 암호화방: 마친 판의 기록을 받지 못했어도, 게임 끝 검증이 그 판에서 받은 화면을 확인한다 */
import { describe, expect, it } from "vitest";

import {
  auditsOf,
  openLongTrickRoom,
  TRICK_TABLES,
  trickRoundOf,
  verdictIn,
} from "./trick-room-fixture";
import { forgesOneSnapshot, holdsFromHost } from "./unopened-round-fixture";

describe.each(TRICK_TABLES)("$name", (table) => {
  it("첫 판의 기록을 받지 못한 채 둘째 판에서 그만둬도, 첫 판에서 받은 다른 화면을 짚는다", async () => {
    const room = await openLongTrickRoom(table);
    const audits = auditsOf(room.guests[0] as never);
    const log = holdsFromHost(room.host as never, (m) => m.k === "log");
    let sent = 0;
    const forged = forgesOneSnapshot(room.host as never, (view, events) =>
      ++sent === 6 ? { view: { ...view, forgedMark: 1 }, events } : null,
    );
    await room.play(() => trickRoundOf(room) === 2);
    expect(log.count()).toBeGreaterThan(0);
    expect(forged.done()).toBe(true);
    room.host.abandon();
    expect((await verdictIn(room, audits))[0]).toEqual({
      ok: false,
      reason: expect.stringMatching(
        /^게임 중 받은 \d+번째 화면이 진짜 카드로 다시 계산한 것과 달라요\.$/,
      ),
    });
  });
});
