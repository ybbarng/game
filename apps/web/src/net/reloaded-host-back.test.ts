// @vitest-environment node
/** 방장이 받아들인 카드를 첫 화면에서 본 참가자(새로고침함)에게, 방장이 그 차례보다 앞에서 돌아온다 */
import { expect, it } from "vitest";

import { returnedAfterReload } from "./reloaded-host-back-fixture";
import { auditsOf } from "./trick-room-fixture";

it("둘 다 전과 같은 카드를 다시 내고 끝까지 두면 게임 끝 확인을 통과한다", async () => {
  const { room, fresh, finish } = await returnedAfterReload(true);
  const audits = auditsOf(fresh);
  await finish(fresh, audits);
  expect(room.incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true }]);
});
