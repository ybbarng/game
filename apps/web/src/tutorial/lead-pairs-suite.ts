/*
 * 시험 도우미(시험과 bench에서만 불러 쓴다): 마이티 초급 4 「주공의 첫 턴과 기루다 빼기」 설명의 근거. 주공이 선인 같은 자리에서 카드
 * 두 장을 각각 내 본 뒤 고수 다섯이 끝까지 두게 하고, 여당 득점을 판마다 견준다.
 *
 * - 정해 주는 것은 그 자리에서 내는 카드 하나다. 그 앞의 턴(첫 턴 자리는 묻기까지)과 그 뒤는 모두 고수가 고르고, 두 갈래는 같은 난수로 이어 둔다.
 * - 패는 씨앗마다 섞고, 0번이 어림(`estimatePoints`)이 가장 높은 무늬로 최소 공약을 부른다. 어림이 최소 공약에 못 미치는 패는 뺀다.
 *   공약과 기루다는 바꾸지 않는다(bid-cells-suite.ts와 같다).
 * - 프렌드는 고수가 고르지 않고 정석대로 정한다: 마이티가 없으면 마이티, 마이티만 있으면 조커, 둘 다 있으면 기루다 A.
 * - 묶음 둘은 겹치지 않는 씨앗을 쓴다.
 */
import { createSearchBot, estimatePoints } from "@game/mighty-ai";
import {
  type Action,
  type Card,
  countPoints,
  createMatch,
  createRng,
  fullDeck,
  type MatchState,
  mightyOf,
  type PlayerView,
  presetRules,
  type RngState,
  rankOf,
  rankPower,
  SUITS,
  type Suit,
  shuffleInPlace,
  step,
  suitOf,
  viewOf,
} from "@game/mighty-engine";

const RULES = presetRules("standard5");
const DECLARER = 0;

export const LEAD_PAIRS = {
  /** 자리 하나를 묶음마다 두는 판 수(갈래마다 이만큼) */
  rounds: 300,
  firstSeed: { a: 1, b: 100_000_001 },
  /** 기루다를 내는 자리는 둘째~넷째 턴에서 찾는다 */
  lastTurn: 4,
} as const;

export type PairGroup = keyof typeof LEAD_PAIRS.firstSeed;

interface Spot {
  hand: readonly Card[];
  kiruda: Suit;
  mighty: Card;
  /** 내 기루다, 높은 것부터 */
  trumps: readonly Card[];
  /** 마이티가 아닌 다른 무늬 A */
  aces: readonly Card[];
}

type FriendKind = "mighty" | "joker" | "ace";

interface Situation {
  turn: "first" | "later";
  friend: readonly FriendKind[];
  /** 견줄 두 카드. 이 자리가 아니면 null */
  pair: (spot: Spot) => readonly [Card, Card] | null;
}

const lowest = (cards: readonly Card[]) =>
  [...cards].sort(
    (a, b) =>
      countPoints([a]) - countPoints([b]) || rankPower(a) - rankPower(b),
  )[0];

const ends = ({ trumps }: Spot) =>
  trumps.length >= 2
    ? ([trumps[0] as Card, trumps.at(-1) as Card] as const)
    : null;

/** 이름은 「앞 카드 - 뒤 카드」 */
export const SITUATIONS = {
  /** 조커 프렌드, 첫 턴: 마이티 - 가장 낮은 다른 무늬 카드. A가 있는 패도 섞여 있어 읽는 쪽이 가른다(lead-aces-suite.ts) */
  firstMightyLow: {
    turn: "first",
    friend: ["joker"],
    pair: ({ hand, mighty, kiruda }) => {
      const low = lowest(
        hand.filter((c) => c !== mighty && suitOf(c) !== kiruda),
      );
      return low ? [mighty, low] : null;
    },
  },
  /** 조커 프렌드, 다른 무늬 A가 있는 첫 턴: 마이티 - 그 A */
  firstMightyAce: {
    turn: "first",
    friend: ["joker"],
    pair: ({ mighty, aces }) => (aces[0] ? [mighty, aces[0]] : null),
  },
  /** 프렌드가 기루다 A가 아닐 때, 둘째 턴부터: 가장 높은 기루다 - 다른 무늬 A */
  trumpOrAce: {
    turn: "later",
    friend: ["mighty", "joker"],
    pair: ({ trumps, aces }) =>
      trumps.length >= 2 && aces[0] ? [trumps[0] as Card, aces[0]] : null,
  },
  /** 마이티 프렌드, 둘째 턴부터: 가장 높은 기루다 - 가장 낮은 기루다 */
  highLowMightyFriend: { turn: "later", friend: ["mighty"], pair: ends },
  /** 조커 프렌드, 둘째 턴부터(마이티는 받았지만 그 전에 냈을 수 있다): 가장 높은 기루다 - 가장 낮은 기루다 */
  highLowJokerFriend: { turn: "later", friend: ["joker"], pair: ends },
  /** 기루다 A 프렌드, 둘째 턴부터: 가장 높은 기루다 - 가장 낮은 기루다 */
  highLowAceFriend: { turn: "later", friend: ["ace"], pair: ends },
} as const satisfies Record<string, Situation>;

