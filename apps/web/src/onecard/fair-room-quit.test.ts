// @vitest-environment node
// 원카드 암호화방 시험은 판을 섞고 증명하느라 무거워, 시험마다 파일을 나눠 동시에 돈다
import {
  type OnecardState,
  type OnecardView,
  STANDARD_ONECARD_RULES,
} from "@game/onecard-engine";
import { describe, expect, it } from "vitest";

import { setupHwatu, until } from "@/hwatu/fair-room-fixture";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import {
  neverSends,
  shownCards,
  shownScreen,
} from "@/net/unopened-round-fixture";

import { onecardBotFor, toKitBot } from "./bots";
import { onecardRoomKit } from "./fair-table";

const ENDED = { phase: "over", busy: null, unopened: false };

describe("원카드 암호화방: 못 여는 카드가 남은 채 그만하기", () => {
  it("먹은 카드의 열쇠를 줄 사람이 끊겨 끝내면, 먹은 사람은 그 카드만 뺀 손패로 끝 화면을 본다", async () => {
    const { net, host, guests, incidents, audits, clock } = await setupHwatu({
      kit: onecardRoomKit,
      rules: { ...STANDARD_ONECARD_RULES, players: 3 },
      guests: 2,
      bot: toKitBot(onecardBotFor(1)),
      botLevel: 1,
      HostRoom: HostRoom as never,
      GuestRoom: GuestRoom as never,
    });
    const [gone, stays] = guests;
    if (!gone || !stays) throw new Error("참가자가 없다");
    await host.start();
    await until(() => guests.every((g) => g.match !== null), "첫 화면");
    const match = host.match;
    if (!match) throw new Error("시작하지 않았다");
    const viewOf = (m: { current(): unknown } | null) =>
      m?.current() as OnecardView | undefined;
    // 남는 참가자 차례까지 나머지 둘이 둔다
    await until(() => {
      if (viewOf(stays.match)?.decision === "turn") return true;
      for (const m of [match, gone.match]) {
        const view = viewOf(m);
        if (view?.decision === "turn")
          m?.submit(
            view.moves.find((a) => a.type === "play") ?? { type: "draw" },
          );
      }
      clock.advance(20);
      return false;
    }, "참가자 차례");
    const hand = viewOf(stays.match)?.hand ?? [];
    const seat = stays.seat as number;
    neverSends(gone, "keys");
    expect(stays.match?.submit({ type: "draw" }).ok).toBe(true);
    const drawn = () =>
      (match.rawState() as OnecardState).hands[seat]?.length ?? 0;
    await until(() => drawn() > hand.length, "카드 먹기");
    net.disconnect("g0");
    host.abandon();
    // 방장은 청구 통로가 닫히길 기다린 뒤 게임 끝 기록을 보낸다. 그 시계를 옮긴다
    await until(() => {
      if (audits.length === 1) return true;
      clock.advance(500);
      return false;
    }, "게임 끝 검증");
    expect(shownScreen(host)).toEqual(ENDED);
    expect(shownScreen(stays)).toEqual(ENDED);
    expect(viewOf(stays.match)?.hand).toEqual(hand);
    // 끝 화면은 내 손패를 결과에서 그린다
    const result = viewOf(stays.match)?.result;
    expect(result?.hands[seat]).toEqual(hand);
    expect(result?.hands.filter((_, s) => s !== seat)).toEqual([null, null]);
    expect(viewOf(stays.match)?.handCounts[seat]).toBe(drawn());
    // 남의 손패는 새로 드러나지 않는다
    const others = [match, gone.match].flatMap((m) => viewOf(m)?.hand ?? []);
    expect(others.length).toBeGreaterThan(0);
    expect(shownCards(stays, others)).toEqual([]);
    expect(shownCards(host, hand)).toEqual([]);
    expect(audits).toEqual([{ ok: true }]);
    expect(incidents).toEqual([]);
  });
});
