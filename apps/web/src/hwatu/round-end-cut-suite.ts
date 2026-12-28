/** 시험 묶음: 화투 암호화방에서 판이 끝나는 순간 끊긴 참가자는, 돌아와 판을 확인하고 정직한 방장을 짚지 않는다 */
import { expect, it } from "vitest";

import { cutsAtRoundLog } from "@/net/round-end-cut-fixture";
import { auditsOf, verdictIn } from "@/net/trick-room-fixture";

import { until } from "./fair-room-fixture";
import { openTable } from "./two-round-fixture";

export function testsRoundEndCut(table: Parameters<typeof openTable>[0]) {
  /** 첫 판이 끝나는 순간 참가자가 끊긴 방 */
  const cutAtEnd = async () => {
    const room = await openTable(table);
    await room.play(cutsAtRoundLog(room));
    await until(() => room.viewOf(room.host)?.phase === "roundEnd", "판 끝");
    return room;
  };

  it("그사이 방장이 「다음 판」을 눌렀어도 판을 확인한다", async () => {
    const room = await cutAtEnd();
    const verified: number[] = [];
    room.guest().on("roundVerified", (round) => verified.push(round));
    expect(room.host.match?.submit({ type: "continue" }).ok).toBe(true);
    room.net.reconnect("g0");
    await until(
      () => verified.length > 0 || room.incidents.length > 0,
      "판 확인",
    );
    expect(room.incidents).toEqual([]);
    expect(verified).toEqual([1]);
  });

  it("그사이 방장이 그만뒀어도 게임 끝 확인을 통과한다", async () => {
    const room = await cutAtEnd();
    const audits = auditsOf(room.guest() as never);
    room.host.abandon();
    room.net.reconnect("g0");
    expect(await verdictIn(room as never, audits)).toEqual([{ ok: true }]);
    expect(room.incidents).toEqual([]);
  });
}
