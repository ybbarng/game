// @vitest-environment node
/** 새로고침한 참가자가 다시 보낸 카드를 기다리는데 방장이 그 차례보다 앞에서 돌아왔고, 참가자는 그 탭에서 이어 한다 */
import { expect, it } from "vitest";

import { returnedAfterReload } from "./reloaded-host-back-fixture";
import { auditsOf } from "./trick-room-fixture";

it("둘 다 전과 같은 카드를 다시 내고 끝까지 두면 게임 끝 확인을 통과한다", async () => {
  const { room, fresh, finish } = await returnedAfterReload(false);
  const audits = auditsOf(fresh);
  await finish(fresh, audits);
  expect(room.incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true }]);
});
