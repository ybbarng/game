// @vitest-environment node
/** 참가자 기기가 더미 요청을 받아 두고 아직 처리하지 못한 사이 방장이 돌아온 게임의 끝 */
import { expect, it } from "vitest";

import { SCREENS_DIFFER } from "@/net/fair-verify";

import { closedThenBack } from "./nyrongppong-pressed-later-fixture";

it("처리하지 못한 더미 요청을 누른 때만 달리 다시 들어도 확인하지 못한 게임이다", async () => {
  expect(await closedThenBack(2000, undefined, { deckWaits: true })).toEqual({
    spent: [2000, 1001],
    incidents: [],
    audits: [{ ok: true, unchecked: SCREENS_DIFFER }],
  });
});
