// @vitest-environment node
// 이어진 채 놓친 것을 다시 받는 참가자는 끊긴 사람이 아니다
import { KEY_ASK_MS } from "@game/fair-play";
import { expect, it } from "vitest";

import { until } from "./fair-room-fixture";
import { TRICK_TABLES, type TrickTable } from "./trick-room-fixture";

it("놓친 것을 다시 받는 동안 낸 끝내기 표도 센다", async () => {
  const { net, host, guests, clock } = await (
    TRICK_TABLES[1] as TrickTable
  ).open(2);
  // 둘째 참가자가 섞기 전에 끊겨, 첫째 참가자는 나누기가 끝나기를 기다린다
  await host.start();
  net.disconnect("g1");
  await until(() => host.lobby().seats[2]?.connected === false);
  clock.advance(60_000);
  await until(() => host.lobby().endVote !== undefined);

  // 방장이 다시 보내는 것이 많아 아직 다 나가지 않았다
  const { transport } = host;
  transport.onceSent = () => {};
  const send = transport.send.bind(transport);
  let answered = false;
  transport.send = (message, to) => {
    if ((message as { t: string }).t === "welcome" && to === "g0")
      answered = true;
    send(message, to);
  };
  clock.advance(KEY_ASK_MS * 16);
  await until(() => answered);
  guests[0]?.vote(false);
  await until(() => (host.lobby().endVote?.votes.length ?? 0) > 0);
  expect(host.lobby().endVote?.votes).toEqual([{ seat: 1, end: false }]);
});
