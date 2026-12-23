// @vitest-environment node
// 마이티 암호화방: 마지막 턴에 그만두고 끝 화면까지 본 뒤에야 카드가 다 열린다(guest-room.ts `endLog`)
import { type PlayerView, presetRules } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { playUntil, setup, until } from "./fair-room-fixture";
import {
  delaysOpeningKeys,
  forgeHostViews,
  shownScreen,
} from "./unopened-round-fixture";

/** 한 사람(`late`)의 열쇠가 30초 넘게 오지 않아, 남은 참가자가 끝 화면을 보고 게임 끝 검증까지 마친 뒤에 온다 */
async function keysAfterEnd(forge?: (view: PlayerView) => PlayerView) {
  const { host, guests, incidents, clock } = await setup(
    presetRules("standard5"),
    2,
  );
  const [late, stays] = guests;
  if (!late || !stays) throw new Error("참가자가 없다");
  const verified: number[] = [];
  stays.on("roundVerified", (deal) => verified.push(deal));
  let audits = 0;
  stays.on("audit", () => audits++);
  const keys = delaysOpeningKeys(late);
  if (forge)
    forgeHostViews(host, (view) =>
      view.phase === "gameOver"
        ? (forge(view as unknown as PlayerView) as never)
        : view,
    );
  await host.start();
  await until(() => guests.every((g) => g.match !== null));
  await playUntil(host, guests, () => keys.count() > 0);
  await until(() => stays.match?.current().trickIndex === 9);
  host.abandon();
  await until(() => {
    if (shownScreen(stays).phase === "gameOver" && audits === 1) return true;
    clock.advance(1_000);
    return false;
  });
  keys.release();
  await until(() => verified.length + incidents.length > 0);
  return { incidents, verified };
}

describe("마이티 암호화방: 끝 화면을 본 뒤에 판이 열리기", () => {
  it("정직한 방장을 짚지 않는다", async () => {
    const { incidents, verified } = await keysAfterEnd();
    expect(incidents).toEqual([]);
    expect(verified).toEqual([1]);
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
