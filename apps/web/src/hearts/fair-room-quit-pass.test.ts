// @vitest-environment node
// 하트 암호화방: 카드를 넘기는 중에 끊긴 사람을 두고 그만두기(fair-room-quit.test.ts에서 나눠 동시에 돈다)
import type { PlayerView } from "@game/hearts-engine";
import { describe, expect, it } from "vitest";

import type { AuditResult } from "@/net/guest-room";
import {
  neverSends,
  shownCards,
  shownScreen,
} from "@/net/unopened-round-fixture";

import { playUntil, setup, until } from "./fair-room-fixture";

const ENDED = { phase: "gameOver", busy: null, unopened: false };

describe("하트 암호화방: 카드를 넘기는 중에 그만하기", () => {
  it("넘겨받을 카드의 열쇠를 줄 사람이 끊겨 끝내면, 받는 사람은 그 석 장만 뺀 손패로 끝 화면을 본다", async () => {
    const { net, host, guests, incidents } = await setup(2);
    const [gone, stays] = guests;
    if (!gone || !stays) throw new Error("참가자가 없다");
    const audits: AuditResult[] = [];
    stays.on("audit", (r) => audits.push(r));
    neverSends(gone, "handover");
    await host.start();
    await until(() => guests.every((g) => g.match !== null));
    const viewOf = (room: { match: { current(): unknown } | null }) =>
      room.match?.current() as PlayerView | undefined;
    // 첫 판은 왼쪽으로 넘긴다: 끊기는 사람 다음 자리가 남는 참가자다
    expect(viewOf(stays)?.direction).toBe("left");
    expect(stays.seat).toBe((gone.seat as number) + 1);
    const dealt = viewOf(stays)?.hand ?? [];
    expect(dealt).toHaveLength(13);
    const raw = () =>
      (
        host.match as unknown as { rawState(): { round: { phase: string } } }
      ).rawState().round.phase;
    await playUntil(
      host as never,
      guests as never,
      () => raw() === "play",
      incidents,
    );
    net.disconnect("g0");
    host.abandon();
    await until(() => audits.length === 1);
    expect(shownScreen(host)).toEqual(ENDED);
    expect(shownScreen(stays)).toEqual(ENDED);
    const view = viewOf(stays);
    const passed = view?.myPass ?? [];
    expect(passed).toHaveLength(3);
    // 받은 석 장은 열지 못해, 처음 손패에서 넘긴 석 장을 뺀 열 장만 남는다
    const kept = dealt.filter((c) => !passed.includes(c));
    expect([...(view?.hand ?? [])].sort()).toEqual([...kept].sort());
    expect(view?.received).toEqual([]);
    // 남의 손패는 새로 드러나지 않는다
    const others = [host, gone].flatMap((r) => viewOf(r)?.hand ?? []);
    expect(others.length).toBeGreaterThan(0);
    expect(
      shownCards(
        stays,
        others.filter((c) => !passed.includes(c)),
      ),
    ).toEqual([]);
    expect(audits).toEqual([{ ok: true }]);
    expect(incidents).toEqual([]);
  });
});
