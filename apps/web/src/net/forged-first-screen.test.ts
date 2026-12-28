// @vitest-environment node
/** 턴 게임(마이티·하트) 암호화방: 마지막 턴에 새로고침한 참가자에게 거짓 첫 화면을 보낸 고친 방장 */
import { expect, it } from "vitest";

import {
  atLastTurn,
  auditsOf,
  reloadAndRejoin,
  TRICK_TABLES,
  verdictIn,
} from "./trick-room-fixture";
import { forgesOneSnapshot } from "./unopened-round-fixture";

it.each(TRICK_TABLES)(
  "$name: 새로고침한 참가자에게 거짓 첫 화면을 보내면 게임 끝에 짚는다",
  async (table) => {
    const room = await atLastTurn(table, undefined, 1);
    const { seat } = room.first;
    const forged = forgesOneSnapshot(room.host as never, (view, events) =>
      view.seat === seat
        ? {
            view: {
              ...view,
              handCounts: (view.handCounts as number[]).map((n) => n + 1),
            },
            events: [...events],
          }
        : null,
    );
    const audits = auditsOf(await reloadAndRejoin(table, room));
    expect(forged.done()).toBe(true);
    room.host.abandon();
    expect(await verdictIn(room, audits)).toEqual([
      {
        ok: false,
        reason:
          "게임 중 받은 1번째 화면이 진짜 카드로 다시 계산한 것과 달라요.",
      },
    ]);
  },
);
