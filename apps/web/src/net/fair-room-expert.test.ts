// @vitest-environment node
import { presetRules } from "@game/mighty-engine";
import { expect, it } from "vitest";

import { hostBidsTop, playRounds, setup, until } from "./fair-room-fixture";
import type { AuditResult } from "./guest-room";

it("고수 컴퓨터가 앉은 암호화방에서 한 판을 두면, 참가자가 컴퓨터의 수를 다시 계산해도 모두 같다", async () => {
  // 고수는 남의 패를 짐작하며 화면을 가장 많이 읽는다. 참가자가 기록으로 다시 만든 화면이 방장 것과 조금만 달라도 다른
  // 수가 나와, 정직한 방장이 컴퓨터를 조종한 것으로 짚인다. 4마면 고수 둘이 함께 두고, 5마의 절반 시간에 끝난다
  const { host, guests, incidents } = await setup(
    presetRules("standard4"),
    1,
    undefined,
    undefined,
    undefined,
    2,
  );
  const audits: AuditResult[] = [];
  for (const g of guests) g.on("audit", (r) => audits.push(r));
  await host.start();
  await until(() => guests.every((g) => g.match !== null));
  expect(guests[0]?.lobby?.botLevel).toBe(2);

  expect(await playRounds(host, guests, 1, incidents, hostBidsTop)).toBe(1);
  host.abandon();
  await until(() => audits.length === 1);
  expect(audits).toEqual([{ ok: true }]);
  expect(incidents).toEqual([]);
});
