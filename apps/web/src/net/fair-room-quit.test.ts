// @vitest-environment node
// 마이티 암호화방: 못 여는 카드가 남은 채 그만둔 게임의 끝 화면(하트·화투·원카드는 각 폴더의 fair-room-quit.test.ts,
// 마지막 턴에 그만두기는 fair-room-quit-last-turn.test.ts)
import { presetRules } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { playUntil, setup, until } from "./fair-room-fixture";
import type { AuditResult } from "./guest-room";
import { neverSends, shownCards, shownScreen } from "./unopened-round-fixture";

const ENDED = { phase: "gameOver", busy: null, unopened: false };

describe("마이티 암호화방: 못 여는 카드가 남은 채 그만하기", () => {
  it("섞는 중에 끊긴 사람을 두고 끝내면 방장과 남은 참가자 모두 끝 화면을 본다", async () => {
    const { net, host, guests, incidents } = await setup(
      presetRules("standard5"),
      2,
    );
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

  for (const [who, declarer] of [
    ["방장", "host"],
    ["참가자", "g0"],
  ] as const)
    it(`주공이 ${who}일 때 교환 뒤에 끝내도, 둘 다 제 손패가 있는 끝 화면을 보고 주공이 버린 카드는 주공만 본다`, async () => {
      const { host, guests, incidents } = await setup(
        presetRules("standard5"),
        1,
      );
      const guest = guests[0];
      if (!guest) throw new Error("참가자가 없다");
      const audits: AuditResult[] = [];
      guest.on("audit", (r) => audits.push(r));
      await host.start();
      await until(() => guest.match !== null);
      // 주공이 카드를 버리고 첫 턴이 시작될 때까지 둔다
      await playUntil(
        host,
        guests,
        () =>
          host.match?.current().phase === "play" &&
          guest.match?.current().phase === "play",
        false,
        declarer,
      );
      const [ruling, other] =
        declarer === "host" ? [host, guest] : [guest, host];
      const mine = ruling.match?.current();
      const discarded = mine?.discarded ?? [];
      const rulingHand = mine?.hand ?? [];
      const otherHand = other.match?.current().hand ?? [];
      expect(discarded).toHaveLength(3);
      expect(rulingHand.length).toBeGreaterThan(0);
      expect(otherHand.length).toBeGreaterThan(0);
      host.abandon();
      await until(() => audits.length === 1);
      expect(shownScreen(host)).toEqual(ENDED);
      expect(shownScreen(guest)).toEqual(ENDED);
      expect(ruling.match?.current().hand).toEqual(rulingHand);
      expect(ruling.match?.current().discarded).toEqual(discarded);
      expect(other.match?.current().hand).toEqual(otherHand);
      // 서로의 손패와 주공이 버린 카드는 새로 드러나지 않는다
      expect(shownCards(other, [...rulingHand, ...discarded])).toEqual([]);
      expect(shownCards(ruling, otherHand)).toEqual([]);
      expect(audits).toEqual([{ ok: true }]);
      expect(incidents).toEqual([]);
    });
});
