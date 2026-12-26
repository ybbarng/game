// @vitest-environment node
/** 원카드 암호화방: 파산한 사람의 패를 다시 섞을 때 누가 새로고침해도, 정직한 사람을 짚지 않고 이어진다 */
import { it } from "vitest";

import {
  goesOn,
  move,
  startScarce,
  toEmptyDeck,
  waitingForHand,
} from "./bankrupt-hand-fixture";
import { reloadGuest, reloadHost } from "./brink-fixture";

it("기다리는 사이 파산한 사람이 새로고침하면, 받은 카드에서 제 패를 다시 세어 연다", async () => {
  const room = await waitingForHand();
  room.guests[0] = reloadGuest(room);
  await goesOn(room);
});

it("파산한 뒤 새로고침하고 나서 다시 섞어도, 제 패를 연다", async () => {
  const room = await startScarce();
  await toEmptyDeck(room, 1);
  room.guests[0] = reloadGuest(room);
  await move(room, () => undefined);
  await goesOn(room);
});

it("기다리는 사이 방장이 새로고침해도 이어진다", async () => {
  const room = await waitingForHand();
  room.lost.back();
  await reloadHost(room);
  await goesOn(room);
});
