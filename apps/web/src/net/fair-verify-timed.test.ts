/** 시간을 재는 게임에서 방장이 앞자리로 돌아와 이어 했을 때의 끝 확인 */
import { expect, it } from "vitest";

import {
  type FairReplayGame,
  type FairVerifyInput,
  SCREENS_DIFFER,
  verifyFairLog,
} from "./fair-verify";

const ME = 1;
/** 창이 열리고 누가 `spent`ms를 쓰고 넘긴 뒤 닫힌다. 화면에는 남은 시간과 넘긴 사람이 보인다 */
interface Screen {
  roundNumber: number;
  turn: number;
  call: { left: number; passed: number | null } | null;
}
const turn = (n: number): Screen => ({ roundNumber: 1, turn: n, call: null });
const open = (left: number, passed: number | null = null): Screen => ({
  roundNumber: 1,
  turn: 1,
  call: { left, passed },
});
const pass = (spent: number) => ({
  seat: 2,
  action: { type: "pass", spent } as Record<string, unknown>,
});
const discard = { seat: 0, action: { type: "discard" } };
const closed = { seat: 0, action: { type: "timeout" } };
/** 기록에는 2초를 쓰고 넘긴 것으로 있다 */
const LOG = [discard, pass(2000), closed];
const STATES = [turn(0), open(3000), open(1000, 2), turn(2)];
const [START, OPEN, PASSED, NEXT] = STATES as [Screen, Screen, Screen, Screen];
/** 돌아오기 전에는 1초를 쓰고 넘긴 화면을 봤다 */
const EARLIER = open(2000, 2);

const TIMED: Pick<FairReplayGame, "untimedView"> = {
  untimedView: (view) => {
    const { call, ...rest } = view as Screen;
    return { ...rest, call: call && { ...call, left: 0 } };
  },
};
/** 화면 셋을 받은 뒤 방장이 첫 화면까지 돌아와 다시 이어졌다 */
const BACK = {
  kept: { screens: 1, moves: 0 },
  relinked: true,
  links: [3] as readonly number[],
};
const audit = (
  seen: Screen[],
  room: Partial<FairVerifyInput> = BACK,
  timed = TIMED,
) =>
  verifyFairLog({
    game: {
      check: () => ({ ok: true, states: STATES, upTo: LOG.length }),
      viewOf: (state) => state,
      realAction: (action) => action,
      accepts: () => true,
      anyChoice: () => ({ type: "pass" }),
      ...timed,
    },
    rules: {},
    seed: 1,
    seat: ME,
    log: LOG as never,
    deals: new Map([[1, { cards: new Map() }]]),
    botSeats: new Set<number>(),
    bot: null,
    sent: [],
    seen: seen.map((screen) => JSON.stringify(screen)),
    ...room,
  });
const DIFFERS = { ok: true, unchecked: SCREENS_DIFFER };
const FAILED = { ok: false, seat: null };

it("돌아오기 전에 본 화면에서 남은 시간만 다르면 확인하지 못한 게임이다", async () => {
  expect(await audit([START, OPEN, EARLIER, PASSED, NEXT])).toEqual(DIFFERS);
});

it("창이 닫힌 화면까지 본 뒤 창 앞으로 돌아와도 확인하지 못한 게임이다", async () => {
  expect(
    await audit([START, OPEN, EARLIER, NEXT, PASSED, NEXT], {
      ...BACK,
      links: [4],
    }),
  ).toEqual(DIFFERS);
});

/** 창이 닫힌 화면까지 본 뒤 창 앞으로 두 번 돌아왔다. 그 사이에는 `between`을 봤다 */
const backTwice = (...between: Screen[]) =>
  audit([START, OPEN, EARLIER, NEXT, ...between, PASSED, NEXT], {
    ...BACK,
    links: [4, 4 + between.length],
  });

