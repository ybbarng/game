// @vitest-environment node
/**
 * 화투 암호화방(고스톱·나이롱뽕): 참가자가 열쇠를 모두 낸 판에 다시 계산이 닿지 못했으면, 뒤 판이 문제없어도 통과가 아니다.
 * 정직한 방장이면 새로고침이 겹쳐도 통과한다
 */
import { describe, expect, it } from "vitest";

import {
  countsOpenedKeys,
  hidesHostKeys,
  losesToOne,
  slipsInSnapshot,
} from "@/net/unopened-round-fixture";

import { until } from "./fair-room-fixture";
import {
  ofFirstRound,
  openTable,
  TABLES,
  type Table,
} from "./two-round-fixture";

/** 방장 프로그램이 새로고침한 참가자에게 하던 판이 끝났다고 말해 열쇠를 모두 받고, 하던 판을 이어 간다 */
async function takesKeysEarly({ host, guest, play, viewOf }: Table) {
  const { roundNumber } = viewOf(host) as { roundNumber: number };
  const opened = countsOpenedKeys(guest() as never);
  const forged = slipsInSnapshot(host as never, (view) =>
    view.roundNumber === roundNumber && !view.decision
      ? { ...view, phase: "roundEnd" }
      : null,
  );
  await play(() => forged.done());
  await until(() => opened() > 0, "참가자 열쇠");
}

const WITHHELD = {
  ok: false,
  reason: "방장 기기가 카드를 열어 주지 않았어요.",
};

describe.each(TABLES)("$name 암호화방: 다시 계산이 닿지 못한 판", (table) => {
  it("첫 판 열쇠를 먼저 받고 제 것을 숨긴 방장은 둘째 판을 정상으로 끝내도 짚는다", async () => {
    const room = await openTable(table);
    hidesHostKeys(room.host as never, ofFirstRound);
    await room.play(() => (room.host.match?.actionLog().length ?? 0) >= 2);
    await room.reload();
    await takesKeysEarly(room);
    expect(await room.verdict()).toEqual([WITHHELD]);
  });

  it("새로고침한 참가자에게 앞 판의 제 열쇠만 빼고 보내면 짚는다", async () => {
    const room = await openTable(table);
    await room.play(() => room.viewOf(room.host)?.roundNumber === 2);
    hidesHostKeys(room.host as never, ofFirstRound);
    await room.reload();
    expect(await room.verdict()).toEqual([WITHHELD]);
  });

  it("정직한 방이면 참가자가 두 판에서 한 번씩 새로고침해도 통과한다", async () => {
    const room = await openTable(table);
    await room.play(() => (room.host.match?.actionLog().length ?? 0) >= 2);
    await room.reload();
    await room.play(() => room.viewOf(room.host)?.roundNumber === 2);
    await room.reload();
    expect(await room.verdict()).toEqual([{ ok: true }]);
  });
});

it("고스톱 암호화방: 앞 판에서 다른 참가자의 열쇠가 나에게만 닿지 않았으면 게임 끝에 방장에게 다시 청해 통과한다", async () => {
  const room = await openTable(TABLES[0] as (typeof TABLES)[number], 2);
  const lost = losesToOne(
    room.guests[1] as never,
    ["host", "g0"],
    "g0",
    (m) =>
      m.k === "keys" && m.reason === "audit" && ofFirstRound(Number(m.deal)),
  );
  expect(await room.verdict()).toEqual([{ ok: true }]);
  expect(lost.count()).toBeGreaterThan(0);
});
