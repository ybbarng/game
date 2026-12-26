/**
 * 원카드 판 끝 검증: 방장이 게임이 끝나는 걸음을 약속하고 그 걸음에 쓸 더미를 연 뒤, 열쇠를 기다리다 그만뒀다. 약속한 걸음이
 * 쓰는 만큼만 연 것은 괜찮고, 그보다 더 열거나 다른 사람에게 열었으면 방장을 짚는다
 */
import { expect, it } from "vitest";

import { type EndPromise, NOT_ENDED } from "./key-release";
import { TOY_SPEC, type ToyAction } from "./onecard-fixture";
import {
  checkOnecardReplay,
  type OnecardDraw,
  type OnecardLogged,
  type OnecardRoundDeal,
} from "./onecard-table";

/** 더미 한 장(♠5)을 먹고, 버린 더미(♠4)를 다시 섞어 한 장 더 먹는 판 */
const DEAL: OnecardRoundDeal = {
  preset: { hands: [["S2", "S3"], ["S6"]], open: ["S4"], deck: ["S5"] },
  refills: [["S4"]],
  declared: [["S4"]],
  cards: new Map(),
};
const PLAYED: OnecardLogged<ToyAction> = {
  seat: 0,
  action: { type: "play", card: "S2" },
};
const RETIRED: OnecardLogged<ToyAction> = {
  seat: 0,
  action: { type: "retire" },
};
/** 약속한 걸음: 1번이 두 장을 먹어 세 장이 되고 게임이 끝난다 */
const PROMISED = { at: 1, seat: 1, action: { type: "draw", n: 2 } };

const drawn = (...to: number[]): OnecardDraw[] =>
  to.map((device, i) => ({ deal: 0, slot: i, global: i, to: device }));

/** 한 장 낸 뒤 그만둔 게임을 다시 계산한다. `opened`는 방장이 더미를 연 기기 */
const checked = (opened: number[], promised: EndPromise | null, deal = DEAL) =>
  checkOnecardReplay(
    TOY_SPEC,
    null,
    0,
    [PLAYED, RETIRED],
    new Map([[1, deal]]),
    { of: () => drawn(...opened), deviceOf: (seat) => seat },
    { complete: true, promised },
  );

it("약속한 걸음에 쓸 더미를 열고 다시 섞은 뒤 그만뒀으면 짚지 않는다", () => {
  expect(checked([1, 1], PROMISED)).toMatchObject({ ok: true, upTo: 2 });
});

it("게임이 끝나지 않는 행동을 약속하고 그 행동이 쓸 더미를 열었으면 방장을 짚는다", () => {
  const drawsOne = { ...PROMISED, action: { type: "draw", n: 1 } };
  expect(
    checked([1], drawsOne, { ...DEAL, refills: [], declared: [] }),
  ).toMatchObject({ ok: false, seat: 0, reason: NOT_ENDED });
});

it("엔진이 다시 계산하지 못하는 행동을 약속했으면 방장을 짚는다", () => {
  const unplayable = { ...PROMISED, action: { type: "end" } };
  expect(
    checked([], unplayable, { ...DEAL, refills: [], declared: [] }),
  ).toMatchObject({ ok: false, seat: 0, reason: NOT_ENDED });
});

it.each([
  [
    "약속한 걸음이 쓰지 않는 카드까지 열었으면",
    [1, 1, 0],
    PROMISED,
    "방장이 엔진이 쓰지 않은 더미 카드를 열었어요.",
  ],
  [
    "먹을 사람이 아닌 기기에 열었으면",
    [0, 1],
    PROMISED,
    "방장이 더미 카드를 엔진과 다르게 열었어요.",
  ],
  [
    "약속한 걸음 자리가 아닌 곳에서 그만뒀으면",
    [1, 1],
    { ...PROMISED, at: 0 },
    "방장이 엔진이 쓰지 않은 다시 섞기를 열었어요(덱 조각 2개, 엔진 다시 섞기 0번).",
  ],
])("%s 방장을 짚는다", (_name, opened, promised, reason) => {
  expect(checked(opened, promised)).toMatchObject({
    ok: false,
    seat: 0,
    reason,
  });
});
