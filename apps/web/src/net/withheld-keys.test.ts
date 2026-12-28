// @vitest-environment node
/**
 * 턴 게임(마이티·하트) 암호화방: 마지막 턴에 모두의 열쇠를 받은 방장이 제 열쇠는 내지 않은 채 게임을 끝내면 참가자가
 * 짚는다. 새로고침한 참가자도 같다. 정직한 방장은 last-turn-end.test.ts가 본다
 */
import { UNDONE_DIFFERS } from "@game/fair-play";
import { describe, expect, it } from "vitest";

import {
  atLastTurn,
  auditsOf,
  leaveMidway,
  reloadAndRejoin,
  TRICK_TABLES,
  type TrickRoom,
  type TrickTable,
  verdictIn,
} from "./trick-room-fixture";
import { hidesHostKeys } from "./unopened-round-fixture";

const WITHHELD = {
  ok: false,
  reason: "방장 기기가 카드를 열어 주지 않았어요.",
};

const hostHides = ({ host }: TrickRoom) => hidesHostKeys(host as never);

const [mighty, hearts] = TRICK_TABLES as [TrickTable, TrickTable];

describe("마지막 턴에 열쇠를 받고 제 열쇠를 숨긴 고친 방장", () => {
  it.each(TRICK_TABLES)(
    "$name: 그만두면, 처음부터 지켜본 참가자가 짚는다",
    async (table) => {
      const room = await atLastTurn(table, hostHides, 1);
      const audits = auditsOf(room.first);
      room.host.abandon();
      expect(await verdictIn(room, audits)).toEqual([WITHHELD]);
    },
  );

  it("하트: 참가자가 새로고침한 뒤 그만두면 짚는다", async () => {
    const room = await atLastTurn(hearts, hostHides, 1);
    const audits = auditsOf(await reloadAndRejoin(hearts, room));
    room.host.abandon();
    expect(await verdictIn(room, audits)).toEqual([WITHHELD]);
  });

  it("마이티: 참가자가 새로고침한 뒤 나가면 짚는다", async () => {
    const room = await atLastTurn(mighty, hostHides, 1);
    const audits = auditsOf(await reloadAndRejoin(mighty, room));
    await leaveMidway(room);
    expect(await verdictIn(room, audits)).toEqual([WITHHELD]);
  });
});

it("전과 다르게 들어 판을 멈춘 방장은 짚지 않는다", async () => {
  const room = await atLastTurn(mighty, hostHides, 1);
  const audits = auditsOf(room.first);
  const host = room.host as unknown as {
    raiseIncident(incident: { seat: null; reason: string }): void;
  };
  host.raiseIncident({ seat: null, reason: UNDONE_DIFFERS });
  room.host.abandon();
  expect(await verdictIn(room, audits)).toEqual([
    {
      ok: true,
      unchecked: "카드가 다 열리지 않아 1판을 확인하지 못했어요.",
    },
  ]);
});
