// @vitest-environment node
/** 원카드 암호화방: 다시 섞으려고 연 파산한 사람의 패가 끊김 때문에 누군가에게 닿지 않는다 */
import { KEY_ASK_MS } from "@game/fair-play";
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";
import { losesToOne } from "@/net/unopened-round-fixture";

import {
  goesOn,
  move,
  refills,
  startScarce,
  toEmptyDeck,
  waitingForHand,
} from "./bankrupt-hand-fixture";

it("돌아오면 제 패를 다시 열어 이어진다", async () => {
  const room = await waitingForHand();
  const { net, lost } = room;
  net.disconnect("g0", "self");
  lost.back();
  net.reconnect("g0");
  await goesOn(room);
});

it("다른 참가자에게만 닿지 않으면, 그 참가자가 방장에게 다시 받아 이어진다", async () => {
  const room = await startScarce();
  const { host, guest, clock } = room;
  await toEmptyDeck(room, 1);
  const before = refills(host).length;
  const lost = losesToOne(
    guest as never,
    ["host", "g1"],
    "g1",
    (m) => m.k === "keys" && lost.count() === 0,
  );
  await move(room, () => undefined);
  await until(() => refills(host).length > before, "다시 섞기");
  expect(lost.count()).toBe(1);
  await until(() => {
    clock.advance(KEY_ASK_MS / 10);
    return room.guests.every((g) => refills(g).length > before);
  }, "모두 다시 섞기를 받음");
  await goesOn(room);
});

it("그 사람의 이름이 보이고, 돌아오지 않으면 끝내기 투표가 열린다", async () => {
  const { host, net, clock } = await waitingForHand();
  const shown: number[][] = [];
  host.fair?.coordinator.keyWait?.onChange((devices) => shown.push(devices));
  clock.advance(KEY_ASK_MS);
  expect(shown).toEqual([[1]]);
  net.disconnect("g0");
  await until(() => host.lobby().seats[1]?.connected === false, "끊김");
  clock.advance(60_000);
  expect(host.lobby().endVote).toEqual({ votes: [] });
});
