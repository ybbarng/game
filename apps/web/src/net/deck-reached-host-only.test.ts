// @vitest-environment node
/** 탭이 닫히던 순간 보낸 것이 방장에게만 닿았으면, 돌아온 참가자가 다른 참가자에게 다시 보낸다 */
import { it } from "vitest";

import { isDeck, startPairRoom } from "./late-peer-link-fixture";

it("다음 판의 섞은 덱이 방장에게만 닿고 탭이 닫혔어도, 새로고침한 뒤 멈추지 않고 이어 둔다", async () => {
  const room = await startPairRoom();
  await room.closeSecondOn(isDeck, "host");

  room.reloadSecond();

  await room.expectGoesOn();
});
