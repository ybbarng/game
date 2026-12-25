// @vitest-environment node
import { minhwatuIntermediateBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";
import { expect, it } from "vitest";

import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";

import { playHwatu, setupHwatu, until } from "./fair-room-fixture";

// 도중에 그만둔 새 게임의 검증은 `fair-room-rematch.test.ts`가 본다
it("화투 암호화방: 한 판 더로 이은 새 게임을 끝까지 치면 그만두지 않아도 저절로 검증한다", async () => {
  const { host, guests, incidents, audits } = await setupHwatu({
    kit: minhwatuRoomKit,
    rules: { ...STANDARD_RULES, rounds: 1 },
    guests: 1,
    bot: minhwatuIntermediateBot,
    botLevel: 1,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  await host.start();
  await until(() => guests.every((g) => g.match !== null), "첫 화면");
  host.abandon();
  await until(() => audits.length === 1, "첫 게임 검증");

  await host.rematch();
  await until(
    () => guests.every((g) => g.gameNo === 2 && g.match !== null),
    "새 게임 첫 화면",
  );
  await playHwatu({
    host,
    guests,
    bot: minhwatuIntermediateBot,
    incidents,
    done: () => audits.length === 2,
    ms: 10_000,
  });
  expect(audits).toEqual([{ ok: true }, { ok: true }]);
  expect(incidents).toEqual([]);
});
