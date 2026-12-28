// @vitest-environment node
/** 원카드 암호화방: 먹어서 게임을 끝내겠다고 알린 방장의 브라우저가 꺼졌다 살아나, 그 앞에서 이어 한다 */
import { UNDONE_DIFFERS } from "@game/fair-play";
import type { Action } from "@game/onecard-engine";
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";
import { keepStore } from "@/net/stale-store-fixture";
import { delaysOpeningKeys } from "@/net/unopened-round-fixture";

import {
  type OnecardRoom,
  reloadHost,
  startOnecard,
  stateOf,
  toBrink,
  viewOf,
} from "./brink-fixture";

/** 방장이 게임을 끝내는 카드 먹기를 알리고, 그 앞에 남긴 방으로 돌아와 제 차례를 다시 본다 */
async function backBeforeLastDraw(room: OnecardRoom) {
  const held = delaysOpeningKeys(room.guest as never);
  await toBrink(room, { canPlay: true });
  // 진행은 한 차례 뒤에 남는다
  await new Promise((resolve) => setTimeout(resolve, 0));
  keepStore(room.store as never);
  room.host.match?.submit({ type: "draw" });
  await until(() => held.count() > 0);
  const host = await reloadHost(room);
  held.release();
  await until(() => viewOf(host).decision === "turn");
  return host;
}

it("다른 수를 두면 확인에 실패하고 누구도 짚지 않는다", async () => {
  const room = await startOnecard({ bankrupt: true });
  const host = await backBeforeLastDraw(room);
  const { version } = stateOf(host);
  const play = viewOf(host).moves.find((m) => m.type === "play") as Action;
  host.match?.submit(play);
  await until(() => stateOf(host).version !== version);
  host.abandon();
  await until(() => room.audits.length > 0);
  expect(room.audits).toEqual([
    { ok: false, reason: expect.stringContaining(UNDONE_DIFFERS) },
  ]);
});

it("그대로 먹으면 문제없음으로 끝난다", async () => {
  const room = await startOnecard({ bankrupt: true });
  const host = await backBeforeLastDraw(room);
  host.match?.submit({ type: "draw" });
  await until(() => room.audits.length > 0);
  expect(room.audits).toEqual([{ ok: true }]);
});
