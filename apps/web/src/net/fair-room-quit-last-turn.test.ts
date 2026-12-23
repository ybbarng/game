// @vitest-environment node
// 마이티 암호화방: 열쇠를 모두 공개한 마지막 턴에 그만두기(fair-room-quit.test.ts에서 나눠 동시에 돈다)
import { presetRules } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { playUntil, setup, until } from "./fair-room-fixture";
import type { AuditResult } from "./guest-room";
import { delaysOpeningKeys, shownScreen } from "./unopened-round-fixture";

const ENDED = { phase: "gameOver", busy: null, unopened: false };

describe("마이티 암호화방: 마지막 턴에 그만하기", () => {
  it("끊긴 사람의 열쇠가 끝낸 뒤에 닿아 판이 열리면, 주공이 아닌 참가자도 버린 카드까지 열린 끝 화면을 본다", async () => {
    const { host, guests, incidents } = await setup(
      presetRules("standard5"),
      2,
    );
    const [late, stays] = guests;
    if (!late || !stays) throw new Error("참가자가 없다");
    const audits: AuditResult[] = [];
    stays.on("audit", (r) => audits.push(r));
    const keys = delaysOpeningKeys(late);
    await host.start();
    await until(() => guests.every((g) => g.match !== null));
    // 방장이 주공이다. 마지막 턴이 시작되면 모두 열쇠를 공개하는데 한 사람 것만 오지 않는다
    await playUntil(host, guests, () => keys.count() > 0);
    const discarded = host.match?.current().discarded ?? [];
    expect(discarded).toHaveLength(3);
    await until(() => stays.match?.current().trickIndex === 9);
    host.abandon();
    keys.release();
    // 제한 시간(30초)은 지나지 않는다: 시계를 옮기지 않는다
    await until(() => shownScreen(stays).phase === "gameOver");
    expect(shownScreen(stays)).toEqual(ENDED);
    expect(stays.match?.current().discarded).toEqual(discarded);
    await until(() => audits.length === 1);
    expect(audits).toEqual([{ ok: true }]);
    expect(incidents).toEqual([]);
    expect(shownScreen(host)).toEqual(ENDED);
  });
});
