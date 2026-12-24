// @vitest-environment node
/** 화투 암호화방: 더미를 어떤 행동에 쓰는지 알리지 않는 예전 화면의 방장은 짚지 않고, 확인하지 못했다고 알린다 */
import { DECK_STEP_UNKNOWN } from "@game/fair-play";
import { expect, it } from "vitest";

import type { HostRestore } from "@/net/host-store";

import { until } from "./fair-room-fixture";
import {
  MINHWATU,
  reloaded,
  untilFlip,
  waitTooLong,
} from "./late-flip-fixture";

/** 예전 화면은 더미를 어떤 행동에 쓰는지 남기지도 않았다 */
const savedByOldScreen = (restore: HostRestore | null): HostRestore | null =>
  JSON.parse(
    JSON.stringify(restore, (key, value) =>
      key === "by" || key === "promise" ? undefined : value,
    ),
  );

it("예전 화면으로 끝까지 둔 방장", async () => {
  const room = await untilFlip(MINHWATU, 1, { oldScreen: true });
  room.late.release();
  await room.play(room.host, () => room.audits.length > 0);
  expect(room.incidents).toEqual([]);
  expect(room.audits).toEqual([{ ok: true, unchecked: DECK_STEP_UNKNOWN }]);
});

it("뒤집을 카드를 기다리다 새로고침해 새 화면이 된 방장", async () => {
  const room = await untilFlip(MINHWATU, 1, { oldScreen: true });
  const again = reloaded(room, MINHWATU, savedByOldScreen);
  // 다시 이어진 참가자가 답을 듣지 못한 행동을 한 번 더 보낸다
  await until(() => !!again.match?.resumeState().preparing, "다시 보낸 행동");
  await waitTooLong({ ...room, host: again });
  await until(() => room.errors.length > 0, "거절");
  room.late.release();
  await room.play(again, () => room.audits.length > 0);
  expect(room.incidents).toEqual([]);
  expect(room.audits).toEqual([{ ok: true, unchecked: DECK_STEP_UNKNOWN }]);
});
