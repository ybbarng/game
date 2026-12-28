// @vitest-environment node
/** 마이티 암호화방: 참가자의 카드를 죽이겠다고 묻고 답을 받은 방장이, 묻기 앞으로 돌아와 묻지 않고 컴퓨터의 카드를 죽인다 */
import { it } from "vitest";

import { until } from "./fair-room-fixture";
import { asksAgain, BOT_CARD, stopsUnnamed } from "./kill-again-fixture";

it("이어진 참가자는 이름 없이 멈춘다", async () => {
  const room = await asksAgain();
  await stopsUnnamed(room, () => room.kill(BOT_CARD));
});

it("그 뒤에 이어진 참가자도 이름 없이 멈춘다", async () => {
  const room = await asksAgain({ away: true });
  await stopsUnnamed(room, async () => {
    room.kill(BOT_CARD);
    await until(() => room.host.match?.actionLog().length === 2);
    room.guestJoins();
  });
});
