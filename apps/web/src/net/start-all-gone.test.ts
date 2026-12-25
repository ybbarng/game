// @vitest-environment node
// 시작을 알린 바로 뒤 친구의 연결이 모두 끊기면, 컴퓨터하고만 시작하지 않고 돌아올 때까지 기다린다
import { expect, it } from "vitest";

import {
  hideHostTab,
  holdReveal,
  resultOf,
  waitLonger,
} from "./fold-start-fixture";
import type { GuestMessage, HostMessage } from "./protocol";
import { inside, openRoom, type StartRoom, until } from "./start-room-fixture";
import type { MemoryNetwork } from "./transport";

type Noticed = NonNullable<Parameters<MemoryNetwork["disconnect"]>[1]>;

const ROOMS = [
  { name: "일반방", fair: false },
  { name: "암호화방", fair: true },
];

const seat = ({ host }: StartRoom) => host.lobby().seats[1];

/**
 * 시작을 알리는 순간 철수가 끊겨, 기다리는 시간이 지난 방. `answered`면 철수는 비밀 값을 보냈지만 닿지 않았다. `noticed`는
 * 끊긴 것을 아는 쪽이다
 */
async function cutAtStart(
  fair: boolean,
  { answered = false, noticed = "both" as Noticed } = {},
) {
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
    room.net.disconnect("a", noticed);
  };
  const { transport } = room.a;
  const send = transport.send.bind(transport);
  transport.send = (message, to) => {
    if ((message as GuestMessage).t !== "reveal" || !answered || cut)
      return send(message, to);
    cutOff();
  };
  const starting = resultOf(room.host.start());
  await until(() => cut && seat(room)?.connected === (noticed !== "both"));
  await waitLonger(room.clock);
  return { room, starting };
}

it.each(
  ROOMS.flatMap((r) => [
    { ...r, when: "시작을 듣기 전에", answered: false },
    { ...r, when: "비밀 값을 보내다", answered: true },
  ]),
)("$name: $when 끊긴 친구가 돌아오면 함께 시작한다", async (table) => {
  const { room, starting } = await cutAtStart(table.fair, table);
  expect(room.host.match).toBeNull();
  expect(room.host.silenceText).toBe(
    "철수가 돌아오지 않으면 내보내고 다시 시작할 수 있어요.",
  );
  room.net.reconnect("a");
  expect(await starting).toBe("시작");
  expect(seat(room)?.kind).toBe("guest");
  await until(() => room.a.match !== null);
  expect(await room.finish()).toEqual([{ ok: true }]);
});

it.each(
  ROOMS.flatMap((r) => [
    { ...r, who: "아무도 몰라도", noticed: "none" as const },
    { ...r, who: "친구만 알아도", noticed: "self" as const },
  ]),
)("$name: 끊긴 것을 $who 돌아올 때까지 기다린다", async ({ fair, noticed }) => {
  const { room, starting } = await cutAtStart(fair, {
    answered: true,
    noticed,
  });
  expect(room.host.match).toBeNull();
  expect(room.host.silenceText).toBe(
    "철수가 답하지 않으면 내보내고 다시 시작할 수 있어요.",
  );
  room.net.reconnect("a");
  expect(await starting).toBe("시작");
  expect(room.host.silenceText).toBeNull();
  await until(() => room.a.match !== null);
  expect(await room.finish()).toEqual([{ ok: true }]);
});

it.each(
  ROOMS.flatMap((r) => [
    { ...r, seen: "끊긴", noticed: "both" as const },
    { ...r, seen: "끊긴 것을 아직 모르는", noticed: "none" as const },
  ]),
)(
  "$name: $seen 친구를 내보내면 기다리지 않고 멈춘다",
  async ({ fair, noticed }) => {
    const { room, starting } = await cutAtStart(fair, { noticed });
    expect(room.host.waitingOn).toBe("dealing");
    expect(room.host.dealingWaitsFor).toEqual([1]);
    room.host.kick(1);
    expect(await starting).toBe("철수를 내보내 게임을 시작하지 못했어요.");
    expect(await resultOf(room.host.start())).toBe("시작");
  },
);

const CLOSED = "방을 닫아 게임을 시작하지 않았어요.";

it("친구를 기다리다 방장이 방을 닫으면 시작을 그만둔다", async () => {
  const { room, starting } = await cutAtStart(false);
  room.host.close();
  expect(await starting).toBe(CLOSED);
  expect(room.host.match).toBeNull();
});

it.each([
  { when: "친구가 답하기 전에", answers: false },
  { when: "친구가 답한 바로 뒤", answers: true },
])("$when 방을 닫으면 닫힌 방에서 시작하지 않는다", async ({ answers }) => {
  const room = await openRoom();
  const reveal = holdReveal(room.a);
  const starting = resultOf(room.host.start());
  await until(reveal.sent);
  const showTab = await hideHostTab();
  if (answers) reveal.send();
  const { guests } = inside(room.host) as unknown as {
    guests: Map<number, { secret: string | null }>;
  };
  await until(() => (guests.get(1)?.secret != null) === answers);
  room.host.close();
  showTab();
  expect(await starting).toBe(CLOSED);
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
