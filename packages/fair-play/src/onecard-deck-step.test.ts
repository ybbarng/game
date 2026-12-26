/** 원카드 게임 끝 검증: 방장이 더미를 열며 말한 걸음과 기록의 걸음을 견준다 */
import { expect, it } from "vitest";

import { DECK_STEP_CHANGED, DECK_STEP_UNKNOWN } from "./hwatu-table";
import type { StepPromise } from "./key-release";
import { TOY_SPEC, type ToyAction } from "./onecard-fixture";
import {
  checkOnecardReplay,
  type OnecardLogged,
  type OnecardRoundDeal,
} from "./onecard-table";

const DEAL: OnecardRoundDeal = {
  preset: { hands: [["S2"], ["S6"]], open: ["S4"], deck: ["S5", "S7"] },
  refills: [],
  declared: [],
  cards: new Map(),
};
/** 0번이 한 장 내고 1번이 한 장 먹는다 */
const LOG: OnecardLogged<ToyAction>[] = [
  { seat: 0, action: { type: "play", card: "S2" } },
  { seat: 1, action: { type: "draw", n: 1 } },
];
const DRAWN: StepPromise = { at: 1, seat: 1, action: { type: "draw", n: 1 } };

/** 1번이 먹은 카드를 `by`에 쓴다며 열었다 */
const checked = (by?: StepPromise, log = LOG) =>
  checkOnecardReplay(
    TOY_SPEC,
    null,
    0,
    log,
    new Map([[1, DEAL]]),
    {
      of: () => [{ deal: 0, slot: 0, global: 0, to: 1, ...(by ? { by } : {}) }],
      deviceOf: (seat) => seat,
    },
    { complete: true },
  );

it("말한 걸음 그대로 뒀으면 문제없다", () => {
  const result = checked(DRAWN);
  expect(result).toMatchObject({ ok: true, upTo: 2 });
  expect(result).not.toHaveProperty("unchecked");
});

it("어떤 걸음에 쓰는지 말하지 않은 예전 화면의 방장은 짚지 않고, 확인하지 못했다고 한다", () => {
  expect(checked()).toMatchObject({ ok: true, unchecked: DECK_STEP_UNKNOWN });
});

it("기록의 자리는 기록 순서로 센다", () => {
  const numbered = LOG.map((entry) => ({ ...entry, at: 0 }));
  expect(checked({ ...DRAWN, at: 0 }, numbered)).toMatchObject({
    ok: false,
    index: 1,
    seat: 0,
    reason: DECK_STEP_CHANGED,
  });
  expect(checked(DRAWN, numbered)).toMatchObject({ ok: true, upTo: 2 });
});

it.each([
  ["기록의 자리가", { ...DRAWN, at: 0 }],
  ["둔 사람이", { ...DRAWN, seat: 0 }],
  ["행동이", { ...DRAWN, action: { type: "play", card: "S6" } }],
])("%s 말한 것과 다르면 방장을 짚는다", (_name, by) => {
  expect(checked(by)).toMatchObject({
    ok: false,
    index: 1,
    seat: 0,
    reason: DECK_STEP_CHANGED,
  });
});