export type SituationId = keyof typeof SITUATIONS;
export const SITUATION_IDS = Object.keys(SITUATIONS) as SituationId[];

/** 첫 턴을 이긴 사람 */
export type FirstWinner = "주공" | "프렌드" | "야당";

/**
 * [씨앗, 턴, 앞 카드를 냈을 때 여당 득점, 뒤 카드를 냈을 때 여당 득점]. 첫 턴 자리는 두 갈래에서 첫 턴을 이긴 사람을 함께 적는다
 */
export type Pair = [
  seed: number,
  turn: number,
  front: number,
  back: number,
  winners?: [FirstWinner, FirstWinner],
];

const act = (state: MatchState, action: Action) => {
  const result = step(state, state.round.turn as number, action);
  if (!result.ok) throw new Error(`${JSON.stringify(action)}: ${result.error}`);
  return result;
};

const keepGoal = (view: PlayerView): PlayerView =>
  view.decision?.kind === "exchange"
    ? {
        ...view,
        decision: { ...view.decision, goals: [view.decision.electedGoal] },
      }
    : view;

const bot = createSearchBot();

/** 고수가 한 수 둔다. 판이 끝나면 여당 득점을 돌려준다 */
function botStep(state: MatchState, rng: RngState) {
  const view = keepGoal(viewOf(state, state.round.turn as number));
  const { state: next, events } = act(state, bot.decide(view, rng));
  for (const e of events)
    if (e.type === "roundScored")
      return { state: next, points: e.result.rulingPoints };
  return { state: next, points: null };
}

/** 그 카드를 낸 뒤 판 끝까지 고수가 둔다. `order`가 수를 돌려주는 자리에서는 고수 대신 그 수를 둔다 */
export function playOut(
  state: MatchState,
  card: Card,
  seed: number,
  order: (now: MatchState) => Action | null = () => null,
): { points: number; end: MatchState } {
  const rng = createRng(seed ^ 0x2545f491);
  let now = act(state, { type: "play", card }).state;
  for (;;) {
    const told = order(now);
    if (told) {
      now = act(now, told).state;
      continue;
    }
    const { state: next, points } = botStep(now, rng);
    if (points !== null) return { points, end: next };
    now = next;
  }
}

function spotOf(state: MatchState, kiruda: Suit): Spot {
  const hand = state.round.hands[DECLARER] as readonly Card[];
  const mighty = mightyOf(RULES, kiruda);
  return {
    hand,
    kiruda,
    mighty,
    trumps: hand
      .filter((c) => c !== mighty && suitOf(c) === kiruda)
      .sort((a, b) => rankPower(b) - rankPower(a)),
    aces: hand.filter(
      (c) => c !== mighty && suitOf(c) !== kiruda && rankOf(c) === "A",
    ),
  };
}

