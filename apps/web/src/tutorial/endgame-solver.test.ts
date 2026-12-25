// 다 보이는 판 끝까지 읽기(endgame-solver-suite.ts)의 값을, 엔진의 `decisionFor`·`step`으로 모든 수를 하나도 빼지 않고 끝까지 두어 본
// 값과 견준다. 판 끝의 여당 득점은 엔진이 셈한 것(`result.rulingPoints`)을 쓴다.
import {
  type Action,
  type Card,
  decisionFor,
  type MatchState,
  SUITS,
  step,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { ENDGAME_EXAMPLES, ENDGAME_PROBLEMS } from "./endgame-lessons";
import {
  EndReader,
  endStateOf,
  type Move,
  movesOf,
} from "./endgame-solver-suite";
import { type RecordGame, replayGame } from "./mighty-record";
import { NO_TRUMP_EXAMPLES } from "./no-trump-boards";

const key = (m: Move) =>
  `${m.card}${m.jokerSuit ? `>${m.jokerSuit}` : ""}${m.jokerCall ? "!" : ""}`;

function play(state: MatchState, action: Action): MatchState {
  const result = step(state, state.round.turn as number, action);
  if (!result.ok) throw new Error(result.error);
  return result.state;
}

/** 지금 차례인 사람이 둘 수 있는 모든 수(엔진의 결정 목록에서) */
function legal(state: MatchState): Move[] {
  const decision = decisionFor(state, state.round.turn as number);
  if (decision?.kind !== "play") throw new Error("카드를 낼 차례가 아닌 판");
  return decision.cards.flatMap((card): Move[] => {
    if (decision.leading && card === "JK")
      return SUITS.map((jokerSuit) => ({ type: "play", card, jokerSuit }));
    return card === decision.jokerCallCard
      ? [
          { type: "play", card },
          { type: "play", card, jokerCall: true },
        ]
      : [{ type: "play", card }];
  });
}

/** 가지치기도 기억도 없이 끝까지 둔 값 */
function brute(state: MatchState): number {
  const { round } = state;
  if (round.result) return round.result.rulingPoints;
  const seat = round.turn as number;
  const mine = seat === round.declarer || seat === round.friend;
  const values = legal(state).map((m) => brute(play(state, m)));
  return mine ? Math.max(...values) : Math.min(...values);
}

function expectSame(state: MatchState) {
  const want = Object.fromEntries(
    legal(state).map((m) => [key(m), brute(play(state, m))]),
  );
  const got = new EndReader()
    .values(endStateOf(state))
    .map(({ move, value }) => [key(move), value]);
  expect(Object.fromEntries(got)).toEqual(want);
}

const GAMES: RecordGame[] = [
  ...Object.values(ENDGAME_PROBLEMS)
    .flat()
    .map((p) => p.game),
  ...Object.values(ENDGAME_EXAMPLES).map((p) => p.game),
];
const left = (game: RecordGame) => 10 - replayGame(game).round.trickIndex;

describe("엔진으로 모든 수를 둔 값과 같다", () => {
  it("두 턴 남은 판 모두", () => {
    const games = GAMES.filter((g) => left(g) === 2);
    expect(games.length).toBeGreaterThanOrEqual(4);
    for (const game of games) expectSame(replayGame(game));
  });

  // 따로 다루는 규칙이 있는 카드(조커, 마이티 ♠A)가 손에 남은 판과 둘 다 없는 판을 하나씩 본다
  it.each([
    ["조커가 남은", (held: Card[]) => held.includes("JK")],
    [
      "마이티가 남은",
      (held: Card[]) => held.includes("SA") && !held.includes("JK"),
    ],
    [
      "둘 다 나간",
      (held: Card[]) => !held.includes("SA") && !held.includes("JK"),
    ],
  ])("세 턴 남은 판: %s 판", (_n, fits) => {
    const game = GAMES.find(
      (g) => left(g) === 3 && fits(replayGame(g).round.hands.flat()),
    );
    expect(game).toBeDefined();
    expectSame(replayGame(game as RecordGame));
  });

  it("세 턴 남은 판: 노기루다 판", () => {
    const { game } = NO_TRUMP_EXAMPLES.long;
    expect(replayGame(game).round.goal?.kiruda).toBe("NT");
    expect(left(game)).toBe(3);
    expectSame(replayGame(game));
  });

  // 조커를 쥔 사람은 아홉째 턴에 조커만 낼 수 있고, 선이면 부르는 무늬마다 다른 수가 된다
  it("아홉째 턴 선이 조커를 쥐면 무늬마다 따로 센다", () => {
    const game = GAMES.find((g) => {
      const { round } = replayGame(g);
      return round.trickIndex === 8 && round.hands[0]?.includes("JK" as Card);
    });
    expect(game).toBeDefined();
    const state = replayGame(game as RecordGame);
    expect(movesOf(endStateOf(state)).map(key).sort()).toEqual(
      SUITS.map((s) => `JK>${s}`).sort(),
    );
    expectSame(state);
  });
});
