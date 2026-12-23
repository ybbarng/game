// @vitest-environment node
// 나이롱뽕 암호화방: 판 끝 열쇠가 30초 넘게 늦게 와, 끝 화면을 본 뒤에 판이 열린다(quit-views.ts `LateView`).
// 원카드와 달리 끝 화면에 가릴 카드가 없지만, 늦게 열린 판을 똑같이 견주는지 본다
import { nyrongppongBeginnerBot } from "@game/nyrongppong-ai";
import {
  type NyrongppongState,
  type NyrongppongView,
  STANDARD_RULES,
} from "@game/nyrongppong-engine";
import { describe, expect, it } from "vitest";

import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import {
  delaysOpeningKeys,
  forgeHostViews,
  shownScreen,
} from "@/net/unopened-round-fixture";
import { nyrongppongRoomKit } from "@/nyrongppong/fair-table";
import { ONLINE_CALL_SECONDS, onlineRules } from "@/nyrongppong/settings";

import { playHwatu, setupHwatu, until } from "./fair-room-fixture";

/** 판 끝 열쇠를 한 사람(`late`)이 늦게 내는 사이에 방장이 끝내고, 남은 참가자가 끝 화면을 본 뒤 열쇠가 온다 */
async function keysAfterEnd(
  forge?: (view: NyrongppongView) => NyrongppongView,
) {
  const { host, guests, incidents, verified, clock } = await setupHwatu({
    kit: nyrongppongRoomKit,
    rules: onlineRules({ ...STANDARD_RULES, players: 3, rounds: 1 }),
    guests: 2,
    bot: nyrongppongBeginnerBot,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const [late, stays] = guests;
  if (!late || !stays) throw new Error("참가자가 없다");
  const keys = delaysOpeningKeys(late);
  if (forge)
    forgeHostViews(host, (view) =>
      view.phase === "gameOver"
        ? (forge(view as unknown as NyrongppongView) as never)
        : view,
    );
  await host.start();
  const rooms = [host, ...guests];
  await playHwatu({
    host,
    guests,
    bot: nyrongppongBeginnerBot,
    incidents,
    done: () => keys.count() > 0,
    tick: () => {
      const state = host.match?.rawState() as NyrongppongState | undefined;
      if (state?.phase !== "call") return;
      if (rooms.some((r) => r.fair?.device.busy())) return;
      const views = rooms.map((r) => r.match?.current() as NyrongppongView);
      if (views.some((v) => v?.decision)) return;
      clock.advance(ONLINE_CALL_SECONDS * 1000 + 1);
    },
  });
  host.abandon();
  await until(() => shownScreen(stays).busy === null, "끝낸 화면");
  await until(() => {
    if (shownScreen(stays).phase === "gameOver") return true;
    clock.advance(1_000);
    return false;
  }, "끝 화면");
  keys.release();
  await until(() => verified.length + incidents.length > 0, "늦은 판 검증");
  return { incidents, verified };
}

describe("나이롱뽕 암호화방: 끝 화면을 본 뒤에 판이 열리기", () => {
  it("정직한 방장을 짚지 않는다", async () => {
    const { incidents, verified } = await keysAfterEnd();
    expect(incidents).toEqual([]);
    expect(verified).toContain(1);
  });

  it("고친 방장이 끝 화면의 장 수를 바꿔 보냈으면 짚는다", async () => {
    const { incidents, verified } = await keysAfterEnd((v) => ({
      ...v,
      handCounts: v.handCounts.map((n) => n + 1),
    }));
    expect(verified).toEqual([]);
    expect(incidents[0]?.reason).toMatch(
      /^게임 중 받은 \d+번째 화면이 진짜 카드로 다시 계산한 것과 달라요\.$/,
    );
  });
});
