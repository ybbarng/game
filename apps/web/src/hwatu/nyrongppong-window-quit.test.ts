// @vitest-environment node
/** 다시 열린 응답 창에서 아직 고르지 않았는데 방장이 그만둔다 */
import { expect, it } from "vitest";

import { verdictIn } from "@/net/trick-room-fixture";

import { shown } from "./nyrongppong-reload-guest-fixture";
import { calledThenBack } from "./nyrongppong-window-fixture";

it("창이 열려 있는데 방장이 그만두면 문제없이 마친다", async () => {
  // 씨앗 `w17`에서 참가자가 처음 뽕을 부를 수 있는 창. 방장은 컴퓨터가 카드를 내기 전으로 돌아온다
  const { room, now, log, play } = await calledThenBack("w17", 3, 7, {
    kept: 5,
  });
  await play(() => log() === 7 && shown(now.guest)?.decision != null);
  const { host } = room.now;
  host.abandon();
  await verdictIn({ ...room, host, guests: [now.guest] } as never, now.audits);
  expect(room.incidents).toEqual([]);
  expect(now.audits).toEqual([{ ok: true }]);
});
