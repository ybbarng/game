import { describe, expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";
import type { ClaimsResolved } from "@/net/claim";
import { HOST_PING_MS } from "@/net/claim-hub";
import { cryptoIdle } from "@/net/crypto-idle-fixture";

import { reloadHost, startOnecard } from "./brink-fixture";

/** 누르고 있기 확인: 누른 뒤 이만큼 지나 외침을 보낸다(ms) */
const HOLD = 150;

describe("원카드: 새로고침한 방장의 외침", () => {
  it("돌아와 다시 본 판에 외치면 그때부터 잰 반응 시간을 받아들인다", async () => {
    const room = await startOnecard();
    const { clock, guest, incidents } = room;
    const resolved: ClaimsResolved[] = [];
    guest.claims?.onResolved((r) => resolved.push(r));
    /** 참가자의 핑이 한 번 오간다 */
    const ping = async () => {
      clock.advance(HOST_PING_MS);
      await cryptoIdle();
    };
    // 참가자는 이 판을 4초 동안 보고 있었다
    for (let i = 0; i < 8; i++) await ping();

    const host = await reloadHost(room);
    const seen = host.claims?.latestSeen() ?? null;
    expect(seen).toBe(guest.claims?.latestSeen());
    await ping();
    const rtMs = HOST_PING_MS - HOLD;
    host.claims?.claim({}, { seen: seen as number, rtMs });
    clock.advance(1_000);
    await until(() => resolved.length === 1, "발표");

    expect(resolved[0]?.race?.rt).toEqual([rtMs]);
    expect(incidents).toEqual([]);
  });
});
