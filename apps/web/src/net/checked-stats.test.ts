// @vitest-environment node
/** 마이티 암호화방: 게임 끝 검증이 다시 계산한 판·게임 기록이 참가자가 화면으로 본 것과 같다(`stats/checked.ts`) */
import { presetRules } from "@game/mighty-engine";
import { expect, it } from "vitest";

import { mightyRoomKit } from "@/game/mighty-fair-table";
import { watchStats } from "@/stats/watch-fixture";

import { hostBidsTop, playRounds, setup, until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";

it("마이티: 두 판을 치고 그만두면 다시 계산한 내 기록이 본 것과 같다", async () => {
  const { host, guests, incidents } = await setup(presetRules("standard2"), 1);
  const guest = guests[0] as GuestRoom;
  const stats = watchStats(mightyRoomKit, guest);
  await host.start();
  await until(() => guest.match !== null);
  await playRounds(host, guests, 2, incidents, hostBidsTop);
  await until(() => guest.match?.current().phase === "roundEnd");
  host.abandon();
  await until(() => stats.results.length > 0);
  expect(stats.results).toEqual([{ ok: true }]);
  const { shown, again } = stats.both();
  expect(again.rounds.map((r) => r.id)).toEqual([
    "online:room:1",
    "online:room:2",
  ]);
  expect(again.games.length).toBe(1);
  expect(again).toEqual(shown);
});
