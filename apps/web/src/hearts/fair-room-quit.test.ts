// @vitest-environment node
// 하트 멘탈 포커 시험은 섞고 증명하느라 무거워, 시험마다 파일을 나눠 동시에 돈다
import { describe, expect, it } from "vitest";

import type { AuditResult } from "@/net/guest-room";
import { neverSends, shownScreen } from "@/net/unopened-round-fixture";

import { setup, until } from "./fair-room-fixture";

const ENDED = { phase: "gameOver", busy: null, unopened: false };

describe("하트 암호화방: 못 여는 카드가 남은 채 그만하기", () => {
  it("섞는 중에 끊긴 사람을 두고 끝내면 방장과 남은 참가자 모두 끝 화면을 본다", async () => {
    const { net, host, guests, incidents } = await setup(2);
    const [gone, stays] = guests;
    if (!gone || !stays) throw new Error("참가자가 없다");
    const audits: AuditResult[] = [];
    stays.on("audit", (r) => audits.push(r));
    neverSends(gone, "chain");
    await host.start();
    await until(() => stays.fair !== null);
    expect(shownScreen(host).busy).toBe("deal");
    net.disconnect("g0");
    host.abandon();
    await until(() => audits.length === 1);
    expect(shownScreen(host)).toEqual(ENDED);
    expect(shownScreen(stays)).toEqual(ENDED);
    expect(audits).toEqual([{ ok: true }]);
    expect(incidents).toEqual([]);
  });
});