/** 견줄 두 카드를 낼 자리까지 둔 판. 그 씨앗의 패가 이 자리에 맞지 않으면 null */
export function findSpot(
  id: SituationId,
  seed: number,
): { state: MatchState; turn: number; pair: readonly [Card, Card] } | null {
  const situation: Situation = SITUATIONS[id];
  const deck = fullDeck();
  shuffleInPlace(createRng(seed), deck);
  const hands = [0, 1, 2, 3, 4].map((s) => deck.slice(s * 10, s * 10 + 10));
  const kitty = deck.slice(50);
  const hand = hands[DECLARER] as Card[];
  const kiruda = SUITS.map((suit) => ({
    suit,
    points: estimatePoints(RULES, hand, suit),
  })).reduce((a, b) => (b.points > a.points ? b : a));
  if (kiruda.points < RULES.minGoal) return null;
  // 고수가 묻기를 고르기 전에, 바닥까지 받은 13장으로 이 자리가 될 수 없는 패를 먼저 뺀다
  const held = [...hand, ...kitty];
  const mighty = held.includes(mightyOf(RULES, kiruda.suit));
  const kind = !mighty ? "mighty" : held.includes("JK") ? "ace" : "joker";
  if (!situation.friend.includes(kind)) return null;
  const ace = `${kiruda.suit}A` as Card;
  if (kind === "ace" && held.includes(ace)) return null;

  const rng = createRng(seed ^ 0x5bd1e995);
  let { state } = createMatch({
    rules: RULES,
    seed,
    firstBeginner: DECLARER,
    presetDeal: { hands, kitty },
  });
  while (state.round.phase === "election")
    state = act(
      state,
      state.round.turn === DECLARER && !state.round.election.goal
        ? { type: "bid", goal: { kiruda: kiruda.suit, score: RULES.minGoal } }
        : { type: "pass" },
    ).state;
  state = botStep(state, rng).state;
  const card =
    kind === "mighty"
      ? mightyOf(RULES, kiruda.suit)
      : kind === "joker"
        ? "JK"
        : ace;
  // 고수가 부를 카드를 묻었으면(기루다 A는 쥐지 않았다) 그 패는 쓰지 않는다
  if (state.round.discarded.includes(mightyOf(RULES, kiruda.suit))) return null;
  state = act(state, { type: "friend", friend: { kind: "card", card } }).state;

  const last = situation.turn === "first" ? 1 : LEAD_PAIRS.lastTurn;
  while (state.round.trickIndex < last) {
    const turn = state.round.trickIndex + 1;
    const leading =
      state.round.turn === DECLARER && state.round.trick?.plays.length === 0;
    if (leading && (situation.turn === "first" || turn >= 2)) {
      const pair = situation.pair(spotOf(state, kiruda.suit));
      // 부른 카드가 이미 나왔으면 프렌드를 두고 견주는 자리가 아니다
      const out = state.round.tricks.some((t) =>
        t.plays.some((p) => p.card === card),
      );
      if (pair && !out) return { state, turn, pair };
      if (situation.turn === "first") return null;
    }
    state = botStep(state, rng).state;
  }
  return null;
}

/** 그 씨앗의 패가 이 자리에 맞으면 두 갈래를 두고, 아니면 null */
export function playPair(id: SituationId, seed: number): Pair | null {
  const spot = findSpot(id, seed);
  if (!spot) return null;
  const { state, turn, pair } = spot;
  const [front, back] = [
    playOut(state, pair[0], seed),
    playOut(state, pair[1], seed),
  ];
  const winner = ({ end: { round } }: { end: MatchState }): FirstWinner => {
    const seat = round.tricks[0]?.winner;
    if (seat === DECLARER) return "주공";
    return seat === round.friend ? "프렌드" : "야당";
  };
  return [
    seed,
    turn,
    front.points,
    back.points,
    ...(turn === 1
      ? ([[winner(front), winner(back)]] as [[FirstWinner, FirstWinner]])
      : ([] as [])),
  ];
}

/** 두 갈래의 여당 득점 평균, 차(앞 − 뒤)와 표준 오차, 갈린 판 수 */
export function pairStats(pairs: readonly Pair[]) {
  const n = pairs.length;
  const mean = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / n;
  const diffs = pairs.map(([, , front, back]) => front - back);
  const diff = mean(diffs);
  const se = Math.sqrt(
    diffs.reduce((sum, d) => sum + (d - diff) ** 2, 0) / (n - 1) / n,
  );
  return {
    n,
    front: mean(pairs.map((p) => p[2])),
    back: mean(pairs.map((p) => p[3])),
    diff,
    se,
    split: diffs.filter((d) => d !== 0).length,
  };
}

/** 가르칠 만큼 뚜렷한가: 두 묶음의 차가 모두 표준 오차의 세 배를 넘고 방향이 같다 */
export function clearLead(
  a: readonly Pair[],
  b: readonly Pair[],
): "front" | "back" | null {
  const [x, y] = [pairStats(a), pairStats(b)];
  if (![x, y].every((s) => Math.abs(s.diff) > 3 * s.se)) return null;
  if (x.diff > 0 && y.diff > 0) return "front";
  return x.diff < 0 && y.diff < 0 ? "back" : null;
}

export function measurePairs(
  id: SituationId,
  group: PairGroup,
  each: (pairs: readonly Pair[]) => void = () => {},
  rounds: number = LEAD_PAIRS.rounds,
): Pair[] {
  const pairs: Pair[] = [];
  for (let seed: number = LEAD_PAIRS.firstSeed[group]; ; seed++) {
    const pair = playPair(id, seed);
    if (!pair) continue;
    pairs.push(pair);
    each(pairs);
    if (pairs.length === rounds) return pairs;
  }
}
