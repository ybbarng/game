// @vitest-environment node
/**
 * 턴 게임(마이티·하트) 암호화방: 마지막 턴에 모두의 열쇠를 받은 방장이 제 열쇠는 내지 않은 채 게임을 끝내면 참가자가
 * 짚는다. 새로고침한 참가자도 같다. 정직한 방장은 last-turn-end.test.ts가 본다
 */
import { describe, expect, it } from "vitest";

import { until } from "./fair-room-fixture";
import {
  atLastTurn,
  auditsOf,
  ENDINGS,
  reloadTrickGuest,
  TRICK_TABLES,
  type TrickRoom,
  verdictIn,
} from "./trick-room-fixture";
import { forgesOneSnapshot, hidesHostKeys } from "./unopened-round-fixture";

const WITHHELD = {
  ok: false,
  reason: "방장 기기가 카드를 열어 주지 않았어요.",
};

const hostHides = ({ host }: TrickRoom) => hidesHostKeys(host as never);

describe.each(TRICK_TABLES)(
  "$name 암호화방: 마지막 턴에 열쇠를 받은 고친 방장",
  (table) => {
    it.each(ENDINGS)("제 열쇠를 숨기고 %s 짚는다", async (_name, end) => {
      const room = await atLastTurn(table, hostHides);
      const audits = auditsOf(room.first);
      await end(room);
      expect(await verdictIn(room, audits)).toEqual([WITHHELD]);
    });

    it.each(ENDINGS)(
      "제 열쇠를 숨기고, 참가자가 새로고침한 뒤 %s 짚는다",
      async (_name, end) => {
        const room = await atLastTurn(table, hostHides);
        const fresh = reloadTrickGuest(table, room);
        const audits = auditsOf(fresh);
        await until(() => fresh.match !== null);
        await end(room);
        expect(await verdictIn(room, audits)).toEqual([WITHHELD]);
      },
    );

    it("새로고침한 참가자에게 거짓 첫 화면을 보내면 게임 끝에 짚는다", async () => {
      const room = await atLastTurn(table);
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
      const fresh = reloadTrickGuest(table, room);
      const audits = auditsOf(fresh);
      await until(() => fresh.match !== null);
      expect(forged.done()).toBe(true);
      room.host.abandon();
      expect(await verdictIn(room, audits)).toEqual([
        {
          ok: false,
          reason:
            "게임 중 받은 1번째 화면이 진짜 카드로 다시 계산한 것과 달라요.",
        },
      ]);
    });
  },
);
