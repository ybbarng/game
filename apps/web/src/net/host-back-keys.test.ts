// @vitest-environment node
/** 마이티 암호화방: 참가자의 카드를 죽이겠다고 묻고 답을 받은 방장이, 묻기 앞으로 돌아와 또 묻는다 */
import { expect, it } from "vitest";

import { until } from "./fair-room-fixture";
import { asksAgain, stopsUnnamed } from "./kill-again-fixture";

it("같은 카드를 죽이면 문제가 없다", async () => {
  const { host, hand, kill, verdict } = await asksAgain();
  kill(hand[0]);
  await until(() => host.match?.actionLog().length === 2);
  expect(await verdict()).toEqual([{ ok: true }]);
});

it("참가자의 다른 카드를 죽이면 이름 없이 멈춘다", async () => {
  const room = await asksAgain();
  await stopsUnnamed(room, () => room.kill(room.hand[1]));
});
