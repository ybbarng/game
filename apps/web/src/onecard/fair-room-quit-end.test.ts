// @vitest-environment node
// 원카드 암호화방: 판 끝 열쇠를 모두 공개하는 사이에 그만두기(fair-room-quit.test.ts에서 나눠 동시에 돈다)
import {
  type OnecardState,
  type OnecardView,
  STANDARD_ONECARD_RULES,
} from "@game/onecard-engine";
import { describe, expect, it } from "vitest";

import { setupHwatu, until } from "@/hwatu/fair-room-fixture";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { delaysOpeningKeys, shownScreen } from "@/net/unopened-round-fixture";

import { onecardBotFor, toKitBot } from "./bots";
import { onecardFair } from "./fair";
import { onecardFairTableOf } from "./fair-table";
import { type OnecardKit, onecardKit } from "./kit";

/** 특수 카드 없는 짧은 덱: 손패 5·5·5, 펼칠 카드 1, 더미 5라 판이 금방 끝난다 */
const SHORT = ["H", "D", "S"].flatMap((suit) =>
  ["3", "4", "5", "6", "8", "9", "10"].map((rank) => `${suit}${rank}`),
);
const shortKit: OnecardKit = {
  ...onecardKit,
  fairTable: onecardFairTableOf({ ...onecardFair, deckCards: SHORT as never }),
};
const ENDED = { phase: "over", busy: null, unopened: false };

describe("원카드 암호화방: 판 끝 열쇠를 공개하는 사이에 그만하기", () => {
  it("끊긴 사람의 열쇠가 끝낸 뒤에 닿아 덱이 열리면, 모두의 손패가 열린 끝 화면을 보고 정직한 방장을 짚지 않는다", async () => {
    const { host, guests, incidents, audits, clock } = await setupHwatu({
      kit: shortKit,
      rules: {
        ...STANDARD_ONECARD_RULES,
        players: 3,
        handSize: 5,
        endOnFirst: true,
      },
      guests: 2,
      bot: toKitBot(onecardBotFor(1)),
      botLevel: 1,
      HostRoom: HostRoom as never,
      GuestRoom: GuestRoom as never,
    });
    const [late, stays] = guests;
    if (!late || !stays) throw new Error("참가자가 없다");
    const keys = delaysOpeningKeys(late);
    await host.start();
    await until(() => guests.every((g) => g.match !== null), "첫 화면");
    const match = host.match;
    if (!match) throw new Error("시작하지 않았다");
    const viewOf = (m: { current(): unknown } | null) =>
      m?.current() as OnecardView | undefined;
    // 모두 낼 수 있으면 낸다. 게임이 끝나는 걸음 앞에서 모두 열쇠를 공개하는데 한 사람 것만 오지 않는다
    await until(() => {
      if (keys.count() > 0) return true;
      for (const m of [match, late.match, stays.match]) {
        const view = viewOf(m);
        if (view?.decision === "turn")
          m?.submit(
            view.moves.find((a) => a.type === "play") ?? { type: "draw" },
          );
      }
      return false;
    }, "판 끝 열쇠");
    host.abandon();
    await until(
      () => (match.rawState() as OnecardState).phase === "over",
      "그만두기",
    );
    // 끝낸 화면이 닿은 뒤에 열쇠가 온다
    await until(
      () => stays.fair !== null && shownScreen(stays).busy === null,
      "끝낸 화면",
    );
    keys.release();
    await until(() => {
      if (audits.length === 2) return true;
      clock.advance(100);
      return false;
    }, "게임 끝 검증");
    await until(() => viewOf(stays.match)?.phase === "over", "끝 화면");
    expect(audits).toEqual([{ ok: true }, { ok: true }]);
    expect(incidents).toEqual([]);
    expect(shownScreen(stays)).toEqual(ENDED);
    const view = viewOf(stays.match) as OnecardView;
    expect(view.retired).toBe(true);
    expect(view.result?.hands.map((h) => h?.length)).toEqual(view.handCounts);
  });
});
