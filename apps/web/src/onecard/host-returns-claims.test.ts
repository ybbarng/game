// @vitest-environment node
/** 원카드 일반방: 새로고침한 방장이 앞서 본 판으로 돌아온 게임에서, 들은 외침 발표를 끝 기록과 맞춰 본다 */
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";
import { SCREENS_DIFFER } from "@/net/fair-verify";

import {
  type OnecardRoom,
  reloadHost,
  startOnecard,
  stateOf,
  toNextBoard,
  viewOf,
} from "./brink-fixture";
import { hostShouts } from "./late-screens-fixture";

it.each([
  ["돌아온 판보다 앞의 발표만 들었으면 문제없음", true, false, undefined],
  ["그 뒤의 발표도 들었으면 「확인하지 못함」", true, true, SCREENS_DIFFER],
  ["그 뒤의 발표만 들었으면 「확인하지 못함」", false, true, SCREENS_DIFFER],
])("%s이다", async (_name, before, after, unchecked) => {
  const room = await startOnecard({ bankrupt: true, plain: true });
  await returnsAfterShouts(room, before, after);
  expect(await endOf(room)).toEqual({
    ok: true,
    ...(unchecked ? { unchecked } : {}),
  });
  expect(room.incidents).toEqual([]);
});

it("앞 게임에서 들은 발표는 새 게임의 끝 결과와 상관없다", async () => {
  const room = await startOnecard({ bankrupt: true, plain: true });
  for (let i = 0; i < 2; i++) expect(await hostShouts(room)).toHaveLength(1);
  expect(await endOf(room)).toEqual({ ok: true });
  await room.host.rematch();
  await until(() => stateOf(room.host).phase !== "over", "새 게임");
  await until(
    () => viewOf(room.guest).version === stateOf(room.host).version,
    "새 게임의 첫 화면",
  );
  // 앞 게임에서 들은 때보다 화면을 더 본 뒤에 돌아온다
  for (let i = 0; i < 3; i++) await toNextBoard(room);
  await returnsAfterShouts(room, false, true);
  expect(await endOf(room)).toEqual({ ok: true, unchecked: SCREENS_DIFFER });
});

/** 게임을 끝까지 두고 그 끝 결과를 받는다 */
async function endOf(room: OnecardRoom) {
  const before = room.audits.length;
  while (stateOf(room.host).phase !== "over") await toNextBoard(room);
  await until(() => room.audits.length > before, "끝 결과");
  return room.audits.at(-1);
}

/** 방장이 제 차례의 판으로 돌아온다. 그 앞(`before`)이나 뒤(`after`)에 외침이 발표됐다 */
async function returnsAfterShouts(
  room: OnecardRoom,
  before: boolean,
  after: boolean,
) {
  const { store } = room;
  if (!store) throw new Error("방장의 저장소가 없어요.");
  while (stateOf(room.host).turn !== 0) await toNextBoard(room);
  if (before) expect(await hostShouts(room)).toHaveLength(1);
  const kept = structuredClone(store.load());
  await toNextBoard(room);
  if (after) expect(await hostShouts(room)).toHaveLength(1);

  const load = store.load.bind(store);
  store.load = () => kept;
  await reloadHost(room);
  store.load = load;
}
