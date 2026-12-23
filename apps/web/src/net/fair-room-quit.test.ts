// @vitest-environment node
// 마이티 암호화방: 못 여는 카드가 남은 채 그만둔 게임의 끝 화면(하트·화투·원카드는 각 폴더의 fair-room-quit.test.ts)
import { heuristicBot } from "@game/mighty-ai";
import { type PlayerView, presetRules } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { hostBidsTop, setup, until } from "./fair-room-fixture";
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

  it("주공이 버린 카드는 참가자가 열 수 없지만, 교환 뒤에 끝내도 참가자는 끝 화면을 본다", async () => {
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
    const match = host.match;
    if (!match) throw new Error("시작하지 않았다");
    // 방장이 주공이 되어 카드를 버리고 첫 트릭이 시작될 때까지 둔다
    const act = (
      key: string,
      view: PlayerView | undefined,
      submit: (a: never) => void,
    ) => {
      if (!view?.decision) return;
      submit(
        (hostBidsTop(view, key) ??
          heuristicBot.decide(view, { seed: 3 })) as never,
      );
    };
    await until(() => {
      if (match.current().phase === "play") return true;
      act("host", match.current(), (a) => match.submit(a));
      act("g0", guest.match?.current(), (a) => guest.match?.submit(a));
      return false;
    });
    await until(() => guest.match?.current().phase === "play");
    const hand = guest.match?.current().hand ?? [];
    const declarer = match.current();
    const discarded = declarer.discarded ?? [];
    expect([hand.length, declarer.hand.length, discarded.length]).toEqual([
      10, 10, 3,
    ]);
    host.abandon();
    await until(() => audits.length === 1);
    expect(shownScreen(host)).toEqual(ENDED);
    expect(shownScreen(guest)).toEqual(ENDED);
    // 내 손패는 그대로 보이고, 서로의 손패와 주공이 버린 카드는 새로 드러나지 않는다
    expect(guest.match?.current().hand).toEqual(hand);
    expect(shownCards(guest, [...declarer.hand, ...discarded])).toEqual([]);
    expect(shownCards(host, hand)).toEqual([]);
    expect(shownCards(host, discarded)).toEqual(discarded);
    expect(audits).toEqual([{ ok: true }]);
    expect(incidents).toEqual([]);
  });
});
