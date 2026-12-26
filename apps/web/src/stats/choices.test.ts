import type { Action as BaseballAction } from "@game/baseball-engine";
import type { Action as GalaxyAction } from "@game/galaxy-engine";
import type { Action as OnecardAction } from "@game/onecard-engine";
import type { Action as YutAction } from "@game/yut-engine";
import { expect, it } from "vitest";

import { isChoice } from "./choices";

/** 게임의 모든 행동 종류를 고른 것(true)과 저절로 나가는 것(false)으로 가른 표. 종류가 늘면 타입 검사가 알린다 */
type Table<Action extends { type: string }> = Record<Action["type"], boolean>;

const YUT: Table<YutAction> = {
  commit: false,
  throw: true,
  reveal: false,
  open: false,
  unopened: false,
  move: true,
  resign: true,
  timeout: false,
  retire: false,
};
const GALAXY: Table<GalaxyAction> = {
  commit: false,
  requestReveal: false,
  reveal: false,
  roll: true,
  payFine: true,
  buy: true,
  pass: true,
  bid: true,
  bidReveal: false,
  takeover: true,
  declineTakeover: true,
  build: true,
  sell: true,
  mortgage: true,
  unmortgage: true,
  end: true,
  timeUp: false,
  timeout: false,
  resign: true,
  retire: false,
};
const BASEBALL: Table<BaseballAction> = {
  commit: true,
  guess: true,
  answer: false,
  reveal: false,
  timeout: false,
  resign: true,
  continue: false,
  retire: false,
};
const ONECARD: Table<OnecardAction> = {
  play: true,
  draw: true,
  shout: true,
  raceEnd: false,
  timeout: false,
  reshuffle: false,
  claims: false,
  retire: false,
  resign: true,
};

it.each([
  ["yut", YUT],
  ["galaxy", GALAXY],
  ["baseball", BASEBALL],
  ["onecard", ONECARD],
])("%s: 사람이 고른 행동과 저절로 나가는 행동을 가른다", (game, table) => {
  const found = Object.keys(table).map((type) => [
    type,
    isChoice(game, { type }),
  ]);
  expect(Object.fromEntries(found)).toEqual(table);
});
