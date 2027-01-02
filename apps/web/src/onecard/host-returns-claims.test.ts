// @vitest-environment node
/** 원카드 일반방: 새로고침한 방장이 앞서 본 판으로 돌아온 게임에서, 들은 외침 발표를 끝 기록과 맞춰 본다 */
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";
import { inflateBoards } from "@/net/claim-cheat-fixture";
import { SCREENS_DIFFER } from "@/net/fair-verify";
import type { AuditResult } from "@/net/guest-room";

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

it.each([
  ["사람 둘인 방", { players: 2 }],
  ["컴퓨터가 낀 방", { players: 3, bots: 1 }],
])(
  "%s: 돌아온 판에서 더 두지 않고 끝내도, 그 뒤의 발표를 들었으면 「확인하지 못함」이다",
  async (_name, seats) => {
    const room = await startOnecard({ bankrupt: true, plain: true, ...seats });
    await returnsAfterShouts(room, false, true, 2);
    room.host.abandon();
    await until(() => room.audits.length > 0, "끝 결과");
    expect(room.audits).toEqual([{ ok: true, unchecked: SCREENS_DIFFER }]);
    expect(room.incidents).toEqual([]);
  },
);

it("돌아온 방장이 아직 없는 판 번호로 발표하면 바로 알리고, 끝 결과도 실패다", async () => {
  const room = await startOnecard({ bankrupt: true, plain: true });
  await returnsAfterShouts(room, false, false);
  inflateBoards(room.host.claims, 40);
  await hostShouts(room);
  room.host.abandon();
  await until(() => room.audits.length > 0, "끝 결과");
  expect(room.audits).toEqual([
    { ok: false, reason: expect.stringContaining("없는 판을 댔어요") },
  ]);
  // 참가자가 알린 것과 방장이 전해 들은 것
  expect(room.incidents.map((i) => i.seat)).toEqual([0, 0]);
});

it("참가자가 둘이면, 돌아온 화면을 받은 사람도 그다음 화면부터 받은 사람도 「확인하지 못함」이다", async () => {
  const room = await startOnecard({ bankrupt: true, plain: true, players: 3 });
  const { store, net } = room;
  const [first, second] = room.guests;
  if (!store || !first || !second) throw new Error("참가자 둘이 없어요.");
  const card = () => viewOf(room.host).moves.find((m) => m.type === "play");
  while (stateOf(room.host).turn !== 0 || !card()) await toNextBoard(room);
  const kept = structuredClone(store.load());
  await toNextBoard(room);
  expect(await hostShouts(room)).toHaveLength(1);

  // 둘째 참가자는 방장이 전과 다른 수를 둔 뒤에 이어진다
  const late = second.transport.selfId;
  net.keepUnlinked(`${room.host.transport.selfId}-reloaded`, late);
  store.load = () => kept;
  const back = reloadHost(room);
  await until(
    () => viewOf(first).version === stateOf(room.host).version,
    "돌아온 화면",
  );
  const play = card();
  if (!play) throw new Error("낼 카드가 없어요.");
  expect(room.host.match?.submit(play)).toEqual({ ok: true });
  net.link(room.host.transport.selfId, late);
  await back;
  await until(
    () =>
      room.guests.every(
        (g) => viewOf(g).version === stateOf(room.host).version,
      ),
    "같은 화면",
  );

  const results = new Map<string, AuditResult>();
  first.on("audit", (r) => results.set("먼저", r as AuditResult));
  second.on("audit", (r) => results.set("나중", r as AuditResult));
  room.host.abandon();
  await until(() => results.size === 2, "끝 결과");
  expect(Object.fromEntries(results)).toEqual({
    먼저: { ok: true, unchecked: SCREENS_DIFFER },
    나중: { ok: true, unchecked: SCREENS_DIFFER },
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

/** 방장이 `boards`판 앞의 제 차례로 돌아온다. 그 앞(`before`)이나 뒤(`after`)에 외침이 발표됐다 */
async function returnsAfterShouts(
  room: OnecardRoom,
  before: boolean,
  after: boolean,
  boards = 1,
) {
  const { store } = room;
  if (!store) throw new Error("방장의 저장소가 없어요.");
  while (stateOf(room.host).turn !== 0) await toNextBoard(room);
  if (before) expect(await hostShouts(room)).toHaveLength(1);
  const kept = structuredClone(store.load());
  for (let i = 0; i < boards; i++) await toNextBoard(room);
  if (after) expect(await hostShouts(room)).toHaveLength(1);

  const load = store.load.bind(store);
  store.load = () => kept;
  await reloadHost(room);
  store.load = load;
}
