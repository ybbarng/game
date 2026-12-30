// @vitest-environment node
/** 새로고침한 참가자가 다시 보낸 카드를 기다리는데, 방장이 그 차례보다 앞에서 돌아온다 */
import { expect, it } from "vitest";

import { ONE_ROUND_MINHWATU } from "./dealing-room-fixture";
import { returnedAfterReload } from "./reloaded-host-back-fixture";
import { auditsOf, reloadAndRejoin } from "./trick-room-fixture";

it("돌아온 방장에게 없는 차례의 카드는 보내지 않고, 한 번 더 새로고침해 다시 고르면 게임 끝 확인을 통과한다", async () => {
  const { room, fresh, finish } = await returnedAfterReload(false);
  expect(fresh.match?.rejections).toEqual([]);

  const again = await reloadAndRejoin(ONE_ROUND_MINHWATU as never, room);
  const audits = auditsOf(again);
  await finish(again, audits);
  expect(room.incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true }]);
});
