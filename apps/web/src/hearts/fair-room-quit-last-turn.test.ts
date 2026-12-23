// @vitest-environment node
// 하트 암호화방: 열쇠를 모두 공개한 마지막 턴에 그만두기(fair-room-quit.test.ts에서 나눠 동시에 돈다)
import { describe, expect, it } from "vitest";

import type { AuditResult } from "@/net/guest-room";
import { delaysOpeningKeys, shownScreen } from "@/net/unopened-round-fixture";

import { playUntil, setup, until } from "./fair-room-fixture";

const ENDED = { phase: "gameOver", busy: null, unopened: false };

describe("하트 암호화방: 마지막 턴에 그만하기", () => {
  it("끊긴 사람의 열쇠가 끝낸 뒤에 닿아 판이 열려도 남은 참가자는 끝 화면을 보고 정직한 방장을 짚지 않는다", async () => {
    const { host, guests, incidents } = await setup(2);
    const [late, stays] = guests;
    if (!late || !stays) throw new Error("참가자가 없다");
    const audits: AuditResult[] = [];
    stays.on("audit", (r) => audits.push(r));
    const keys = delaysOpeningKeys(late);
    await host.start();
    await until(() => guests.every((g) => g.match !== null));
    await playUntil(
      host as never,
      guests as never,
      () => keys.count() > 0,
      incidents,
    );
    host.abandon();
    keys.release();
    await until(() => audits.length === 1);
    await until(() => shownScreen(stays).phase === "gameOver");
    expect(shownScreen(stays)).toEqual(ENDED);
    expect(shownScreen(host)).toEqual(ENDED);
    expect(audits).toEqual([{ ok: true }]);
    expect(incidents).toEqual([]);
  });
});