it("같은 창 앞으로 두 번 돌아와도 확인하지 못한 게임이다", async () => {
  expect(await backTwice(open(1500, 2), NEXT)).toEqual(DIFFERS);
});

it("두 번 돌아온 사이에 본 화면에서 넘긴 사람이 다르면 실패다", async () => {
  expect(await backTwice(open(1500, 0), NEXT)).toMatchObject(FAILED);
});

it.each<{ name: string; seen: Screen[]; links?: number[] }>([
  { name: "넘긴 사람도", seen: [START, OPEN, open(2000, 0), PASSED, NEXT] },
  {
    name: "창이 열렸는지도",
    seen: [START, OPEN, { ...EARLIER, call: null }, PASSED, NEXT],
  },
  { name: "다른 칸도", seen: [START, OPEN, { ...EARLIER, turn: 7 }, NEXT] },
  {
    name: "차례도",
    seen: [START, OPEN, PASSED, NEXT, EARLIER],
    links: [5],
  },
  { name: "앞뒤가", seen: [START, EARLIER, OPEN, PASSED, NEXT] },
  {
    name: "이어진 뒤에 받은 화면의 남은 시간이",
    seen: [START, OPEN, PASSED, EARLIER, NEXT],
    links: [2],
  },
])("$name 다르면 실패다", async ({ seen, links = BACK.links }) => {
  expect(await audit(seen, { ...BACK, links })).toMatchObject(FAILED);
});

it("남은 시간만 다른 화면 뒤에 다른 실패가 있으면 그 실패를 알린다", async () => {
  expect(await audit([START, OPEN, EARLIER, PASSED, turn(9)])).toMatchObject({
    ...FAILED,
    reason: expect.stringContaining("받은 5번째 화면"),
  });
});

it("돌아온 적 없는 방에서는 남은 시간만 달라도 방장 탓인 실패다", async () => {
  expect(await audit([START, OPEN, EARLIER, NEXT], {})).toMatchObject({
    ok: false,
    seat: 0,
  });
});

it("다시 이어졌어도 방장이 앞자리로 돌아온 적이 없으면 남은 시간만 달라도 실패다", async () => {
  const { relinked, links } = BACK;
  expect(
    await audit([START, OPEN, EARLIER, NEXT], { relinked, links }),
  ).toMatchObject({ ok: false });
});

/** 되돌려진 더미 요청의 걸음이 `told`였고, 기록은 끝 걸음에서 규칙에 어긋난다 */
const brokenAfter = (told: object) =>
  verifyFairLog({
    game: {
      check: () => ({ ok: false, index: 2, seat: 0, reason: "규칙 위반" }),
      viewOf: (state) => state,
      realAction: (action) => action,
      untimedAction: (action) => ({ ...(action as object), spent: 0 }),
      accepts: () => true,
      anyChoice: () => ({ type: "pass" }),
    },
    rules: {},
    seed: 1,
    seat: ME,
    log: LOG as never,
    deals: new Map([[1, { cards: new Map() }]]),
    botSeats: new Set<number>(),
    bot: null,
    sent: [],
    seen: [],
    released: {
      releases: [],
      decks: [{ round: 1, by: { at: 1, ...told }, undone: true }],
    } as never,
  });

it("되돌려진 더미 요청의 걸음에서 누른 때만 달라졌으면, 그 뒤의 규칙 위반은 방장 탓이다", async () => {
  expect(await brokenAfter(pass(1000))).toMatchObject({ ok: false, seat: 0 });
});

it("되돌려진 더미 요청의 걸음이 다른 행동이 됐으면, 그 뒤의 규칙 위반은 누구 탓인지 모른다", async () => {
  expect(await brokenAfter({ ...pass(2000), seat: 0 })).toMatchObject(FAILED);
});

it("시간을 재지 않는 게임에서는 다른 화면이면 실패다", async () => {
  expect(
    await audit([START, OPEN, EARLIER, PASSED, NEXT], BACK, {}),
  ).toMatchObject(FAILED);
});
