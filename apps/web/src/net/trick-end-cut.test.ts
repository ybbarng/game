// @vitest-environment node
import { expect, it } from "vitest";

import { cutsAtRoundLog } from "./round-end-cut-fixture";
import {
  auditsOf,
  openLongTrickRoom,
  TRICK_TABLES,
  verdictIn,
} from "./trick-room-fixture";

it.each(TRICK_TABLES)(
  "$name: 마지막 턴에 끊긴 사이 방장이 그만뒀어도 정직한 방장을 짚지 않는다",
  async (table) => {
    const room = await openLongTrickRoom(table);
    const audits = auditsOf(room.guests[0] as never);
    await room.play(cutsAtRoundLog(room));
    room.host.abandon();
    room.net.reconnect("g0");
    expect(await verdictIn(room, audits)).toEqual([{ ok: true }]);
    expect(room.incidents).toEqual([]);
  },
);
