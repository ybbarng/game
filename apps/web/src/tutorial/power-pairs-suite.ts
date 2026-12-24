/*
 * 시험 도우미(시험과 bench에서만 불러 쓴다): 마이티 초급 6 「마이티·조커·조커콜 쓰는 때」 설명의 근거. 같은 자리에서 두 수를 각각 둔 뒤
 * 고수 다섯이 끝까지 두게 하고, 여당 득점을 판마다 견준다.
 *
 * - 정해 주는 것은 그 자리의 수 하나다. 그 앞(선거와 프렌드 빼고 묻기부터)과 그 뒤는 모두 고수가 고르고, 두 갈래는 같은 난수로 이어 둔다.
 * - 패는 씨앗마다 섞고, 0번이 어림(`estimatePoints`)이 가장 높은 무늬로 최소 공약 13을 부른다. 어림이 13에 못 미치는 패는 뺀다.
 *   공약과 기루다는 바꾸지 않는다(lead-pairs-suite.ts와 같다. 그 파일은 기록 지문에 들어 있어 고치지 않고 따로 둔다).
 * - 프렌드는 정석대로 정한다: 마이티가 없으면 마이티, 마이티만 있으면 조커. 첫 턴에 조커를 버리는 자리만 조커콜 무늬 A다.
 * - 한 판에서 자리마다 처음 맞는 곳 하나만 잰다. 부른 카드가 나왔으면 그 뒤로는 찾지 않는다.
 * - 묶음 둘은 겹치지 않는 씨앗을 쓴다.
 */
import { createSearchBot, estimatePoints } from "@game/mighty-ai";
import {
  type Action,
  type Card,
  countPoints,
  createMatch,
  createRng,
  decisionFor,
  fullDeck,
  isJoker,
  jokerCallOf,
  type MatchState,
  mightyOf,
  type PlayerView,
  presetRules,
  type RngState,
  type RuleSet,
  rankPower,
  SUITS,
  type Suit,
  shuffleInPlace,
  step,
  suitOf,
  trickContext,
  trickWinnerIndex,
  viewOf,
} from "@game/mighty-engine";

const STANDARD = presetRules("standard5");
/** 첫 턴에 조커를 낼 수 있는 규칙. 첫 턴의 조커에 힘이 없는 것은 표준 그대로다 */
const JOKER_FIRST: RuleSet = { ...STANDARD, jokerInFirstTrick: true };
const DECLARER = 0;

export const POWER_PAIRS = {
  /** 자리 하나를 묶음마다 두는 판 수(갈래마다 이만큼) */
  rounds: 300,
  firstSeed: { a: 200_000_001, b: 300_000_001 },
  /** 둘째 턴부터 이 턴까지 찾는다 */
  lastTurn: 7,
  /** 점수 카드가 이만큼 나와 있으면 많은 턴으로 본다(docs/09) */
  richTrick: 2,
} as const;

export type PowerGroup = keyof typeof POWER_PAIRS.firstSeed;
export type Role = "주공" | "프렌드" | "야당";

type FriendKind = "mighty" | "joker" | "callAce";

/** 지금 둘 사람이 아는 것과, 읽는 쪽이 조건을 다시 볼 사실 */
interface Spot {
  seat: number;
  role: Role;
  hand: readonly Card[];
  /** 규칙대로 낼 수 있는 카드 */
  cards: readonly Card[];
  kiruda: Suit;
  mighty: Card;
  call: Card;
  leading: boolean;
  /** 조커콜을 외칠 수 있는가 */
  canCall: boolean;
  /** 지금 이 턴을 이기고 있는 사람 */
  winner: Role | null;
  /** 지금 내면 이 턴을 이기는 카드 */
  winning: readonly Card[];
  points: number;
  jokerOut: boolean;
}

type Play = Extract<Action, { type: "play" }>;

interface Situation {
  friend: FriendKind;
  turn: "first" | "later";
  pair: (spot: Spot) => readonly [Play, Play] | null;
}

const lowest = (cards: readonly Card[]) =>
  [...cards].sort(
    (a, b) =>
      countPoints([a]) - countPoints([b]) || rankPower(a) - rankPower(b),
  )[0];

const play = (card: Card): Play => ({ type: "play", card });

