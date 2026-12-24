// @vitest-environment node
/**
 * 턴 게임(마이티·하트) 암호화방: 정직한 방장이면 참가자가 여러 판에서 새로고침해도 게임 끝 확인을 통과한다. 고친 방장은
 * reloaded-guest-round.test.ts가 본다
 */
import { expect, it } from "vitest";

import {
  endAfterReload,
  openLongTrickRoom,
  reloadAndRejoin,
  TRICK_TABLES,
} from "./trick-room-fixture";

it.each(TRICK_TABLES)(
  "$name: 참가자가 두 판에서 한 번씩 새로고침해도 통과한다",
  async (table) => {
    const room = await openLongTrickRoom(table);
    await reloadAndRejoin(table, room);
    expect(await endAfterReload(table, room)).toEqual([{ ok: true }]);
    expect(room.incidents).toEqual([]);
  },
);
