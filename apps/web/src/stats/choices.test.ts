import type { Action as BadukAction } from "@game/baduk-engine";
import type { Action as BaseballAction } from "@game/baseball-engine";
import type { Action as ChessAction } from "@game/chess-engine";
import type { Action as GalaxyAction } from "@game/galaxy-engine";
import type { Action as GostopAction } from "@game/gostop-engine";
import type { Action as HeartsAction } from "@game/hearts-engine";
import type { Action as JanggiAction } from "@game/janggi-engine";
import type { Action as MightyAction } from "@game/mighty-engine";
import type { Action as MinhwatuAction } from "@game/minhwatu-engine";
import type { Action as NyrongppongAction } from "@game/nyrongppong-engine";
import type { Action as OmokAction } from "@game/omok-engine";
import type { Action as OnecardAction } from "@game/onecard-engine";
import type { Action as YutAction } from "@game/yut-engine";
import { describe, expect, it } from "vitest";

import { chooser, isChoice } from "./choices";

/** 게임의 모든 행동 종류를 고른 것(true)과 저절로 나가는 것(false)으로 가른 표. 종류가 늘면 타입 검사가 알린다 */
type Table<Action extends { type: string }> = Record<Action["type"], boolean>;

const MIGHTY: Table<MightyAction> = {
  pick: true,
  bid: true,
  pass: true,
  dealMiss: true,
  kill: true,
  exchange: true,
  friend: true,
  play: true,
  continue: false,
  retire: false,
};
const HEARTS: Table<HeartsAction> = {
  pass: true,
  play: true,
  continue: false,
  retire: false,
};
const GOSTOP: Table<GostopAction> = {
  play: true,
  bomb: true,
  flip: true,
  choose: true,
  go: true,
  stop: true,
  continue: false,
  retire: false,
};
const MINHWATU: Table<MinhwatuAction> = {
  play: true,
  pick: true,
  continue: false,
  retire: false,
};
const NYRONGPPONG: Table<NyrongppongAction> = {
  draw: true,
  stop: true,
  discard: true,
  declare: true,
  call: true,
  pass: true,
  timeout: false,
  continue: false,
  retire: false,
};
const OMOK: Table<OmokAction> = {
  place: true,
  timeout: false,
  resign: true,
  continue: false,
  retire: false,
};
const JANGGI: Table<JanggiAction> = {
  setup: true,
  move: true,
  pass: true,
  timeout: false,
  resign: true,
  continue: false,
  retire: false,
};
const CHESS: Table<ChessAction> = {
  move: true,
  timeout: false,
  resign: true,
  offerDraw: true,
  acceptDraw: true,
  declineDraw: true,
  continue: false,
  retire: false,
};
const BADUK: Table<BadukAction> = {
  place: true,
  pass: true,
  timeout: false,
  resign: true,
  continue: false,
  retire: false,
};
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
  // 온라인 기록에서는 컴퓨터 자리의 것이다. 사람의 외침은 `claims`에 담긴다
  shout: true,
  raceEnd: false,
  timeout: false,
  reshuffle: false,
  claims: false,
  retire: false,
  resign: true,
};

it.each([
  ["mighty", MIGHTY],
  ["hearts", HEARTS],
  ["gostop", GOSTOP],
  ["minhwatu", MINHWATU],
  ["nyrongppong", NYRONGPPONG],
  ["omok", OMOK],
  ["janggi", JANGGI],
  ["chess", CHESS],
  ["baduk", BADUK],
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

describe("내 자리의 것을 누가 골랐나", () => {
  const ME = 1;

  it("컴퓨터가 대신 둔 수는 컴퓨터가, 남의 수는 아무도 고르지 않은 것이다", () => {
    const action = { type: "place", at: 112 };
    expect(chooser("omok", ME, { seat: ME, action })).toBe("me");
    expect(chooser("omok", ME, { seat: ME, action, bot: true })).toBe("bot");
    expect(chooser("omok", ME, { seat: 0, action })).toBeNull();
  });

  it("은하에서 결정 시간이 지나 방장 시계가 정한 행동은 컴퓨터가 고른 것이다", () => {
    const action = { type: "pass" };
    expect(chooser("galaxy", ME, { seat: ME, action })).toBe("me");
    expect(
      chooser("galaxy", ME, { seat: ME, action: { ...action, late: true } }),
    ).toBe("bot");
  });

  it("원카드 온라인의 외침 묶음에 내 것이 있으면 내가 고른 것이다", () => {
    const claims = (...seats: number[]) => ({
      // 묶음은 방장이 정리해 방장 자리로 남긴다
      seat: 0,
      action: {
        type: "claims",
        batch: 3,
        shouts: seats.map((seat) => ({ seat, seen: 12, id: `c${seat}` })),
      },
    });
    expect(chooser("onecard", ME, claims(2, ME))).toBe("me");
    expect(chooser("onecard", ME, claims(2))).toBeNull();
    expect(chooser("onecard", 0, claims(2))).toBeNull();
  });
});
