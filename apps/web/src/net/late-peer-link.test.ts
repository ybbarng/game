// @vitest-environment node
/** 두 참가자 사이만 늦게 이어지거나 끊겨도 서로에게 보낸 것이 사라지지 않는다 */
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { opensPlayed, startPairRoom } from "./late-peer-link-fixture";

it("새로고침한 참가자가 카드를 여는 값을 보낸 뒤에 다른 참가자와 이어져도, 멈추지 않고 이어 둔다", async () => {
  const room = await startPairRoom();
  await room.closeSecondOn(opensPlayed);
  let reached = false;
  room.host.transport.onMessage((message, from) => {
    if (from === "g1-again" && opensPlayed(message)) reached = true;
  });

  room.net.keepUnlinked("g0", "g1-again");
  room.reloadSecond();
  await room.playUntil(() => reached);
  room.net.link("g0", "g1-again");

  await room.expectGoesOn();
});

it("두 참가자 사이가 끊겨 카드를 기다리는 동안 끝 화면 없이 끝 기록만 와도, 두 참가자 모두에게 결과가 나온다", async () => {
  const room = await startPairRoom();
  const finished = new Set<number>();
  for (const [i, g] of room.guests.entries())
    g.on("audit", () => finished.add(i));
  let sent = false;
  room.host.transport.onMessage((message) => {
    sent ||= opensPlayed(message);
  });
  room.net.keepUnlinked("g0", "g1");
  await room.playUntil(() => sent);
  const { transport } = room.host;
  const send = transport.send.bind(transport);
  transport.send = (message, to) => {
    if ((message as { t?: string }).t !== "snapshot") send(message, to);
  };

  room.host.abandon();

  await until(() => {
    room.clock.advance(1_000);
    return finished.size === 2;
  }, "게임 끝 결과");
  expect([...finished].sort()).toEqual([0, 1]);
});

it.each([
  ["알아챈 뒤에", true],
  ["알아채기 전에", false],
] as const)(
  "두 참가자 사이만 끊긴 것을 %s 카드를 여는 값을 보냈어도, 다시 이어지면 멈추지 않고 이어 둔다",
  async (_when, noticedFirst) => {
    const room = await startPairRoom();
    let sent = false;
    room.host.transport.onMessage((message) => {
      sent ||= opensPlayed(message);
    });

    room.net.keepUnlinked("g0", "g1");
    if (noticedFirst) room.net.noticeUnlinked("g0", "g1");
    await room.playUntil(() => sent);
    if (!noticedFirst) room.net.noticeUnlinked("g0", "g1");
    room.net.link("g0", "g1");

    await room.expectGoesOn();
  },
);

it("한 참가자가 방장과만 끊긴 사이 다른 참가자와는 이어져 있다가 방장과 다시 이어져도, 멈추지 않고 이어 둔다", async () => {
  const room = await startPairRoom();
  const { net, host } = room;
  const linked = () => host.lobby().seats[2]?.connected;
  let sent = false;
  net.join("watch").onMessage((message) => {
    sent ||= opensPlayed(message);
  });
  await room.playUntil(() => sent);

  net.keepUnlinked("host", "g1");
  net.noticeUnlinked("host", "g1");
  await until(() => linked() === false, "끊김");
  net.link("host", "g1");
  await until(() => linked() === true, "다시 이어짐");

  await room.expectGoesOn();
});
