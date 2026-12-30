/** 끝 기록 확인에서 받은 화면의 차례: 돌아온 방장이 보낸 화면(`rewinds`)은 앞자리에서 다시 이어진다 */
import { expect, it } from "vitest";

import {
  type FairReplayGame,
  type FairVerifyInput,
  verifyFairLog,
} from "./fair-verify";
import { FALSE_REJECTION } from "./rejection";

/** 화면에는 몇째 판인지와 바닥에 놓인 카드만 보인다. 「1월」은 두 번 나온다 */
type Floor = [round: number, card: string];
const RECORD: Floor[] = [
  [1, "없음"],
  [1, "1월"],
  [1, "2월"],
  [1, "1월"],
  [1, "3월"],
  [1, "4월"],
];
const viewOf = ([roundNumber, card]: Floor) => ({ roundNumber, card });

const audit = (
  seen: Floor[],
  rewinds: number[] | undefined,
  {
    record = RECORD,
    ...more
  }: { record?: Floor[] } & Partial<FairVerifyInput> = {},
) => {
  const game = {
    check: (_rules, _seed, log) => ({
      ok: true,
      states: record.map(viewOf),
      upTo: log.length,
    }),
    viewOf: (state) => state,
    realAction: (action) => action,
    // 엔진은 내가 보낸 행동을 받아들이지 않는다
    accepts: () => false,
  } as FairReplayGame;
  return verifyFairLog({
    game,
    rules: {},
    seed: 1,
    seat: 1,
    log: record.slice(1).map(() => ({ seat: 0, action: { type: "play" } })),
    deals: new Map([
      [1, { cards: new Map() }],
      [2, { cards: new Map() }],
    ]),
    botSeats: new Set<number>(),
    bot: null,
    sent: [],
    seen: seen.map((floor) => JSON.stringify(viewOf(floor))),
    relinked: true,
    ...(rewinds ? { rewinds } : {}),
    ...more,
  } as unknown as FairVerifyInput);
};
const first = (...cards: string[]) => cards.map((card): Floor => [1, card]);

it.each([
  { seen: ["3월", "2월", "1월", "3월", "4월"], at: [1] },
  { seen: ["4월", "1월", "2월", "1월", "3월"], at: [1] },
  { seen: ["4월", "2월", "3월", "없음", "1월"], at: [1, 3] },
])("$at번째에 돌아온 $seen은 기록과 맞는다", async ({ seen, at }) => {
  expect(await audit(first(...seen), at)).toEqual({ ok: true });
});

it.each([
  {
    name: "돌아오기 전에 받은 화면이 기록에 없다",
    seen: ["5월", "2월", "1월"],
    at: [1],
    wrong: 1,
  },
  {
    name: "돌아온 화면이 기록에 없다",
    seen: ["3월", "5월", "4월"],
    at: [1],
    wrong: 2,
  },
  {
    name: "돌아온 뒤의 화면이 기록에 없다",
    seen: ["3월", "2월", "5월"],
    at: [1],
    wrong: 3,
  },
  {
    name: "돌아온 화면이 아닌 것이 앞자리다",
    seen: ["3월", "2월", "없음"],
    at: [1],
    wrong: 3,
  },
  {
    name: "돌아온 적이 없는데 앞자리다",
    seen: ["3월", "2월"],
    at: undefined,
    wrong: 2,
  },
])("$name: 실패다", async ({ seen, at, wrong }) => {
  expect(await audit(first(...seen), at)).toMatchObject({
    ok: false,
    reason: `게임 중 받은 ${wrong}번째 화면이 진짜 카드로 다시 계산한 것과 달라요.`,
  });
});

it("게임 중에 기록 뒤의 화면까지 받았다가 앞 판으로 돌아와도, 거기서부터 이어서 견준다", async () => {
  const record: Floor[] = [...RECORD, [2, "없음"]];
  const seen: Floor[] = [
    [2, "없음"],
    [2, "1월"],
    [1, "3월"],
  ];
  const during = { record, inFlight: true };
  expect(await audit([...seen, [1, "4월"]], [2], during)).toEqual({ ok: true });
  expect(await audit([...seen, [1, "5월"]], [2], during)).toMatchObject({
    ok: false,
    reason: "게임 중 받은 4번째 화면이 진짜 카드로 다시 계산한 것과 달라요.",
  });
});

it.each([
  { at: 1, verdict: { ok: false, seat: 0, reason: FALSE_REJECTION } },
  { at: 2, verdict: { ok: true } },
])(
  "돌아온 화면 「2월」(기록 2개)에서 보낸 행동을 기록 $at개에서 거절했다고 한 것을 그 자리로 가른다",
  async ({ at, verdict }) => {
    const rejection = {
      action: '{"type":"play"}',
      before: 0,
      saw: 2,
      screen: null,
      at,
      refuted: false,
    };
    expect(
      await audit(first("3월", "2월"), [1], { rejections: [rejection] }),
    ).toEqual(verdict);
  },
);
