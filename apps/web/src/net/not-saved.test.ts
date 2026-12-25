// @vitest-environment node
// 게임 진행을 탭에 다 남기지 못한 채 새로고침한 참가자가 게임 끝에 듣는 결과
import type { Incident } from "@game/fair-play";
import { heuristicBot } from "@game/mighty-ai";
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { type FairSaved, MOVES_LOST, NOT_SAVED } from "./guest-room";
import { openRoom, type StartRoom } from "./start-room-fixture";

const FOUND: Incident = { seat: 0, reason: "섞기 증명이 맞지 않아요." };

/** 탭에 남긴 것을 이렇게 바꾸고 새로고침한다 */
async function reloadWith(
  room: StartRoom,
  change: (saved: FairSaved) => Partial<FairSaved>,
) {
  const { fairStore } = room.a as unknown as {
    fairStore: { load(): FairSaved; save(saved: FairSaved): void };
  };
  const saved = fairStore.load();
  fairStore.save({ ...saved, ...change(saved) });
  await room.reload("facts");
}

/** 철수가 행동을 `count`개 보내 결과를 들을 때까지 둔다 */
async function play({ host, a }: StartRoom, count: number) {
  await until(() => {
    if (a.match?.sent.length === count && !a.match.awaiting()) return true;
    const mine = host.match?.current();
    if (mine?.decision)
      host.match?.submit(heuristicBot.decide(mine, { seed: 1 }));
    const his = a.match?.current();
    if (his?.decision && !a.match?.awaiting() && a.match?.sent.length !== count)
      a.match?.submit(heuristicBot.decide(his, { seed: 1 }));
    return false;
  }, "철수의 행동");
}

it("모두 확인하지는 못했다고 알리고, 한 번 알린 뒤 다음 게임에서는 알리지 않는다", async () => {
  const room = await openRoom({ fair: true });
  await room.start();
  await reloadWith(room, () => ({ unsaved: true }));
  await room.reload("facts");
  await room.end();
  expect(room.audits).toEqual([{ ok: true, unchecked: NOT_SAVED }]);

  await room.host.rematch();
  await until(() => room.a.match !== null, "다음 게임");
  room.host.abandon();
  await until(() => room.audits.length > 1, "다음 게임의 결과");
  expect(room.audits[1]).toEqual({ ok: true });
});

it("새로고침하기 전에 찾은 문제가 남아 있으면 그 문제를 알린다", async () => {
  const room = await openRoom({ fair: true });
  await room.start();
  await reloadWith(room, () => ({ unsaved: true, foundIncident: FOUND }));
  expect(await room.finish()).toEqual([{ ok: false, reason: FOUND.reason }]);
});

it("일반방에서는 내가 한 행동을 확인하지 못했다고만 알린다", async () => {
  const room = await openRoom();
  await room.start();
  await play(room, 2);
  await reloadWith(room, ({ sent }) => ({
    unsaved: true,
    sent: sent.slice(-1),
    lost: 1,
  }));
  expect(await room.finish()).toEqual([{ ok: true, unchecked: MOVES_LOST }]);
});
