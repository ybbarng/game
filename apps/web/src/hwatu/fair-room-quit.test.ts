// @vitest-environment node
// 화투 셋은 같은 진행 코드(`HwatuCoordinator`·`HwatuGuestSeat`)를 쓰므로 판이 가장 가벼운 민화투로 본다
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";
import { describe, expect, it } from "vitest";

import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { neverSends, shownScreen } from "@/net/unopened-round-fixture";

import { playHwatu, setupHwatu, until } from "./fair-room-fixture";

const ENDED = { phase: "gameOver", busy: null, unopened: false };

describe("화투 암호화방: 못 여는 카드가 남은 채 그만하기", () => {
  it("둘째 판을 섞는 중에 끊긴 사람을 두고 끝내면 방장과 남은 참가자 모두 섞는 중 표시가 꺼진 끝 화면을 본다", async () => {
    const { net, host, guests, incidents, audits } = await setupHwatu({
      kit: minhwatuRoomKit,
      rules: { ...STANDARD_RULES, players: 3, rounds: 2 },
      guests: 2,
      bot: minhwatuBeginnerBot,
      botLevel: 1,
      HostRoom: HostRoom as never,
      GuestRoom: GuestRoom as never,
    });
    const [gone, stays] = guests;
    if (!gone || !stays) throw new Error("참가자가 없다");
    // 판마다 섞는 덱 번호가 달라, 첫 덱이 아닌 것만 막는다. 다음 판 덱은 앞 판을 두는 동안 미리 섞기도 한다
    let first: number | null = null;
    neverSends(gone, "chain", (deal) => {
      first ??= deal;
      return deal !== first;
    });
    await host.start();
    await until(() => guests.every((g) => g.match !== null), "첫 화면");
    await playHwatu({
      host,
      guests,
      bot: minhwatuBeginnerBot,
      incidents,
      done: () => shownScreen(host).phase === "roundEnd",
    });
    await until(
      () => [host, stays].every((r) => shownScreen(r).busy === "deal"),
      "둘째 판 섞기",
    );
    net.disconnect("g0");
    host.abandon();
    await until(() => audits.length === 1, "게임 끝 검증");
    expect(shownScreen(host)).toEqual(ENDED);
    expect(shownScreen(stays)).toEqual(ENDED);
    expect(audits).toEqual([{ ok: true }]);
    expect(incidents).toEqual([]);
  });
});
