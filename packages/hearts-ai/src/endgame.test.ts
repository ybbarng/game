// 다 보이는 판 끝까지 읽기(endgame.ts)의 값을, 엔진 `decisionFor`·`step`으로 모든 카드를 하나도 빼지 않고 끝까지 내 본 값과 견준다.
// 판 끝 점수는 엔진이 셈한 `roundPoints`를 쓴다.
import {
  createHeartsScenario,
  createMatch,
  decisionFor,
  type HeartsRules,
  heartsDeck,
  isPenaltyCard,
  type MatchState,
  pendingSeats,
  step,
  viewOf,
  WINDOWS_RULES,
} from "@game/hearts-engine";
import { type Card, createRng } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import {
  HeartsEndReader,
  heartsEndMoves,
  heartsEndOf,
  playHeartsEnd,
} from "./endgame";
import { heartsNormalBot } from "./rule-bot";

const ME = 0;
const cards = (text: string) => text.split(" ") as Card[];

function play(state: MatchState, card: Card): MatchState {
  const result = step(state, state.round.turn as number, {
    type: "play",
    card,
  });
  if (!result.ok) throw new Error(result.error);
  return result.state;
}

function legal(state: MatchState): Card[] {
  const decision = decisionFor(state, state.round.turn as number);
  if (decision?.kind !== "play") throw new Error("카드를 낼 차례가 아닌 판");
  return decision.cards;
}

/** 가지치기도 기억도 없이 끝까지 낸 값 */
function brute(state: MatchState): number {
  const { round } = state;
  if (round.roundPoints) return round.roundPoints[ME] as number;
  const values = legal(state).map((c) => brute(play(state, c)));
  return round.turn === ME ? Math.min(...values) : Math.max(...values);
}

function expectSame(state: MatchState): number[] {
  const want = legal(state).map((card) => ({
    card,
    value: brute(play(state, card)),
  }));
  expect(new HeartsEndReader(ME).values(heartsEndOf(state))).toEqual(want);
  return want.map((v) => v.value);
}

/** 컴퓨터끼리 두어 `turn`턴에서 내가 낼 차례가 된 판 */
function dealtTo(seed: number, turn: number, rules: HeartsRules): MatchState {
  const rng = createRng(seed);
  let { state } = createMatch({ rules, seed });
  while (state.round.trickIndex < turn - 1 || state.round.turn !== ME) {
    const seat = pendingSeats(state)[0] as number;
    const result = step(
      state,
      seat,
      heartsNormalBot.decide(viewOf(state, seat), rng),
    );
    if (!result.ok) throw new Error(result.error);
    state = result.state;
  }
  return state;
}

/** 세 턴이 남은 판. 손에 없는 점수 카드는 `eaten`대로 먹은 것으로 둔다 */
function ending(
  hands: string[],
  options: {
    eater: (card: Card) => number;
    broken?: boolean;
    rules?: HeartsRules;
  },
): MatchState {
  const held = hands.map(cards);
  const state = createHeartsScenario({
    rules: options.rules ?? WINDOWS_RULES,
    hands: held,
    phase: "play",
    leader: 0,
    heartsBroken: options.broken ?? true,
  });
  for (const card of heartsDeck())
    if (!held.flat().includes(card)) {
      const seat = isPenaltyCard(card) ? options.eater(card) : 1;
      state.round.taken[seat]?.push(card);
    }
  return state;
}

describe("엔진으로 모든 카드를 낸 값과 같다", () => {
  it.each([1, 2, 3, 4])("컴퓨터끼리 두어 세 턴 남은 판 %i", (seed) => {
    expectSame(dealtTo(seed, 11, WINDOWS_RULES));
  });

  it("네 턴 남은 판", () => {
    // 무늬가 겹쳐 낼 수 있는 카드가 적은 판이라 줄이지 않고도 금방 끝까지 낸다
    expectSame(
      ending(["H3 H9 C5 C9", "H4 HQ C4 CJ", "H2 HK C3 C10", "H6 HA C6 SQ"], {
        eater: (c) => (c === "HJ" ? 2 : 1),
      }),
    );
  });

  it("♠Q가 남았고 하트가 아직 깨지지 않은 판", () => {
    const values = expectSame(
      // ◆K로 시작하면 ◆가 없는 사람이 ♠Q를 버리고, ♠9로 시작하면 ♠K를 가진 사람이 먹는다
      ending(["H3 S9 DK", "H5 S10 D2", "H4 SQ C8", "D3 SK C2"], {
        eater: (c) => (c === "HA" ? 2 : 1),
        broken: false,
      }),
    );
    expect(new Set(values).size).toBeGreaterThan(1);
  });

  it("내가 모든 점수 카드를 먹어 왔으면 끝까지 먹어 0점이 되는 수를 찾는다", () => {
    const values = expectSame(
      ending(["HA HK C5", "H2 C7 D2", "H3 C8 D3", "D4 D5 S2"], {
        eater: () => ME,
      }),
    );
    // ♥A와 ♥K로 하트를 모두 먹은 뒤에는 ♣5를 내줘도 0점이다. ♣5부터 내면 남이 하트를 먹을 수 있다
    expect(Math.min(...values)).toBe(0);
    expect(Math.max(...values)).toBeGreaterThan(0);
  });

  it("남이 점수 카드를 모두 먹으면 나는 26점이라, 한 장을 먹어 막는 수를 찾는다", () => {
    const values = expectSame(
      ending(["HK C2 D2", "HA HQ C9", "D3 D4 D5", "S2 S3 S4"], {
        eater: () => 1,
      }),
    );
    expect(values).toContain(26);
    expect(Math.min(...values)).toBeLessThan(26);
  });

  it("하트가 깨지지 않은 판에서는 하트로 시작하지 않고, 누가 버리면 그때부터 시작할 수 있다", () => {
    const state = ending(["H3 C4 D6", "H5 C7 D2", "H4 S8 S9", "H9 D5 S2"], {
      eater: (c) => (c === "SQ" ? 2 : 1),
      broken: false,
    });
    expectSame(state);
    expect(heartsEndMoves(heartsEndOf(state))).toEqual(["C4", "D6"]);
  });

  it("옵션 규칙(♠Q가 하트를 깸, ◆J −10, 문 슛은 내 점수 −26)도 엔진과 같다", () => {
    const rules: HeartsRules = {
      ...WINDOWS_RULES,
      queenBreaksHearts: true,
      jackOfDiamonds: true,
      moon: "self",
    };
    expectSame(
      ending(["H3 SK DJ", "H5 SQ D2", "H4 S8 DQ", "H9 D5 S2"], {
        eater: () => 0,
        broken: false,
        rules,
      }),
    );
  });
});

describe("수순", () => {
  it("고른 카드부터 판 끝까지, 따라가면 그 카드의 값이 나온다", () => {
    const start = heartsEndOf(dealtTo(2, 11, WINDOWS_RULES));
    const reader = new HeartsEndReader(ME);
    for (const { card, value } of reader.values(start)) {
      const line = reader.line(start, card);
      expect(line[0]).toBe(card);
      let now = start;
      for (const c of line) now = playHeartsEnd(now, c);
      expect(now.hands.flat()).toEqual([]);
      expect(reader.value(now)).toBe(value);
    }
  });
});
