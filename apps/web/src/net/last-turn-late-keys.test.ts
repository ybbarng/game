// @vitest-environment node
/** 턴 게임(마이티·하트) 암호화방: 마지막 턴에 열쇠를 내지 못한 채 끊긴 참가자가, 게임이 끝난 뒤 돌아온다 */
import { expect, it } from "vitest";

import { settleDevices, until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import {
  auditsOf,
  reloadTrickGuest,
  TRICK_TABLES,
  verdictIn,
} from "./trick-room-fixture";
import {
  countsOpenedKeys,
  delaysOpeningKeys,
  losesToOne,
} from "./unopened-round-fixture";

it.each(TRICK_TABLES)(
  "$name: 연결이 죽은 줄 모르는 사이에 게임이 끝난 참가자도, 돌아와 제 열쇠를 내어 모두 통과한다",
  async (table) => {
    const room = await table.open(2);
    const { host, guests, net } = room;
    const [first, second] = guests as [GuestRoom, GuestRoom];
    // 바로 앞 턴에 둘째가 낸 카드의 열쇠가 첫째에게만 닿지 않아, 첫째는 마지막 턴에도 열쇠를 내지 않고 기다린다
    losesToOne(
      second as never,
      ["host", "g0"],
      "g0",
      (m) =>
        m.k === "keys" &&
        m.reason === "play" &&
        host.match?.current().trickIndex === table.last - 1,
    );
    const late = delaysOpeningKeys(second as never);
    const opened = countsOpenedKeys(first as never);
    const others = auditsOf(second);
    await host.start();
    await until(() => guests.every((g) => g.match !== null));
    await room.play(() => late.count() > 0);
    await settleDevices(host, guests);
    expect(opened()).toBe(0);
    net.disconnect("g0", "none");
    late.release();
    host.abandon();
    const mine = auditsOf(reloadTrickGuest(table, room));
    for (const audits of [mine, others])
      expect(await verdictIn(room, audits)).toEqual([{ ok: true }]);
    expect(room.incidents).toEqual([]);
  },
);
