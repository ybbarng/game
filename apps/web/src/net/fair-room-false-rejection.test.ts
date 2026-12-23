// @vitest-environment node
// 마이티 암호화방: 고친 방장이 참가자가 낸 카드를 거짓으로 거절하면 게임 끝 검증이 짚는다(rejection.ts)
import { presetRules } from "@game/mighty-engine";
import { expect, it } from "vitest";

import { playUntil, setup, until } from "./fair-room-fixture";
import type { AuditResult } from "./guest-room";
import { FALSE_REJECTION } from "./rejection";
import { hostRejects } from "./unopened-round-fixture";

it("마이티: 받아들여야 할 카드를 거절하면 짚는다", async () => {
  const { host, guests } = await setup(presetRules("standard5"), 1);
  const [guest] = guests;
  if (!guest) throw new Error("참가자가 없다");
  const audits: AuditResult[] = [];
  guest.on("audit", (r) => audits.push(r));
  const lies = hostRejects(host, guest, "play");
  await host.start();
  await until(() => guest.match !== null);
  await playUntil(
    host,
    guests,
    () => guest.match?.current().phase === "roundEnd",
  );
  expect(lies.count()).toBe(1);
  host.abandon();
  await until(() => audits.length > 0);
  expect(audits).toEqual([{ ok: false, reason: FALSE_REJECTION }]);
});
