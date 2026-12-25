// @vitest-environment node
import { expect, it } from "vitest";

import { asksInSecondRound, MIGHTY } from "./resend-fixture";
import { auditsOf, openLongTrickRoom, verdictIn } from "./trick-room-fixture";

it("섞기가 막혀 다시 청하면 다 가진 앞 판의 덱·열쇠·증명은 빼고 받아 판을 잇고, 모두 게임 끝 확인도 그대로 된다", async () => {
  const room = await openLongTrickRoom(MIGHTY, 2);
  const resent = await asksInSecondRound(room);
  expect([...resent].filter((kind) => kind.startsWith("1:"))).toEqual([
    "1:log",
  ]);
  expect(resent).toContain("2:chain");

  const audits = room.guests.map(auditsOf);
  room.host.abandon();
  for (const heard of audits)
    expect(await verdictIn(room, heard)).toEqual([{ ok: true }]);
  expect(room.incidents).toEqual([]);
});
