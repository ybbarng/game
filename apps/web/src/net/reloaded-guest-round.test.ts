// @vitest-environment node
/**
 * 턴 게임(마이티·하트) 암호화방: 둘째 판에서 새로고침한 참가자에게는 방장이 앞 판 열쇠를 모아 다시 보낸다. 그 열쇠가
 * 빠졌거나 틀렸으면 방장을 짚는다. 정직한 방장은 reloaded-guest-honest.test.ts가 본다
 */
import { expect, it } from "vitest";

import {
  endAfterReload,
  openLongTrickRoom,
  TRICK_TABLES,
  type TrickTable,
} from "./trick-room-fixture";
import { hidesHostKeys, swapsHostKeys } from "./unopened-round-fixture";

it.each(TRICK_TABLES)(
  "$name: 새로고침한 참가자에게 앞 판의 제 열쇠만 빼고 보내면 짚는다",
  async (table) => {
    const room = await openLongTrickRoom(table);
    const results = await endAfterReload(table, room, (host) =>
      hidesHostKeys(host, (deal) => deal === 1),
    );
    expect(results).toEqual([
      { ok: false, reason: "방장 기기가 카드를 열어 주지 않았어요." },
    ]);
  },
);

// 틀린 값을 가리는 곳은 두 게임이 함께 쓰는 기기(`FairDevice`)다. 새로고침한 하트에서 증명이 섞기보다 먼저 닿는다.
it("새로고침한 참가자에게 앞 판의 제 열쇠를 틀리게 보내면 짚는다", async () => {
  const table = TRICK_TABLES.find((t) => t.name === "하트") as TrickTable;
  const room = await openLongTrickRoom(table);
  const [result] = await endAfterReload(table, room, (host) =>
    swapsHostKeys(host, 1),
  );
  expect(result).toMatchObject({ ok: false });
  expect(room.incidents.map((i) => i.seat)).toContain(0);
});
