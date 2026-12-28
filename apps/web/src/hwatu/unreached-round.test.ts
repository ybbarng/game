// @vitest-environment node
/** 고스톱 암호화방: 참가자가 열쇠를 모두 낸 판에 다시 계산이 닿지 못한 경우(나이롱뽕은 unreached-round-nyrongppong.test.ts) */

import { expect, it } from "vitest";
import { losesToOne } from "@/net/unopened-round-fixture";
import { ofFirstRound, openTable, TABLES } from "./two-round-fixture";
import { unreachedRoundSuite } from "./unreached-round-suite";

unreachedRoundSuite(TABLES[0] as (typeof TABLES)[number]);

it("고스톱 암호화방: 앞 판에서 다른 참가자의 열쇠가 나에게만 닿지 않았으면 게임 끝에 방장에게 다시 청해 통과한다", async () => {
  const room = await openTable(TABLES[0] as (typeof TABLES)[number], 2);
  const lost = losesToOne(
    room.guests[1] as never,
    ["host", "g0"],
    "g0",
    (m) =>
      m.k === "keys" && m.reason === "audit" && ofFirstRound(Number(m.deal)),
  );
  expect(await room.verdict()).toEqual([{ ok: true }]);
  expect(lost.count()).toBeGreaterThan(0);
});
