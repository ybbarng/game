// @vitest-environment node
// 하트 암호화방: 고친 방장이 참가자가 낸 카드를 거짓으로 거절하면 게임 끝 검증이 짚는다(net/rejection.ts)
import { expect, it } from "vitest";

import type { AuditResult } from "@/net/guest-room";
import { FALSE_REJECTION } from "@/net/rejection";
import { hostRejects } from "@/net/unopened-round-fixture";

import { playUntil, setup, until } from "./fair-room-fixture";

it("하트: 받아들여야 할 카드를 거절하면 짚는다", async () => {
  const { host, guests, incidents } = await setup(1);
  const [guest] = guests;
  if (!guest) throw new Error("참가자가 없다");
  const audits: AuditResult[] = [];
  guest.on("audit", (r) => audits.push(r));
  const lies = hostRejects(host, guest, "play");
  await host.start();
  await until(() => guest.match !== null);
  await playUntil(
    host as never,
    guests as never,
    () => audits.length > 0,
    incidents,
  );
  expect(lies.count()).toBe(1);
  expect(audits).toEqual([{ ok: false, reason: FALSE_REJECTION }]);
});
