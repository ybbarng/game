// @vitest-environment node
/**
 * 턴 게임(마이티·하트) 암호화방: 참가자가 첫 판 도중에 새로고침해 다시 계산이 그 판에 닿지 못했으면, 뒤 판이 문제없어도
 * 통과가 아니다. 앞 판이 끝난 뒤의 새로고침은 reloaded-guest-round.test.ts, 화투는 hwatu/unreached-round.test.ts가 본다
 */
import { describe, expect, it } from "vitest";

import {
  auditsOf,
  openLongTrickRoom,
  reloadAndRejoin,
  TRICK_TABLES,
  trickRoundOf,
  verdictIn,
} from "./trick-room-fixture";
import { hidesHostKeys } from "./unopened-round-fixture";

describe.each(TRICK_TABLES)("$name 암호화방", (table) => {
  it("참가자가 새로고침한 첫 판의 열쇠를 숨긴 방장은 둘째 판을 정상으로 끝내도 짚는다", async () => {
    const room = await openLongTrickRoom(table);
    hidesHostKeys(room.host as never, (deal) => deal === 1);
    const audits = auditsOf(await reloadAndRejoin(table, room));
    await room.play(() => trickRoundOf(room) === 3);
    expect(room.incidents).toEqual([]);
    room.host.abandon();
    expect(await verdictIn(room, audits)).toEqual([
      { ok: false, reason: "방장 기기가 카드를 열어 주지 않았어요." },
    ]);
  });
});
