// @vitest-environment node
/**
 * 턴 게임(마이티·하트) 암호화방: 정직한 방장이 마지막 턴에서 게임을 끝내면, 참가자가 새로고침했거나 다른 참가자가 끊겼어도
 * 짚이지 않는다. 끊긴 참가자의 열쇠가 없으면 누구 것이 없는지 알린다. 고친 방장은 withheld-keys.test.ts가 본다
 */
import { describe, expect, it } from "vitest";

import { settleDevices, until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import {
  atLastTurn,
  auditsOf,
  ENDINGS,
  endByVote,
  reloadTrickGuest,
  TRICK_TABLES,
  verdictIn,
} from "./trick-room-fixture";
import {
  countsOpenedKeys,
  delaysOpeningKeys,
  losesToOne,
  neverSends,
} from "./unopened-round-fixture";

describe.each(TRICK_TABLES)(
  "$name 암호화방: 마지막 턴에서 끝낸 정직한 방장",
  (table) => {
    it.each(ENDINGS)("%s 통과한다", async (_name, end) => {
      const room = await atLastTurn(table);
      const audits = auditsOf(room.first);
      await end(room);
      expect(await verdictIn(room, audits)).toEqual([{ ok: true }]);
      expect(room.incidents).toEqual([]);
    });

    it("참가자가 새로고침한 뒤에 그만둬도 통과한다", async () => {
      const room = await atLastTurn(table);
      const fresh = reloadTrickGuest(table, room);
      const audits = auditsOf(fresh);
      await until(() => fresh.match !== null);
      room.host.abandon();
      expect(await verdictIn(room, audits)).toEqual([{ ok: true }]);
      expect(room.incidents).toEqual([]);
    });

    it("끊긴 참가자의 열쇠만 없으면 실패가 아니라, 누구 것이 없어 확인하지 못했는지 알린다", async () => {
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
          unchecked:
            "손님1님 기기가 카드를 열어 주지 않아 1판을 확인하지 못했어요.",
        },
      ]);
      expect(room.incidents).toEqual([]);
    });

    it("다른 참가자의 열쇠가 나에게만 닿지 않았으면 방장에게 다시 청해 통과한다", async () => {
      const room = await atLastTurn(table, ({ guests }) => {
        const isKeys = (m: Record<string, unknown>) =>
          m.k === "keys" && m.reason === "audit";
        losesToOne(guests[1] as never, ["host", "g0"], "g0", isKeys);
      });
      const audits = auditsOf(room.first);
      room.host.abandon();
      expect(await verdictIn(room, audits)).toEqual([{ ok: true }]);
      expect(room.incidents).toEqual([]);
    });

    it("열쇠를 내지 못하고 연결이 죽은 줄 모르는 사이에 게임이 끝난 참가자도, 돌아와 제 열쇠를 내어 모두 통과한다", async () => {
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
    });

    it("카드를 내기 시작한 때 참가자 둘이 함께 새로고침해도 마지막 턴까지 가고 통과한다", async () => {
      const room = await table.open(2);
      await room.host.start();
      await until(() => room.guests.every((g) => g.match !== null));
      // 하트는 넘겨받은 카드를 열어야 참가자 화면이 이 단계가 된다
      await room.play(() =>
        room.guests.every((g) => g.match?.current().phase === "play"),
      );
      const fresh = [0, 1].map((i) => reloadTrickGuest(table, room, i));
      const audits = fresh.map(auditsOf);
      const opened = fresh.map((g) => countsOpenedKeys(g as never));
      await until(() => fresh.every((g) => g.match !== null));
      await room.play(() => opened.every((count) => count() > 0));
      room.host.abandon();
      for (const mine of audits)
        expect(await verdictIn(room, mine)).toEqual([{ ok: true }]);
      expect(room.incidents).toEqual([]);
    });
  },
);
