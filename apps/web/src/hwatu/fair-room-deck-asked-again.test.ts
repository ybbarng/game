// @vitest-environment node
// 참가자가 이어진 채 놓친 것을 다시 청한 뒤에도, 방장이 더미를 연 때를 계속 적는다
import { KEY_ASK_MS } from "@game/fair-play";
import { expect, it, vi } from "vitest";

import { slowWelcome } from "@/net/slow-welcome-fixture";

import { type DeckMessage, deckRoom, lateMessages } from "./deck-room-fixture";
import { until } from "./fair-room-fixture";

it("첫 판을 나누는 동안 다시 청해도, 첫 화면부터 더미를 연 때를 적는다", async () => {
  const room = await deckRoom();
  const join = vi.spyOn(room.guest as never, "sendJoin" as never);
  // 참가자가 섞은 것이 늦어, 방장은 첫 판을 다 나누기 전에 환영한다
  const shuffle = lateMessages(
    room.guest.transport as never,
    (message) => message.k !== undefined,
  );
  const started = room.host.start();
  await until(() => room.guest.fair !== null, "섞기 시작");
  room.clock.advance(KEY_ASK_MS);
  expect(join).toHaveBeenCalledTimes(1);
  const welcomed = new Promise<boolean>((resolve) => {
    room.guest.transport.onMessage((message) => {
      if ((message as DeckMessage).t === "welcome")
        resolve(room.host.match === null);
    });
  });
  expect(await welcomed).toBe(true);
  shuffle.arrive();
  await started;

  await room.playTo(3);
  expect(room.noted()).toEqual([0, 1, 2]);
});

it("한꺼번에 여러 번 청해 답을 덜 받아도, 한 판 더에서도 더미를 연 때를 적는다", async () => {
  const room = await deckRoom();
  const { host, guest, audits } = room;
  await host.start();
  await room.playTo(1);
  const { asked, sign } = slowWelcome(host);
  await room.ask();
  await until(asked, "첫 요청에 답하는 중");
  await room.ask();
  await room.ask();
  sign();
  await room.playTo(4);
  expect(room.noted()).toEqual([0, 1, 2, 3]);

  host.abandon();
  await until(() => audits.length === 1, "첫 게임 검증");
  room.asked.length = 0;
  await host.rematch();
  await until(() => guest.match !== null, "새 첫 화면");
  await room.playTo(2);
  expect([room.noted(), room.incidents]).toEqual([[0, 1], []]);
});

it("이어져 있던 방장이 이미 연 더미를 다시 말해도, 처음 들은 걸음이 남는다", async () => {
  const room = await deckRoom();
  await room.host.start();
  await room.playTo(1);
  const [first] = room.asked;
  const again = { ...first, by: { ...first?.by, at: 5 } };
  const { fair } = room.guest as unknown as {
    fair: { receive(message: DeckMessage, from: number): void };
  };
  fair.receive(again, 0);
  expect([room.heard(), room.incidents]).toEqual([0, []]);
});

it("방장이 지난 메시지라고 보낸 더미 요청은, 처음 듣는 것이면 때를 적고 들은 것이면 적지 않는다", async () => {
  const room = await deckRoom();
  const { host, transport } = room;
  await host.start();
  const send = transport.send.bind(transport);
  transport.send = (message, to) => {
    if (message.k !== "deck") return send(message, to);
    room.asked.push(message);
    const relay = { t: "fpRelay", items: [{ from: 0, message }] };
    send(relay, to);
  };
  await room.playTo(3);
  expect(room.noted()).toEqual([0, 1, 2]);

  await room.ask();
  await room.playTo(4);
  expect(room.noted()).toEqual([0, 1, 2, 3]);
});
