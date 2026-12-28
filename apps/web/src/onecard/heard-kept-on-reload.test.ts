// @vitest-environment node
/** 원카드 암호화방: 새로고침한 참가자는 방장에게 들은 것과 제가 낸 카드를 그대로 안다 */
import { UNDONE_DIFFERS } from "@game/fair-play";
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { waitingForHand } from "./bankrupt-hand-fixture";
import {
  type OnecardRoom,
  reloadGuest,
  startOnecard,
  stateOf,
  turnShown,
  viewOf,
} from "./brink-fixture";

const storeOf = (room: Pick<OnecardRoom, "guest">) =>
  (
    room.guest as unknown as {
      fairStore: { load(): object; save(saved: object): void };
    }
  ).fairStore;

/** 참가자가 카드를 한 장 낼 때까지 번갈아 둔다 */
async function untilGuestPlays(room: OnecardRoom) {
  for (;;) {
    const { host, guests } = room;
    await turnShown(host, guests);
    const { version, turn } = stateOf(host);
    const mover = [host, ...guests][turn] as (typeof guests)[number];
    const play = viewOf(mover).moves.find((m) => m.type === "play");
    expect(mover.match?.submit(play ?? { type: "draw" })).toEqual({ ok: true });
    await until(() => stateOf(host).version !== version, "다음 걸음");
    if (turn === 1 && play) return turnShown(host, guests);
  }
}

it("들은 걸음과 더미 카드의 주인, 낸 카드를 새로고침한 뒤에도 안다", async () => {
  const room = await startOnecard();
  await untilGuestPlays(room);
  const before = room.guest.fair?.keptHeard;
  expect(before?.discarded).toHaveLength(1);
  // 버린 더미에서 본 때에 바로 남긴다
  expect(storeOf(room).load()).toMatchObject({
    heard: { discarded: before?.discarded },
  });
  const fresh = reloadGuest(room);
  await until(() => fresh.match !== null, "다시 받은 화면");
  await turnShown(room.host, [fresh]);
  expect(fresh.fair?.keptHeard).toEqual(before);
  expect(room.incidents).toEqual([]);
});

it("낸 카드를 다 남기지 못하고 새로고침했으면 손패를 열지 않고 이름 없이 멈춘다", async () => {
  const room = await waitingForHand();
  const store = storeOf(room);
  store.save({ ...store.load(), released: [], unsaved: true });
  const fresh = reloadGuest(room);
  await until(() => room.incidents.length > 0, "멈춤");
  expect(room.incidents[0]).toMatchObject({
    seat: null,
    reason: UNDONE_DIFFERS,
  });
  expect(fresh.fair?.releases.items).toEqual([]);
});