/** 조커콜 카드로 선을 잡아, 조커가 아직 안 나왔고 내게 없다: 외치며 내기 - 외치지 않고 내기 */
const callOrNot =
  (role: Role): Situation["pair"] =>
  ({ role: mine, hand, call, canCall, jokerOut }) =>
    mine === role && canCall && !jokerOut && !hand.some(isJoker)
      ? [{ type: "play", card: call, jokerCall: true }, play(call)]
      : null;

/** 상대편이 이기고 있는 턴에 그 카드로만 이길 수 있다: 그 카드 - 낼 수 있는 가장 낮은 카드 */
const spendOrSave =
  (
    role: Role,
    powerOf: (spot: Spot) => Card,
    rich: boolean,
  ): Situation["pair"] =>
  (spot) => {
    const { winner, winning, points, cards } = spot;
    const power = powerOf(spot);
    if (spot.role !== role || spot.leading) return null;
    // 야당에게는 아직 드러나지 않은 프렌드가 같은 편인지 보이지 않아, 주공이 이기고 있을 때만 본다
    if (winner !== (role === "야당" ? "주공" : "야당")) return null;
    if (points >= POWER_PAIRS.richTrick !== rich) return null;
    if (winning.length !== 1 || winning[0] !== power) return null;
    const low = lowest(cards.filter((c) => c !== power && !isJoker(c)));
    return low ? [play(power), play(low)] : null;
  };

/** 첫 턴에 조커를 버린다: 조커 - 낼 수 있는 가장 낮은 카드 */
const dropJoker =
  (role: Role): Situation["pair"] =>
  ({ role: mine, cards, leading }) => {
    const low = lowest(cards.filter((c) => !isJoker(c)));
    return mine === role && !leading && cards.includes("JK") && low
      ? [play("JK"), play(low)]
      : null;
  };

/** 이름은 「앞 수 - 뒤 수」 */
export const POWER_SITUATIONS = {
  /** 야당, 프렌드 카드가 조커: 조커콜을 외치며 내기 - 외치지 않고 내기 */
  callFriendJoker: { friend: "joker", turn: "later", pair: callOrNot("야당") },
  /** 야당, 프렌드 카드가 마이티(조커가 누구에게 있는지 모른다): 외치며 내기 - 외치지 않고 내기 */
  callUnknownJoker: {
    friend: "mighty",
    turn: "later",
    pair: callOrNot("야당"),
  },
  /** 주공, 프렌드 카드가 조커: 외치며 내기 - 외치지 않고 내기 */
  callOwnJoker: { friend: "joker", turn: "later", pair: callOrNot("주공") },
  /** 야당이 선, 프렌드 카드가 마이티: 마이티 무늬의 가장 낮은 카드 - 기루다가 아닌 다른 무늬의 가장 낮은 카드 */
  pullMighty: {
    friend: "mighty",
    turn: "later",
    pair: ({ role, leading, cards, mighty, kiruda }) => {
      if (role !== "야당" || !leading) return null;
      const plain = cards.filter((c) => !isJoker(c) && suitOf(c) !== kiruda);
      const same = lowest(plain.filter((c) => suitOf(c) === suitOf(mighty)));
      const other = lowest(plain.filter((c) => suitOf(c) !== suitOf(mighty)));
      return same && other ? [play(same), play(other)] : null;
    },
  },
  /** 마이티를 쥔 프렌드, 점수 카드 0~1장인 턴: 마이티 - 가장 낮은 카드 */
  friendMightyPoor: {
    friend: "mighty",
    turn: "later",
    pair: spendOrSave("프렌드", (s) => s.mighty, false),
  },
  /** 마이티를 쥔 프렌드, 점수 카드 2장 이상인 턴: 마이티 - 가장 낮은 카드 */
  friendMightyRich: {
    friend: "mighty",
    turn: "later",
    pair: spendOrSave("프렌드", (s) => s.mighty, true),
  },
  /** 조커를 쥔 야당, 프렌드 카드가 마이티, 점수 카드 0~1장인 턴: 조커 - 가장 낮은 카드 */
  foeJokerPoor: {
    friend: "mighty",
    turn: "later",
    pair: spendOrSave("야당", () => "JK", false),
  },
  /** 조커를 쥔 야당, 프렌드 카드가 마이티, 점수 카드 2장 이상인 턴: 조커 - 가장 낮은 카드 */
  foeJokerRich: {
    friend: "mighty",
    turn: "later",
    pair: spendOrSave("야당", () => "JK", true),
  },
  /** 첫 턴에 조커를 낼 수 있는 규칙, 주공이 조커콜 카드를 쥐고 그 무늬 A를 부름, 조커를 쥔 야당: 조커 - 가장 낮은 카드 */
  dropFoeJoker: { friend: "callAce", turn: "first", pair: dropJoker("야당") },
  /** 같은 규칙과 부름, 조커와 그 A를 함께 쥔 프렌드: 조커 - 가장 낮은 카드 */
  dropFriendJoker: {
    friend: "callAce",
    turn: "first",
    pair: dropJoker("프렌드"),
  },
} as const satisfies Record<string, Situation>;

