// @vitest-environment node
/** 화투 암호화방: 게임 끝 검증이 다시 계산한 판·게임 기록이 참가자가 화면으로 본 것과 같다(`stats/checked.ts`) */
import { expect, it } from "vitest";

import { watchStats } from "@/stats/watch-fixture";

import { until } from "./fair-room-fixture";
import { openTable, TABLES } from "./two-round-fixture";

const [GOSTOP, NYRONGPPONG] = TABLES as [
  (typeof TABLES)[number],
  (typeof TABLES)[number],
];

it.each([
  ["고스톱 두 판", GOSTOP, 2],
  [
    "나이롱뽕 한 판",
    { ...NYRONGPPONG, rules: { ...NYRONGPPONG.rules, rounds: 1 } },
    1,
  ],
] as const)(
  "%s을 끝까지 치면 다시 계산한 내 기록이 본 것과 같다",
  async (_name, table, rounds) => {
    const room = await openTable(table as (typeof TABLES)[number]);
    const stats = watchStats(table.kit, room.guest());
    expect(await room.verdict()).toEqual([{ ok: true }]);
    const { shown, again } = stats.both();
    expect(again.rounds.length).toBe(rounds);
    expect(again.games).toMatchObject([{ data: { retired: false } }]);
    expect(again).toEqual(shown);
  },
);

it("고스톱: 한 판을 마치고 다음 판 도중에 그만두면, 마친 판과 거기까지의 게임 기록이 남는다", async () => {
  const room = await openTable(GOSTOP);
  const stats = watchStats(GOSTOP.kit, room.guest());
  const view = () => room.viewOf(room.guest());
  await room.play(() => view()?.roundNumber === 2 && !!view()?.decision);
  room.host.abandon();
  await until(() => stats.results.length > 0, "게임 끝 검증");
  expect(stats.results).toEqual([{ ok: true }]);
  const { shown, again } = stats.both();
  expect(again.rounds.map((r) => r.id)).toEqual(["online:room:1"]);
  expect(again.games).toMatchObject([{ data: { retired: true } }]);
  expect(again).toEqual(shown);
});
