// @vitest-environment node
/** 다시 열린 응답 창을 누르지 않고 지나간 게임의 끝 */
import { expect, it } from "vitest";

import { CHOSE_AGAIN } from "@/net/fair-verify";

import { calledThenBack } from "./nyrongppong-window-fixture";

it.each([
  { who: "방장만", together: false },
  { who: "참가자도 함께", together: true },
])(
  "$who 새로고침했고 창이 지나간 뒤 게임이 끝나면, 아무도 짚지 않고 확인하지 못했다고 맺는다",
  async ({ together }) => {
    // 씨앗 `w15`에서 참가자가 뽕을 부를 수 있는 마지막 창
    const { room, now, play } = await calledThenBack("w15", 3, 66, {
      together,
    });
    await play(() => now.audits.length > 0);
    expect(room.incidents).toEqual([]);
    expect(now.audits).toEqual([{ ok: true, unchecked: CHOSE_AGAIN }]);
  },
);
