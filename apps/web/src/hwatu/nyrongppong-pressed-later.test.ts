// @vitest-environment node
/** 방장이 응답 창 앞으로 돌아와, 모두 전과 같이 두었지만 방장이 넘기는 때만 달라진 게임의 끝 */
import { expect, it } from "vitest";

import { SCREENS_DIFFER } from "@/net/fair-verify";

import { closedThenBack } from "./nyrongppong-pressed-later-fixture";

it("창이 닫힌 뒤 돌아와 때만 다르게 넘겨도, 게임이 끝까지 이어지고 아무도 짚지 않는다", async () => {
  expect(await closedThenBack(2000)).toEqual({
    spent: [2000, 1001],
    incidents: [],
    audits: [{ ok: true, unchecked: SCREENS_DIFFER }],
  });
});

it("같은 창 앞으로 두 번 돌아와 그때마다 때만 다르게 넘겨도 같다", async () => {
  expect(await closedThenBack(2000, undefined, { thinksAgain: 1500 })).toEqual({
    spent: [1500, 1501],
    incidents: [],
    audits: [{ ok: true, unchecked: SCREENS_DIFFER }],
  });
});
