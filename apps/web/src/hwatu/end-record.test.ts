// @vitest-environment node
import { expect, it } from "vitest";

import type { AuditResult } from "@/net/guest-room";

import { until } from "./fair-room-fixture";
import { openTable, TABLES } from "./two-round-fixture";

it.each(TABLES)(
  "$name 암호화방: 마지막 판을 시작하기 전의 기록은 도중에 끝난 게임으로 알린다",
  async (table) => {
    const room = await openTable(table);
    const { host, guest, viewOf } = room;
    const audits: AuditResult[] = [];
    guest().on("audit", (r) => audits.push(r));
    await room.play(() => viewOf(host)?.phase === "roundEnd");
    await until(() => viewOf(guest())?.phase === "roundEnd", "판 끝 화면");
    const inner = host as unknown as { auditMessage(match: unknown): never };
    host.transport.send(inner.auditMessage(host.match));
    await until(() => {
      if (audits.length > 0) return true;
      room.clock.advance(1_000);
      return false;
    }, "게임 끝 검증");
    expect(audits).toEqual([{ ok: true, midway: true }]);
    expect(viewOf(guest())).toMatchObject({
      phase: "gameOver",
      decision: null,
    });
  },
);
