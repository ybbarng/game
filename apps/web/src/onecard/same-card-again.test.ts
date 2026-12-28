// @vitest-environment node
/** 원카드 암호화방: 방장이 앞자리로 돌아온 뒤 모두 전과 똑같이 둔다 */
import type { Action } from "@game/onecard-engine";
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";
import { keepStore } from "@/net/stale-store-fixture";

import {
  type OnecardRoom,
  reloadHost,
  startOnecard,
  stateOf,
  turnShown,
  viewOf,
} from "./brink-fixture";

/** 손에 두 장보다 많고 낼 수 있으면 낸다 */
const choose = (room: Parameters<typeof viewOf>[0]): Action => {
  const { hand, moves } = viewOf(room);
  const play = moves.find((m) => m.type === "play");
  return (hand.length > 2 && play) || { type: "draw" };
};

/** 둘 사람이 `move`를 두고 그 화면이 모두에게 올 때까지 */
async function step(room: OnecardRoom, move?: Action): Promise<Action> {
  const { host, guest } = room;
  await turnShown(host, [guest]);
  const { turn, version } = stateOf(host);
  const mover = turn === 1 ? guest : host;
  const action = move ?? choose(mover);
  expect(mover.match?.submit(action)).toEqual({ ok: true });
  await until(() => viewOf(guest).version > version, "다음 화면");
  return action;
}

it("한 장을 남기는 카드를 똑같이 다시 내면 전에 보낸 행동을 그대로 보내고, 문제없음으로 끝난다", async () => {
  const room = await startOnecard();
  const { guest } = room;
  const before = (hand: number) => async () => {
    await turnShown(room.host, [guest]);
    return stateOf(room.host).turn === 1 && viewOf(guest).hand.length === hand;
  };
  while (!(await before(3)())) await step(room);
  // 진행은 한 차례 뒤에 남는다
  await new Promise((resolve) => setTimeout(resolve, 0));
  keepStore(room.store as never);
  await step(room);
  const hosts = await step(room);
  const lastButOne = viewOf(guest).moves.find((m) => m.type === "play");
  expect(lastButOne).toBeDefined();
  await step(room, lastButOne);
  const sent = [...(guest.match?.sent ?? [])];

  await reloadHost(room);
  // 앞의 것은 참가자 기기가 스스로 다시 보낸다
  await until(() => viewOf(guest).hand.length === 2, "스스로 다시 보냄");
  await step(room, hosts);
  await step(room, lastButOne);
  expect(guest.match?.sent).toEqual(sent);
  room.host.abandon();
  await until(() => room.audits.length > 0, "확인 결과");
  expect(room.audits).toEqual([{ ok: true }]);
});
