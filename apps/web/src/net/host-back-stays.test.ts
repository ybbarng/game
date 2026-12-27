// @vitest-environment node
/** 마이티 암호화방: 돌아온 방장이 전과 다르게 이어 가 멈춘 참가자가 새로고침한다 */
import { UNDONE_DIFFERS } from "@game/fair-play";
import { expect, it } from "vitest";

import { until } from "./fair-room-fixture";
import { asksAgain, BOT_CARD, stopsUnnamed } from "./kill-again-fixture";

it("새로고침해도 까닭을 다시 알리고, 카드를 열어 주지 않는다", async () => {
  const room = await asksAgain();
  await stopsUnnamed(room, () => room.kill(BOT_CARD), false);
  const fresh = room.reloadGuest();
  const found: unknown[] = [];
  fresh.on("incident", ({ seat, reason, own }) => {
    if (own) found.push({ seat, reason });
  });
  const sent: unknown[] = [];
  const { transport } = fresh as unknown as {
    transport: { send(message: { k?: string }, to?: string): void };
  };
  const send = transport.send.bind(transport);
  transport.send = (message, to) => {
    sent.push(message.k);
    send(message, to);
  };
  // 다시 나눈 패를 받을 자리다. 지난 화면까지 모두 처리한다
  await until(() => fresh.fair?.hostSteps.at === 2);
  await fresh.fair?.device.settled();
  // 그 뒤에 다른 것을 찾아도 까닭은 바뀌지 않는다
  fresh.fair?.coordinator.incident({
    seat: 0,
    reason: "방장이 부정을 했어요.",
  });
  expect(found).toEqual([{ seat: null, reason: UNDONE_DIFFERS }]);
  expect(sent).not.toContain("keys");
});