export type PowerId = keyof typeof POWER_SITUATIONS;
export const POWER_IDS = Object.keys(POWER_SITUATIONS) as PowerId[];

/** [씨앗, 턴, 앞 수를 뒀을 때 여당 득점, 뒤 수를 뒀을 때 여당 득점]. 자리의 패는 `findSpots`가 씨앗에서 다시 만든다 */
export type PowerPair = [
  seed: number,
  turn: number,
  front: number,
  back: number,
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

function botStep(state: MatchState, rng: RngState) {
  const view = keepGoal(viewOf(state, state.round.turn as number));
  const { state: next, events } = act(state, bot.decide(view, rng));
  for (const e of events)
    if (e.type === "roundScored")
      return { state: next, points: e.result.rulingPoints };
  return { state: next, points: null };
}

const roleOf = ({ round }: MatchState, seat: number): Role =>
  seat === DECLARER ? "주공" : seat === round.friend ? "프렌드" : "야당";

function spotOf(state: MatchState): Spot | null {
  const { round } = state;
  const seat = round.turn as number;
  const decision = decisionFor(state, seat);
  if (decision?.kind !== "play") return null;
  const kiruda = round.goal?.kiruda as Suit;
  const plays = round.trick?.plays ?? [];
  const trick = {
    cards: plays.map((p) => p.card),
    jokerSuit: round.trick?.jokerSuit ?? null,
    jokerCalled: round.trick?.jokerCalled ?? false,
  };
  const ctx = trickContext(state);
  const best = plays[plays.length ? trickWinnerIndex(ctx, trick) : -1];
  return {
    seat,
    role: roleOf(state, seat),
    hand: round.hands[seat] as Card[],
    cards: decision.cards,
    kiruda,
    mighty: mightyOf(state.rules, kiruda),
    call: jokerCallOf(state.rules, kiruda),
    leading: decision.leading,
    canCall: decision.jokerCallCard !== null,
    winner: best ? roleOf(state, best.seat) : null,
    winning: decision.leading
      ? []
      : decision.cards.filter(
          (c) =>
            trickWinnerIndex(ctx, { ...trick, cards: [...trick.cards, c] }) ===
            trick.cards.length,
        ),
    points: countPoints(trick.cards),
    jokerOut: round.jokerUsed,
  };
}

/** 그 수를 둔 뒤 판 끝까지 고수가 둔다 */
function playOut(state: MatchState, action: Action, seed: number) {
  const rng = createRng(seed ^ 0x2545f491);
  let now = act(state, action).state;
  for (;;) {
    const { state: next, points } = botStep(now, rng);
    if (points !== null) return points;
    now = next;
  }
}

/** 프렌드를 부르고 첫 턴을 앞둔 판. 이 씨앗의 패가 그 프렌드에 맞지 않으면 null */
function openRound(friend: FriendKind, seed: number, rng: RngState) {
  const rules = friend === "callAce" ? JOKER_FIRST : STANDARD;
  const deck = fullDeck();
  shuffleInPlace(createRng(seed), deck);
  const hands = [0, 1, 2, 3, 4].map((s) => deck.slice(s * 10, s * 10 + 10));
  const kitty = deck.slice(50);
  const hand = hands[DECLARER] as Card[];
  const kiruda = SUITS.map((suit) => ({
    suit,
    points: estimatePoints(rules, hand, suit),
  })).reduce((a, b) => (b.points > a.points ? b : a));
  if (kiruda.points < rules.minGoal) return null;
  // 고수가 묻기를 고르기 전에, 바닥까지 받은 13장으로 맞지 않는 패를 먼저 뺀다
  const held = [...hand, ...kitty];
  const mighty = mightyOf(rules, kiruda.suit);
  const call = jokerCallOf(rules, kiruda.suit);
  const callAce = `${suitOf(call)}A` as Card;
  const card =
    friend === "mighty" ? mighty : friend === "joker" ? "JK" : callAce;
  if (held.includes(card)) return null;
  if (friend !== "mighty" && !held.includes(mighty)) return null;
  // 조커콜 무늬 A가 마이티면(기루다가 ♣이고 마이티가 ♠A) 마이티를 부르는 것이라 이 자리가 아니다
  if (friend === "callAce" && callAce === mighty) return null;
  if (friend === "callAce" && (!held.includes(call) || held.includes("JK")))
    return null;

  let { state } = createMatch({
    rules,
    seed,
    firstBeginner: DECLARER,
    presetDeal: { hands, kitty },
  });
  while (state.round.phase === "election")
    state = act(
      state,
      state.round.turn === DECLARER && !state.round.election.goal
        ? { type: "bid", goal: { kiruda: kiruda.suit, score: rules.minGoal } }
        : { type: "pass" },
    ).state;
  state = botStep(state, rng).state;
  const buried = state.round.discarded;
  if (buried.includes(mighty)) return null;
  if (friend === "callAce" && buried.includes(call)) return null;
  state = act(state, { type: "friend", friend: { kind: "card", card } }).state;
  return { state, card };
}

export interface PowerSpot {
  state: MatchState;
  turn: number;
  pair: readonly [Play, Play];
}

/** 그 씨앗의 판에서 자리마다 처음 맞는 곳. 프렌드가 같은 자리들은 한 판에서 함께 찾는다(함께 찾아도 결과는 같다) */
export function findSpots(
  ids: readonly PowerId[],
  seed: number,
): Partial<Record<PowerId, PowerSpot>> {
  const found: Partial<Record<PowerId, PowerSpot>> = {};
  for (const friend of new Set(ids.map((id) => POWER_SITUATIONS[id].friend))) {
    const rng = createRng(seed ^ 0x5bd1e995);
    const open = openRound(friend, seed, rng);
    if (!open) continue;
    let { state } = open;
    const left = new Set(
      ids.filter((id) => POWER_SITUATIONS[id].friend === friend),
    );
    const last = friend === "callAce" ? 1 : POWER_PAIRS.lastTurn;
    while (left.size && state.round.trickIndex < last) {
      const { round } = state;
      const out = [...round.tricks, ...(round.trick ? [round.trick] : [])].some(
        (t) => t.plays.some((p) => p.card === open.card),
      );
      if (out) break;
      const turn = round.trickIndex + 1;
      const spot = spotOf(state);
      if (spot)
        for (const id of left) {
          const situation: Situation = POWER_SITUATIONS[id];
          if ((situation.turn === "first") !== (turn === 1)) continue;
          const pair = situation.pair(spot);
          if (!pair) continue;
          left.delete(id);
          found[id] = { state, turn, pair };
        }
      if (left.size) state = botStep(state, rng).state;
    }
  }
  return found;
}

/** 두 갈래를 끝까지 둔다 */
export const playPower = (
  { state, turn, pair }: PowerSpot,
  seed: number,
): PowerPair => [
  seed,
  turn,
  playOut(state, pair[0], seed),
  playOut(state, pair[1], seed),
];

/** 자리마다 `rounds`판이 찰 때까지 씨앗을 차례로 본다. `resume`이 있으면 이어서 잰다 */
export function measurePower(
  ids: readonly PowerId[],
  group: PowerGroup,
  {
    rounds = POWER_PAIRS.rounds,
    each = () => {},
    resume,
  }: {
    rounds?: number;
    each?: (seed: number, pairs: Record<string, PowerPair[]>) => void;
    resume?: { seed: number; pairs: Record<string, PowerPair[]> };
  } = {},
): Record<string, PowerPair[]> {
  const pairs: Record<string, PowerPair[]> =
    resume?.pairs ?? Object.fromEntries(ids.map((id) => [id, []]));
  let seed: number = resume?.seed ?? POWER_PAIRS.firstSeed[group];
  for (; ; seed++) {
    const left = ids.filter((id) => (pairs[id]?.length ?? 0) < rounds);
    if (!left.length) return pairs;
    const spots = findSpots(left, seed);
    for (const id of left) {
      const spot = spots[id];
      if (spot) pairs[id]?.push(playPower(spot, seed));
    }
    if (Object.keys(spots).length) each(seed + 1, pairs);
  }
}
