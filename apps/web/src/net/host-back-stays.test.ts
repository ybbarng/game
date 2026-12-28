// @vitest-environment node
/** 마이티 암호화방: 방장의 진행이 전과 달라 멈춘 참가자가 새로고침한다 */
import { HOST_CHANGED_STEPS, UNDONE_DIFFERS } from "@game/fair-play";
import { expect, it } from "vitest";

import { until } from "./fair-room-fixture";
import { asksAgain, BOT_CARD, foundBy } from "./kill-again-fixture";

type Room = Awaited<ReturnType<typeof asksAgain>>;

it.each([
  {
    how: "돌아온 방장이 다르게 이어 가",
    act: (room: Room) => room.kill(BOT_CARD),
    stopped: { seat: null, reason: UNDONE_DIFFERS },
  },
  {
    how: "끊긴 적 없는 방장이 알린 걸음을 바꿔",
    act: async (room: Room) => {
      const { transport, fair } = room.host as unknown as {
        transport: { send(message: unknown, to: string): void };
        fair: { history: unknown[] };
      };
      room.kill(room.hand[0]);
      await until(() => room.guest.fair?.hostSteps.at === 2);
      const items = fair.history.filter((_, step) => step !== 1);
      transport.send({ t: "fpHistory", items }, "g0");
    },
    stopped: { seat: 0, reason: HOST_CHANGED_STEPS },
  },
])(
  "$how 멈췄으면 새로고침해도 까닭을 다시 알리고, 카드를 열어 주지 않는다",
  async ({ act, stopped }) => {
    const room = await asksAgain();
    const before = foundBy(room.guest);
    await act(room);
    await until(() => before.length > 0);
    expect(before).toEqual([stopped]);

    const fresh = room.reloadGuest();
    const found = foundBy(fresh);
    const halted: boolean[] = [];
    fresh.on("incident", (n) => halted.push(n.halted));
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
    expect(found).toEqual([stopped]);
    expect(halted).toEqual([true]);
    expect(sent).not.toContain("keys");
  },
);
