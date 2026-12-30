// @vitest-environment node
/** 다시 열린 응답 창이 지나가 게임이 끝난다 */
import { expect, it } from "vitest";

import { CHOSE_AGAIN } from "@/net/fair-verify";
import { verdictIn } from "@/net/trick-room-fixture";
import { losesUntilBack } from "@/net/unopened-round-fixture";

import { shown } from "./nyrongppong-reload-guest-fixture";
import { calledThenBack } from "./nyrongppong-window-fixture";

it("게임이 끝난 화면까지만 받고 새로고침해도, 아무도 짚지 않고 확인하지 못했다고 맺는다", async () => {
  // 씨앗 `w15`의 이 창 다음은 게임 끝이다
  const { room, now, play, reload } = await calledThenBack("w15", 3, 66);
  const { host } = room.now;
  const lost = losesUntilBack(host as never, ({ t }) => t === "audit");
  await play(() => shown(now.guest)?.phase === "gameOver");
  expect(now.audits).toEqual([]);
  room.net.disconnect("g0");
  lost.back();
  await reload();
  await verdictIn({ ...room, host, guests: [now.guest] } as never, now.audits);
  expect(room.incidents).toEqual([]);
  expect(now.audits).toEqual([{ ok: true, unchecked: CHOSE_AGAIN }]);
});
