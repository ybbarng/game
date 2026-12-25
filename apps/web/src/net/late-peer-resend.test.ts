// @vitest-environment node
/** 다른 참가자에게 다시 보내는 것: 언제 보내고, 무엇은 보내지 않나 */
import { expect, it } from "vitest";

import { type AnyGuest, until } from "@/hwatu/fair-room-fixture";

import { RESEND_MS } from "./guest-room";
import { opensPlayed, startPairRoom } from "./late-peer-link-fixture";
import { fairGameOf, isFairMessage } from "./protocol";

type Room = Awaited<ReturnType<typeof startPairRoom>>;

/** 첫째 참가자가 둘 차례까지 둔다 */
const untilFirstTurn = (room: Room) =>
  room.playUntil(
    () =>
      (room.guests[0]?.match?.current() as { decision?: unknown } | undefined)
        ?.decision != null,
  );

/** `to`가 `from`에게서 받는 메시지를 모은다 */
const heard = (room: Room, to: number, from: string): unknown[] => {
  const messages: unknown[] = [];
  room.guests[to]?.transport.onMessage((message, peer) => {
    if (peer === from) messages.push(message);
  });
  return messages;
};

it("다른 참가자가 새 연결로 돌아온 것을 옛 연결이 끊긴 것보다 먼저 알아도, 그사이 보낸 것을 다시 보낸다", async () => {
  const room = await startPairRoom();
  await untilFirstTurn(room);
  // 첫째 참가자에게 대기실 소식만 늦게 닿는다.
  const first = room.guests[0] as unknown as {
    onMessage(message: unknown, from: string): Promise<void>;
  };
  const receive = first.onMessage.bind(first);
  const late: (() => void)[] = [];
  first.onMessage = async (message, from) => {
    if ((message as { t?: string }).t === "lobby")
      late.push(() => void receive(message, from));
    else await receive(message, from);
  };
  room.net.keepUnlinked("g0", "g1");
  room.net.keepUnlinked("g0", "g1-again");
  room.reloadSecond();
  await until(() => room.guests[1]?.match != null, "돌아온 참가자의 화면");
  let sent = false;
  room.host.transport.onMessage((message, from) => {
    if (from === "g0" && opensPlayed(message)) sent = true;
  });
  await room.playUntil(() => sent);

  first.onMessage = receive;
  for (const deliver of late) deliver();
  room.net.link("g0", "g1-again");
  room.net.noticeUnlinked("g0", "g1");

  await room.expectGoesOn();
});

it("카드를 여는 값이 방장에게만 닿고 탭이 닫혔어도, 새로고침한 뒤 멈추지 않고 이어 둔다", async () => {
  const room = await startPairRoom();
  await room.closeSecondOn(opensPlayed, "host");
  room.reloadSecond();
  await room.expectGoesOn();
});

it("방장이 내가 보냈다며 돌려준 것은 다른 참가자에게 보내지 않는다", async () => {
  const room = await startPairRoom();
  const got = heard(room, 0, "g1");
  let real: Record<string, unknown> | null = null;
  room.host.transport.onMessage((message, from) => {
    if (from === "g1" && opensPlayed(message))
      real ??= message as Record<string, unknown>;
  });
  await room.playUntil(() => real !== null);
  const { keys } = real as unknown as { keys: [number, string][] };
  const never = {
    ...(real as unknown as object),
    keys: keys.map(([slot]) => [slot, "5b8e21c07d9f4a36"]),
  };

  const second = room.guests[1] as AnyGuest;
  (room.host as unknown as { send(m: unknown, to: string): void }).send(
    { t: "fpRelay", items: [{ from: second.seat, message: never }] },
    "g1",
  );
  room.net.noticeUnlinked("g0", "g1");
  room.net.link("g0", "g1");

  await room.expectGoesOn();
  expect(got).not.toContainEqual(never);
});

it("다른 참가자에게 보내던 것이 사라지면, 조금 뒤 그 사람에게 다시 보낸다", async () => {
  const room = await startPairRoom();
  await untilFirstTurn(room);
  const { transport } = room.guests[0] as AnyGuest;
  const send = transport.send.bind(transport);
  const lost: unknown[] = [];
  transport.send = (message, to) => {
    if (to !== undefined || lost.length > 0 || !opensPlayed(message))
      return send(message, to);
    lost.push(message);
    send(message, "host");
  };
  await room.playUntil(() => lost.length > 0);

  room.net.failSend("g0", "g1", lost[0]);
  room.clock.advance(RESEND_MS);

  await room.expectGoesOn();
});

it.each([
  ["아무도 모르게", "none"],
  ["끊긴 사람만 알게", "self"],
] as const)(
  "참가자가 %s 끊겼다 이어지면, 그사이 다른 참가자가 보낸 것을 그 사람에게서 다시 받는다",
  async (_how, noticed) => {
    const room = await startPairRoom();
    let sent: unknown = null;
    room.host.transport.onMessage((message, from) => {
      if (from === "g1" && opensPlayed(message)) sent ??= message;
    });
    const second = room.guests[1] as AnyGuest;
    await room.playUntil(
      () =>
        (second.match?.current() as { decision?: unknown } | undefined)
          ?.decision != null,
    );
    const got = heard(room, 0, "g1");
    room.net.disconnect("g0", noticed);
    await room.playUntil(() => sent !== null);
    expect(got.filter(opensPlayed)).toEqual([]);

    room.net.reconnect("g0");
    await until(() => got.some(opensPlayed), "다시 보낸 것");

    expect(got).toContainEqual(sent);
    await room.expectGoesOn();
  },
);

it("한 판 더에서 다시 이어진 참가자에게 앞 게임 것을 보내지 않는다", async () => {
  const room = await startPairRoom();
  let sent = false;
  room.host.transport.onMessage((message, from) => {
    if (from === "g0" && opensPlayed(message)) sent = true;
  });
  await room.playUntil(() => sent);
  const finished = new Set<number>();
  for (const [i, g] of room.guests.entries())
    g.on("audit", () => finished.add(i));
  room.host.abandon();
  await until(() => finished.size === 2, "앞 게임의 결과");
  await room.host.rematch();
  await until(
    () => room.guests.every((g) => g.gameNo === 2 && g.match != null),
    "새 게임의 화면",
  );

  const got = heard(room, 1, "g0");
  room.net.noticeUnlinked("g0", "g1");
  room.net.link("g0", "g1");
  await until(() => got.some(isFairMessage), "다시 보낸 것");

  const games = got.filter(isFairMessage).map(fairGameOf);
  expect([...new Set(games)]).toEqual([2]);
});
