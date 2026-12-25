// @vitest-environment node
// 시작을 알린 바로 뒤 친구가 모두 끊기면, 컴퓨터하고만 시작하지 않고 돌아올 때까지 기다린다
import { expect, it, vi } from "vitest";

import { resultOf } from "./fold-start-fixture";
import type { GuestMessage, HostMessage } from "./protocol";
import { openRoom, type StartRoom, until } from "./start-room-fixture";

const ROOMS = [
  { name: "일반방", fair: false },
  { name: "암호화방", fair: true },
];

const seat = ({ host }: StartRoom) => host.lobby().seats[1];

/** 비밀 값을 기다리는 시간이 지나고도 방장이 몇 번 더 본다 */
async function waitLonger({ clock }: StartRoom) {
  const now = vi.spyOn(clock, "now");
  clock.advance(1_000);
  now.mockClear();
  await until(() => now.mock.calls.length > 4);
  now.mockRestore();
}

/** 시작을 알리는 순간 철수가 끊겨, 기다리는 시간이 지난 방. `answered`면 철수는 비밀 값을 보냈지만 닿지 않았다 */
async function cutAtStart(fair: boolean, answered = false) {
  const room: StartRoom = await openRoom({
    fair,
    say: (message: HostMessage) => {
      if (message.t === "started" && !answered && !cut) cutOff();
      return message;
    },
  });
  let cut = false;
  const cutOff = () => {
    cut = true;
    room.net.disconnect("a");
  };
  const { transport } = room.a;
  const send = transport.send.bind(transport);
  transport.send = (message, to) => {
    if ((message as GuestMessage).t !== "reveal" || !answered || cut)
      return send(message, to);
    cutOff();
  };
  const starting = resultOf(room.host.start());
  await until(() => cut && seat(room)?.connected === false);
  await waitLonger(room);
  return { room, starting };
}

it.each(
  ROOMS.flatMap((r) => [
    { ...r, when: "시작을 듣기 전에", answered: false },
    { ...r, when: "비밀 값을 보내다", answered: true },
  ]),
)("$name: $when 끊긴 친구가 돌아오면 함께 시작한다", async (table) => {
  const { room, starting } = await cutAtStart(table.fair, table.answered);
  expect(room.host.match).toBeNull();
  room.net.reconnect("a");
  expect(await starting).toBe("시작");
  expect(seat(room)?.kind).toBe("guest");
  await until(() => room.a.match !== null);
  expect(await room.finish()).toEqual([{ ok: true }]);
});

it.each(ROOMS)(
  "$name: 끊긴 친구를 내보내면 기다리지 않고 멈춘다",
  async ({ fair }) => {
    const { room, starting } = await cutAtStart(fair);
    expect(room.host.waitingOn).toBe("dealing");
    room.host.kick(1);
    expect(await starting).toBe("철수를 내보내 게임을 시작하지 못했어요.");
    expect(await resultOf(room.host.start())).toBe("시작");
  },
);

it("친구를 기다리다 방장이 방을 닫으면 시작을 그만둔다", async () => {
  const { room, starting } = await cutAtStart(false);
  room.host.close();
  expect(await starting).toBe("방을 닫아 게임을 시작하지 않았어요.");
  expect(room.host.match).toBeNull();
});

it("비밀 값을 내기 전에 친구가 스스로 나가면 멈춘다", async () => {
  const room: StartRoom = await openRoom({
    say: (message) => {
      if (message.t === "started") queueMicrotask(() => room.a.leave());
      return message;
    },
  });
  const starting = resultOf(room.host.start());
  await until(() => seat(room)?.kind !== "guest");
  expect(await starting).toBe("철수가 나가 게임을 시작하지 못했어요.");
});
