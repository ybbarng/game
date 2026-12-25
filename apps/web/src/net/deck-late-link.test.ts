// @vitest-environment node
/** 섞은 덱을 보내다 탭이 닫힌 참가자가 방장과 먼저 이어지고 다른 참가자와는 늦게 이어진다 */
import { it } from "vitest";

import { isDeck, startPairRoom } from "./late-peer-link-fixture";

it("다시 보낸 섞은 덱이 나간 뒤에 다른 참가자와 이어져도, 멈추지 않고 이어 둔다", async () => {
  const room = await startPairRoom();
  await room.closeSecondOn(isDeck);
  let reached = false;
  room.host.transport.onMessage((message, from) => {
    if (from === "g1-again" && isDeck(message)) reached = true;
  });

  room.net.keepUnlinked("g0", "g1-again");
  room.reloadSecond();
  await room.playUntil(() => reached);
  room.net.link("g0", "g1-again");

  await room.expectGoesOn();
});
