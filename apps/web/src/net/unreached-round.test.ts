// @vitest-environment node
/**
 * 턴 게임(마이티·하트) 암호화방: 참가자가 열쇠를 모두 낸 판에 다시 계산이 닿지 못했으면, 뒤 판이 문제없어도 통과가 아니다.
 * 정직한 방장이면 새로고침이 겹쳐도 통과한다. 화투는 hwatu/unreached-round.test.ts가 본다
 */
import { describe, expect, it } from "vitest";

import { until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import {
  auditsOf,
  reloadTrickGuest,
  TRICK_TABLES,
  type TrickRoom,
  type TrickTable,
  verdictIn,
} from "./trick-room-fixture";
import { hidesHostKeys, swapsHostKeys } from "./unopened-round-fixture";

const WITHHELD = {
  ok: false,
  reason: "방장 기기가 카드를 열어 주지 않았어요.",
};

const roundOf = ({ host }: TrickRoom) => host.match?.current().roundNumber ?? 0;

async function openLong(table: TrickTable): Promise<TrickRoom> {
  const room = await table.open(1, true);
  await room.host.start();
  await until(() => room.guests[0]?.match != null);
  return room;
}

async function reload(table: TrickTable, room: TrickRoom) {
  const fresh = reloadTrickGuest(table, room);
  await until(() => fresh.match !== null);
  return fresh;
}

/** 둘째 판까지 끝내고 셋째 판에서 그만둔다. 참가자의 게임 끝 검증 결과 */
async function verdict(room: TrickRoom) {
  const audits = auditsOf(room.guests[0] as GuestRoom);
  await room.play(() => roundOf(room) === 3);
  expect(room.incidents).toEqual([]);
  room.host.abandon();
  return verdictIn(room, audits);
}

describe.each(TRICK_TABLES)(
  "$name 암호화방: 다시 계산이 닿지 못한 판",
  (table) => {
    it("참가자가 새로고침한 첫 판의 열쇠를 숨긴 방장은 둘째 판을 정상으로 끝내도 짚는다", async () => {
      const room = await openLong(table);
      hidesHostKeys(room.host as never, (deal) => deal === 1);
      await reload(table, room);
      expect(await verdict(room)).toEqual([WITHHELD]);
    });

    it("새로고침한 참가자에게 앞 판의 제 열쇠만 빼고 보내면 짚는다", async () => {
      const room = await openLong(table);
      await room.play(() => roundOf(room) === 2);
      hidesHostKeys(room.host as never, (deal) => deal === 1);
      await reload(table, room);
      expect(await verdict(room)).toEqual([WITHHELD]);
    });

    it("새로고침한 참가자에게 앞 판의 제 열쇠를 틀리게 보내면 짚는다", async () => {
      const room = await openLong(table);
      await room.play(() => roundOf(room) === 2);
      swapsHostKeys(room.host as never, 1);
      const audits = auditsOf(await reload(table, room));
      room.host.abandon();
      const [result] = await verdictIn(room, audits);
      expect(result).toMatchObject({ ok: false });
      expect(room.incidents.map((i) => i.seat)).toContain(0);
    });

    it("정직한 방이면 참가자가 두 판에서 한 번씩 새로고침해도 통과한다", async () => {
      const room = await openLong(table);
      await reload(table, room);
      await room.play(() => roundOf(room) === 2);
      await reload(table, room);
      expect(await verdict(room)).toEqual([{ ok: true }]);
    });
  },
);
