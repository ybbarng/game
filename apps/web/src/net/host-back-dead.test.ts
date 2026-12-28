// @vitest-environment node
/** 마이티 암호화방: 참가자를 죽인 방장이 죽이기 앞으로 돌아와, 이미 죽은 참가자의 같은 카드를 또 묻는다 */
import { UNDONE_DIFFERS } from "@game/fair-play";
import { expect, it } from "vitest";

import { asksAgain, stopsUnnamed } from "./kill-again-fixture";

it("참가자와 방장 모두 이름 없는 까닭을 보고, 방장이 게임을 끝낼 수 있다", async () => {
  const room = await asksAgain({ died: true });
  const told: unknown[] = [];
  room.host.onIncident(({ seat, reason }) => told.push({ seat, reason }));
  await stopsUnnamed(room, () => room.kill(room.hand[0]));
  expect(told).toEqual([{ seat: null, reason: UNDONE_DIFFERS }]);
});
