/*
 * 시험 도우미(시험에서만 불러 쓴다): 판정 자료가 있는 문제의 답을 **주어진 규칙으로** 엔진에 물어 구한다. 단원 시험은 표준 규칙의 답이
 * 정답과 같은지 보고, standard-rule-lines.test.ts는 다른 기본 제공 규칙에서 답이 바뀌는 문제만 「표준 규칙으로」라고 말하는지 본다.
 */
import {
  type Card,
  createMatch,
  createScenario,
  decisionFor,
  deckFor,
  fullDeck,
  type GameEvent,
  isDealMiss,
  isJoker,
  isValidBid,
  jokerCallOf,
  type MatchState,
  playableCards,
  playDecision,
  presetRules,
  type RuleSet,
  type Suit,
  scoreRound,
  step,
  suitOf,
  type TrickCards,
  type TrickContext,
  trickWinnerIndex,
} from "@game/mighty-engine";

import { BID_STEP_DATA as BID_COUNT_DATA } from "./bid-count-lessons";
import { BID_STEP_DATA as BID_VALUE_DATA } from "./bid-value-lessons";
import { COUNT_STEP_DATA } from "./count-lessons";
import {
  type Call,
  ELECTION_PROBLEMS,
  ELECTION_STEP_DATA,
  type ElectionProblem,
  type Next,
} from "./election-lessons";
import { ENDGAME_STEP_DATA, type EndScene } from "./endgame-lessons";
import {
  EndReader,
  type EndState,
  endStateOf,
  type Move,
} from "./endgame-solver-suite";
import { FRIEND_STEP_DATA } from "./friend-lessons";
import { FRIEND_PLAY_DATA } from "./friend-play-lessons";
import {
  type CallOutcome,
  JOKER_STEP_DATA,
  type JokerProblem,
  type TrickScene,
} from "./joker-lessons";
import {
  JOKER_PLAY_DATA,
  JOKER_READ_DATA,
  type JokerReadProblem,
} from "./joker-play-lessons";
import {
  FIRST_STEP_DATA,
  type FirstProblem,
  LEAD_STEP_DATA,
} from "./lead-lessons";
import type { Step as TutorialStep } from "./lessons";
import {
  ME,
  type RecordGame,
  RefusedAction,
  replayGame,
} from "./mighty-record";
import {
  DEALS,
  type Deal,
  type MoneyProblem,
  NO_TRUMP_DATA,
  NO_TRUMP_MONEY_DATA,
} from "./no-trump-lessons";
import { countWorlds } from "./odds-exact-suite";
import {
  COMBO_QUESTION,
  DEAL_MISS_QUESTION,
  ODDS_STEP_DATA,
} from "./odds-lessons";
import { isCompare } from "./odds-quiz";
import { plainAnswer } from "./plain-answers-suite";
import {
  type CallResult,
  POWER_RULE_DATA,
  POWER_STEP_DATA,
  type PowerRuleProblem,
} from "./power-lessons";
import {
  ROOM_STEP_DATA,
  type RoomProblem,
  roomRules,
} from "./room-rules-lessons";
import { RUFF_STEP_DATA } from "./ruff-lessons";
import {
  bidCountAnswer,
  bidValueAnswer,
  bidValueGiven,
  countAnswer,
  oddsCounted,
  ruffAnswer,
} from "./rule-answers-play-suite";
import { SCORE_STEP_DATA } from "./score-lessons";
import {
  type ScoreAsked,
  type ScoreScene,
  type ScoreValue,
  SEATS,
} from "./score-quiz";
import { seatAnswer } from "./seat-answers-suite";
import { SEAT_STEP_DATA, seatRules } from "./seat-lessons";
import { twoAnswer } from "./two-answers-suite";
import { TWO_STEP_DATA } from "./two-lessons";
import { VOID_STEP_DATA } from "./void-lessons";
import type { VoidAsked } from "./void-quiz";
import {
  BURIED,
  isSuit,
  isTheJoker,
  type Wanted,
  Worlds,
} from "./void-worlds-suite";

const STANDARD = presetRules("standard5");

/** 그 규칙에서는 나올 수 없는 판이다(가장 낮은 공약보다 낮게 불렀다 등). 그 방 사람은 이 물음을 만날 수 없다 */
export class NotPlayed extends Error {}

/* ---------- 조커·조커콜 ---------- */

/** 장면이 있는 문제. 「마이티와 조커」·「조커콜」·「방마다 다른 규칙」이 함께 쓴다 */
type WithScene = { scene: TrickScene };

const contextOf = (p: WithScene, rules: RuleSet): TrickContext => ({
  rules,
  kiruda: p.scene.kiruda,
  trickIndex: p.scene.turn - 1,
});
const trickOf = (p: WithScene): TrickCards => ({
  cards: p.scene.played,
  jokerSuit: p.scene.suit ?? null,
  jokerCalled: p.scene.called ?? false,
});

/** 그 판에서 이 손으로 낼 수 있는 카드 */
export const jokerPlayable = (
  p: WithScene,
  hand: readonly Card[],
  rules: RuleSet = STANDARD,
) => playableCards(contextOf(p, rules), hand, trickOf(p));

/** 그 턴을 이긴 카드 */
export const jokerWinner = (p: WithScene, rules: RuleSet = STANDARD) =>
  p.scene.played[trickWinnerIndex(contextOf(p, rules), trickOf(p))] as Card;

/** 엔진으로 두어 본 조커콜: ♣3으로 외칠 수 있는지, 외치면 다른 사람의 조커가 나오는지 */
export function callOutcome(
  p: Pick<Extract<JokerProblem, { ask: "call" }>, "scene" | "joker">,
  rules: RuleSet = STANDARD,
  joker = p.joker,
): CallOutcome {
  // 물음이 말하는 조커콜 카드(표준 규칙). 다른 카드가 조커콜 카드인 방이면 이 카드로는 외칠 수 없다
  const call = jokerCallOf(STANDARD, p.scene.kiruda);
  // 엔진이 내 차례에 조커콜을 고르게 해 주는지 본다
  const mine = playDecision(
    contextOf(p, rules),
    [call, "S5"],
    trickOf(p),
    joker === "played",
  );
  if (mine.kind !== "play" || mine.jokerCallCard !== call) return "cannot";
  const hands: Card[][] = [
    joker === "mine" ? [call, "JK"] : [call, "S5"],
    ["C9", "S6"],
    ["C8", "S7"],
    joker === "other" ? ["JK", "C7"] : ["C7", "S8"],
    ["C6", "S9"],
  ];
  let state = createScenario({
    rules,
    phase: "play",
    declarer: 0,
    goal: { kiruda: p.scene.kiruda, score: 14 },
    trickIndex: p.scene.turn - 1,
    hands,
    ...(joker === "buried" ? { discarded: ["JK", "D2", "D3"] } : {}),
  });
  // 엔진이 이 판에서도 조커콜을 고르게 해 주는지 본다(버린 조커는 나온 것으로 치지 않는다)
  const now = decisionFor(state, 0);
  if (joker !== "played" && !(now?.kind === "play" && now.jokerCallCard))
    throw new Error("판을 두어 보니 조커콜을 고를 수 없다");
  const out: Card[] = [];
  const play = (card: Card, jokerCall = false) => {
    const result = step(state, state.round.turn as number, {
      type: "play",
      card,
      ...(jokerCall ? { jokerCall } : {}),
    });
    if (!result.ok) throw new Error(result.error);
    state = result.state;
    out.push(card);
  };
  play(call, true);
  for (let i = 1; i < 5; i++) {
    const decision = decisionFor(state, state.round.turn as number);
    if (decision?.kind !== "play") throw new Error("낼 차례가 아니다");
    // 조커를 낼 수밖에 없을 때만 낸다
    play(
      (decision.cards.find((c) => !isJoker(c)) ?? decision.cards[0]) as Card,
    );
  }
  return out.some(isJoker) ? "pulls" : "nothing";
}

const jokerAnswer = (p: JokerProblem, rules: RuleSet): unknown => {
  if (p.ask === "playable") return [...jokerPlayable(p, p.hand, rules)].sort();
  return p.ask === "winner" ? jokerWinner(p, rules) : callOutcome(p, rules);
};

/* ---------- 방마다 다른 규칙 ---------- */

/** 「방마다 다른 규칙」 문제의 답을 이 규칙으로 구한다 */
export function roomAnswer(p: RoomProblem, rules: RuleSet): unknown {
  switch (p.ask) {
    case "playable":
      return [...jokerPlayable(p, p.hand, rules)].sort();
    case "winner":
      return jokerWinner(p, rules);
    case "call":
      return callOutcome(p, rules);
    case "lowest": {
      const { kiruda, before } = p;
      const bids = Array.from({ length: 25 }, (_, i) => i + 1);
      return bids.find((score) => isValidBid(rules, before, { kiruda, score }));
    }
    case "points":
      return scoreRound({
        rules,
        goal: { kiruda: "S", score: 14 },
        players: [0, 1, 2, 3, 4],
        declarer: 0,
        friend: 1,
        noFriendDeclared: false,
        scoredBySeat: [p.won, 0, 20 - p.won - p.buried, 0, 0],
        discardedPoints: p.buried,
        money: [100, 100, 100, 100, 100],
      }).rulingPoints;
  }
}

/* ---------- 선거 ---------- */

/** 딜러부터 `calls`대로 부르고 포기한다. `mine`은 내 손 */
export function election(
  dealer: number,
  calls: readonly Call[],
  { rules = STANDARD, mine }: { rules?: RuleSet; mine?: readonly Card[] } = {},
) {
  const rest = deckFor(rules).filter((c) => !mine?.includes(c));
  const hands = [0, 1, 2, 3, 4].map((seat) =>
    seat === ME && mine ? [...mine] : rest.splice(0, 10),
  );
  let { state } = createMatch({
    rules,
    seed: 1,
    firstBeginner: dealer,
    presetDeal: { hands, kitty: rest },
  });
  const events: GameEvent[] = [];
  calls.forEach((call, i) => {
    // 적은 차례가 엔진의 차례와 같은지도 본다
    const seat = (dealer + i) % 5;
    const result = step(
      state,
      seat,
      call ? { type: "bid", goal: call } : { type: "pass" },
    );
    if (!result.ok) throw new NotPlayed(`${i + 1}번째: ${result.error}`);
    state = result.state;
    events.push(...result.events);
  });
  return { state, events };
}

function nextOf(
  p: Extract<ElectionProblem, { ask: "next" }>,
  rules: RuleSet = STANDARD,
): Next {
  const { state, events } = election(p.dealer, p.calls, { rules });
  if (events.some((e) => e.type === "allPassed")) return { kind: "redeal" };
  if (state.round.declarer !== null)
    return { kind: "elected", seat: state.round.declarer };
  return { kind: "turn", seat: state.round.turn as number };
}

export function electionAnswer(
  p: ElectionProblem,
  rules: RuleSet = STANDARD,
): unknown {
  switch (p.ask) {
    case "bid": {
      // 내 차례까지 온 선거면 엔진이 받는지 보고, 내 차례가 오지 않으면 부를 수 없다
      const { state } = election(p.dealer, p.calls, { rules });
      return step(state, ME, { type: "bid", goal: p.goal }).ok;
    }
    case "pass":
      return step(election(p.dealer, [], { rules }).state, ME, { type: "pass" })
        .ok;
    case "next":
      return nextOf(p, rules);
    case "dealMiss": {
      const { state } = election(p.dealer, p.calls, { rules, mine: p.hand });
      return step(state, ME, { type: "dealMiss" }).ok;
    }
    case "dealer": {
      // 물음은 패를 말하지 않으니, 그 규칙에서 딜미스를 선언할 수 있는 패를 쥐여 준다
      const mine = ELECTION_PROBLEMS.dealMiss
        .flatMap((q) => (q.ask === "dealMiss" ? [q.hand] : []))
        .find((hand) => isDealMiss(rules, hand, "NT"));
      if (!mine) throw new Error("딜미스 패가 없다");
      // 딜러부터 내 앞까지 포기하고 내가 딜미스를 선언한다
      const before = Array.from({ length: (5 - p.dealer) % 5 }, () => null);
      const { state } = election(p.dealer, before, { rules, mine });
      const result = step(state, ME, { type: "dealMiss" });
      if (!result.ok) throw new Error(result.error);
      if (result.state.round.turn !== result.state.round.beginner)
        throw new Error("다시 나눈 딜러가 첫 차례가 아니다");
      if (result.state.money.join() !== state.money.join())
        throw new Error("딜미스로 돈이 오갔다");
      return result.state.round.beginner;
    }
  }
}

/* ---------- 점수 ---------- */

export const moneyOf = (scene: ScoreScene) =>
  scene.money ?? SEATS.map(() => 100);
/** 같은 판을 아무도 돈이 모자라지 않게 */
const rich = (scene: ScoreScene): ScoreScene => ({
  ...scene,
  money: SEATS.map(() => 10_000),
});

export function scoreOf(scene: ScoreScene, rules: RuleSet = STANDARD) {
  // 여당이 딴 점수 카드는 모두 주공이, 나머지는 야당 한 사람이 딴 것으로 둔다(편마다 더한 값만 쓴다)
  const other = SEATS.findIndex(
    (_, s) => s !== scene.declarer && s !== scene.friend,
  );
  return scoreRound({
    rules,
    goal: scene.goal,
    players: SEATS.map((_, s) => s),
    declarer: scene.declarer,
    friend: scene.friend,
    noFriendDeclared: scene.friend === null,
    scoredBySeat: SEATS.map((_, s) =>
      s === scene.declarer ? scene.points : s === other ? 20 - scene.points : 0,
    ),
    discardedPoints: 0,
    money: moneyOf(scene),
  });
}

/** 모자라지 않을 때 그 자리가 내거나 받는 점수 */
export const dueOf = (
  scene: ScoreScene,
  seat: number,
  rules: RuleSet = STANDARD,
) => Math.abs((scoreOf(rich(scene), rules).money[seat] as number) - 10_000);

export function scoreAnswer(
  scene: ScoreScene,
  asked: ScoreAsked,
  rules: RuleSet = STANDARD,
): ScoreValue {
  const result = scoreOf(scene, rules);
  const change = (seat: number) =>
    (result.money[seat] as number) - (moneyOf(scene)[seat] as number);
  switch (asked.kind) {
    case "winner":
      return result.rulingWon;
    case "base":
      return result.base;
    case "each":
      return result.moved;
    case "pay":
      return dueOf(scene, asked.seat, rules);
    case "coin":
      return result.moved * 10;
    case "over":
      return result.money.some((m) => m <= 0);
    case "left":
      return (result.money[asked.seat] as number) * 10;
    case "gain":
      return change(asked.seat) * 10;
    case "friend":
      return declarerTakesFirstTrick(rules).friend === null;
    case "last": {
      const foes = SEATS.map((_, s) => s).filter(
        (s) => s !== scene.declarer && s !== scene.friend,
      );
      const least = Math.min(...foes.map(change));
      const lowest = foes.filter((s) => change(s) === least);
      if (lowest.length !== 1) throw new Error("가장 덜 받는 야당이 여럿");
      return lowest[0] as number;
    }
  }
}

/** 그 판에서 그 사람이 내는 점수 */
export function dealPays(
  { payer, goal, points }: MoneyProblem,
  deal: Deal,
  rules: RuleSet = STANDARD,
): number {
  const scene: ScoreScene = {
    goal: { kiruda: deal === "noTrump" ? "NT" : "H", score: goal },
    points: points[deal],
    declarer: 0,
    friend: deal === "alone" ? null : 1,
  };
  return dueOf(scene, payer === "주공" ? 0 : 2, rules);
}

/** 돈을 가장 많이 내는 판들 */
export function moneyAnswer(p: MoneyProblem, rules: RuleSet = STANDARD) {
  const deals = Object.keys(DEALS) as Deal[];
  const pays = deals.map((d) => dealPays(p, d, rules));
  return deals.filter((_, i) => pays[i] === Math.max(...pays));
}

/** 물음이 이미 말한 점수와 돈. 그 방에서 이 값이 다르면 물음의 판은 그 방에서 나올 수 없다 */
function scoreGiven(scene: ScoreScene, asked: ScoreAsked, rules: RuleSet) {
  const { base, moved } = scoreOf(scene, rules);
  if (asked.kind === "each") return base;
  return ["pay", "coin", "over", "left", "gain", "last"].includes(asked.kind)
    ? moved
    : null;
}

/** 초구 프렌드를 고른 주공(서연)이 ♣A로 첫 턴을 이기는 판을 엔진으로 끝까지 둔다 */
export function declarerTakesFirstTrick(rules: RuleSet = STANDARD) {
  const declarer = 2;
  const rest = deckFor(rules).filter((c) => c !== "CA");
  const hands = SEATS.map((_, s) =>
    s === declarer ? (["CA"] as Card[]) : ([] as Card[]),
  );
  const discarded: Card[] = [];
  let at = 0;
  for (const card of rest) {
    let tries = 0;
    while (tries < 5 && (hands[at % 5] as Card[]).length === 10) {
      at++;
      tries++;
    }
    (tries === 5 ? discarded : (hands[at % 5] as Card[])).push(card);
    at++;
  }
  let state = createScenario({
    rules,
    phase: "play",
    declarer,
    goal: { kiruda: "D", score: 16 },
    friend: { kind: "firstTrick" },
    trickIndex: 0,
    hands,
    discarded,
  });
  const played = (card: Card) => {
    const seat = state.round.turn as number;
    const result = step(state, seat, {
      type: "play",
      card,
      ...(isJoker(card) ? { jokerSuit: "S" as const } : {}),
    });
    if (!result.ok) throw new Error(result.error);
    state = result.state;
  };
  played("CA");
  let first: { winner: number; friend: number | null } | null = null;
  while (state.round.phase === "play") {
    const decision = decisionFor(state, state.round.turn as number);
    if (decision?.kind !== "play") throw new Error("낼 차례가 아니다");
    // 첫 턴은 ♣A가 이기게 마이티와 기루다를 뺀 카드를 낸다
    const plain = decision.cards.filter(
      (c) => c !== "SA" && !c.startsWith("D") && !isJoker(c),
    );
    played((plain[0] ?? decision.cards[0]) as Card);
    const trick = state.round.tricks[0];
    if (trick && !first)
      first = { winner: trick.winner, friend: state.round.friend };
  }
  return {
    winner: first?.winner,
    friend: first ? first.friend : undefined,
    round: state.round,
    money: state.money,
  };
}

/* ---------- 주공의 첫 턴 ---------- */

const act = (
  state: MatchState,
  action: Parameters<typeof step>[2],
): MatchState => {
  const result = step(state, state.round.turn as number, action);
  if (!result.ok) throw new Error(`${JSON.stringify(action)}: ${result.error}`);
  return result.state;
};
/** 지금 차례인 사람이 그 카드를 낼 수 있는가(조커콜로 내는 것까지) */
export const allowed = (state: MatchState, card: Card, jokerCall = false) =>
  step(state, state.round.turn as number, {
    type: "play",
    card,
    ...(jokerCall ? { jokerCall } : {}),
  }).ok;

/** 손을 정해 준 판. 0번이 주공이고 조커 프렌드 */
function dealt(
  kiruda: Suit,
  wanted: Record<number, readonly Card[]>,
  rules: RuleSet,
) {
  const used = new Set(Object.values(wanted).flat());
  const rest = fullDeck().filter((c) => !used.has(c));
  const hands = [0, 1, 2, 3, 4].map((seat) => {
    const own = [...(wanted[seat] ?? [])];
    return [...own, ...rest.splice(0, 10 - own.length)];
  });
  const goal = { kiruda, score: 15 };
  const start = createScenario({
    rules,
    phase: "exchange",
    declarer: ME,
    goal,
    hands,
    kitty: rest,
  });
  return act(act(start, { type: "exchange", goal, discard: rest }), {
    type: "friend",
    friend: { kind: "card", card: "JK" },
  });
}

/** 모두 정한 차례로 골라 한 턴을 끝낸 판. `prefer`가 고르지 않으면 낼 수 있는 첫 카드 */
function playTurn(
  state: MatchState,
  lead: Card,
  prefer: (cards: readonly Card[]) => Card | undefined,
) {
  let now = act(state, { type: "play", card: lead });
  while (now.round.tricks.length === state.round.tricks.length) {
    const seat = now.round.turn as number;
    const cards = (now.round.hands[seat] ?? []).filter((c) => allowed(now, c));
    now = act(now, {
      type: "play",
      // 첫 턴에 조커를 낼 수 있는 방에서도 조커는 아껴 둔다
      card:
        prefer(cards) ?? ((cards.find((c) => !isJoker(c)) ?? cards[0]) as Card),
    });
  }
  return now;
}

type First<C extends FirstProblem["concept"]> = Extract<
  FirstProblem,
  { concept: C }
>;

/** 보기마다: 첫 턴의 선이 낼 수 있는지, 간을 맞을 수 있게 나눈 판에서도 이기는지 */
export const sureLeads = (
  { kiruda, hand, choices }: First<"sure">,
  rules: RuleSet = STANDARD,
) =>
  choices.map((card) => {
    // 민준에게 기루다와 한 무늬만 몰아주어, 그 무늬가 아닌 선에는 간을 치게 한다
    const others = fullDeck().filter((c) => !hand.includes(c) && c !== "JK");
    const trumps = others.filter((c) => suitOf(c) === kiruda);
    const plain = others.filter(
      (c) => ![kiruda, suitOf(card)].includes(suitOf(c)),
    );
    const state = dealt(
      kiruda,
      { 0: hand, 1: [...trumps, ...plain].slice(0, 10), 4: ["JK"] },
      rules,
    );
    const can = allowed(state, card);
    const cut =
      can &&
      playTurn(state, card, (cards) => cards.find((c) => suitOf(c) === kiruda));
    return { card, can, wins: cut && cut.round.tricks[0]?.winner === ME };
  });

/** 첫 턴을 이겼을 때 둘째 턴에 조커콜을 외칠 수 있는 자리 */
export const callersAfterFirst = (
  data: First<"caller">,
  rules: RuleSet = STANDARD,
) =>
  [1, 2, 3, 4].filter((seat) => {
    // 그 자리에만 ◆A를 주고 내가 ◆2를 낸다
    const wanted: Record<number, Card[]> = {
      0: ["D2", "D4"],
      [data.joker]: ["JK"],
    };
    wanted[data.callCard] = [...(wanted[data.callCard] ?? []), "C3"];
    wanted[data.decoy] = [...(wanted[data.decoy] ?? []), "S3"];
    wanted[seat] = [...(wanted[seat] ?? []), "DA"];
    for (const s of [1, 2, 3, 4])
      if (s !== seat) wanted[s] = [...(wanted[s] ?? []), `D${s + 4}` as Card];
    const next = playTurn(dealt(data.kiruda, wanted, rules), "D2", (cards) =>
      cards.find((c) => c === "DA"),
    );
    if (next.round.turn !== seat) throw new Error("◆A가 첫 턴을 이기지 못했다");
    return (["C3", "S3"] as const).some(
      (c) => next.round.hands[seat]?.includes(c) && allowed(next, c, true),
    );
  });

/** 보기 가운데 조커콜을 외칠 수 있는 카드 */
export function callCards(data: First<"held">, rules: RuleSet = STANDARD) {
  const state = dealt(data.kiruda, { 0: data.choices, 4: ["JK"] }, rules);
  return data.choices.filter((card) => allowed(state, card, true));
}

const firstAnswer = (p: FirstProblem, rules: RuleSet): unknown => {
  if (p.concept === "sure")
    return sureLeads(p, rules).flatMap((s) => (s.wins ? [s.card] : []));
  return p.concept === "caller"
    ? callersAfterFirst(p, rules)
    : callCards(p, rules);
};

/* ---------- 마이티·조커·조커콜 쓰는 때 ---------- */

/** 선이 ♦Q를 낸 `turn`째 턴에 이 손으로 낼 수 있는 카드(기루다 ♥) */
const followable = (rules: RuleSet, turn: number, hand: readonly Card[]) =>
  playableCards({ rules, kiruda: "H", trickIndex: turn - 1 }, hand, {
    cards: ["DQ"],
    jokerSuit: null,
    jokerCalled: false,
  });

/** 규칙 문제의 답: 조커를 고를 수 있는 마지막 턴, 아홉째 턴에 낼 수 있는 카드, 조커콜이 이룬 것, 첫 턴을 이긴 카드 */
export function powerRuleAnswer(
  p: PowerRuleProblem,
  rules: RuleSet = STANDARD,
): unknown {
  switch (p.concept) {
    case "deadline":
      // 여덟째 턴의 손에서 조커를 아끼며 뒤 카드부터 버린다
      return [8, 9, 10].findLast((turn) => {
        const cards = followable(rules, turn, p.hand.slice(0, 11 - turn));
        return cards.includes("JK") && cards.length > 1;
      });
    case "order":
      return followable(rules, 9, p.hand);
    case "called": {
      if (jokerCallOf(rules, p.kiruda) !== p.cards[ME])
        throw new NotPlayed("조커콜 카드가 다르다");
      const winner = trickWinnerIndex(
        { rules, kiruda: p.kiruda, trickIndex: 4 },
        { cards: p.cards, jokerSuit: null, jokerCalled: true },
      );
      const ours = (seat: number) =>
        p.ruling.includes(seat) === p.ruling.includes(ME);
      const result: CallResult = ours(p.cards.indexOf("JK"))
        ? "own"
        : ours(winner)
          ? "both"
          : "killed";
      return result;
    }
    case "dropped": {
      // 물음이 말하는 방: 첫 턴에 조커를 낼 수 있고 힘은 없다
      const room = {
        ...rules,
        jokerInFirstTrick: true,
        jokerEffectInFirstTrick: false,
      };
      const winner = trickWinnerIndex(
        { rules: room, kiruda: "H", trickIndex: 0 },
        { cards: p.cards, jokerSuit: null, jokerCalled: false },
      );
      return p.cards[winner];
    }
  }
}

/* ---------- 판 기록 ---------- */

/** 물은 것을 「누구에게 무엇이」 하나씩으로 나눈다 */
export function claims(asked: VoidAsked, mighty: Card) {
  if (asked.kind === "seat")
    return (["S", "D", "H", "C"] as const).map((suit) => ({
      seat: asked.seat,
      suit,
      has: isSuit(suit),
    }));
  const has: Wanted =
    asked.kind === "suit"
      ? isSuit(asked.suit)
      : asked.kind === "joker"
        ? isTheJoker
        : (card) => card === mighty;
  return [1, 2, 3, 4].map((seat) => ({ seat, suit: null, has }));
}

/** 물은 것이 확실히 없는 자리나 무늬 */
function voidAnswer(game: RecordGame, asked: VoidAsked, rules: RuleSet) {
  const worlds = new Worlds(game, rules);
  return claims(asked, worlds.mighty)
    .filter(({ seat, has }) => worlds.either(seat, has).has === null)
    .map(({ seat, suit }) => suit ?? seat);
}

/**
 * 조커와 조커콜 카드의 자리. 내게 똑같이 보이는 판을 모두 따진다. `caller`는 조커콜 카드(물음이 말하는 표준 규칙의 카드)를 쥐고
 * 있을 수 있는 사람 모두, `side`는 조커가 있을 수 있는 편이 하나면 그 편, 둘이거나 묻혔을 수도 있으면 모른다
 */
export function jokerReadAnswer(
  { game, asked }: JokerReadProblem,
  rules: RuleSet = STANDARD,
): unknown[] {
  const worlds = new Worlds(game, rules);
  /** 그 카드가 그 자리에 있는 판 */
  const holding = (card: Card, seat: number) =>
    worlds.find((c, s) => c === card && s !== seat);
  if (asked === "caller") {
    const call = jokerCallOf(STANDARD, worlds.state.round.goal?.kiruda ?? "NT");
    return [1, 2, 3, 4].filter((seat) => holding(call, seat));
  }
  const sides = new Set<string>();
  for (const seat of [1, 2, 3, 4, BURIED]) {
    const world = holding("JK", seat);
    if (!world) continue;
    const { declarer, friend } = replayGame(world, rules).round;
    const ruling = (s: number) => s === declarer || s === friend;
    sides.add(
      seat === BURIED ? "buried" : ruling(seat) === ruling(ME) ? "ours" : "foe",
    );
  }
  const [only] = sides;
  return [sides.size === 1 && only !== "buried" ? only : "unknown"];
}

/** 그 자리가 프렌드 카드를 쥔 판의 비율. 될 수 있는 판을 엔진 규칙으로 모두 세어 구한다 */
export function friendShare(
  game: RecordGame,
  seat: number,
  rules: RuleSet = STANDARD,
): number {
  if (seat === ME) {
    const mine = replayGame(game, rules).round.hands[ME];
    return mine?.includes(game.friend as Card) ? 1 : 0;
  }
  const { hits, all } = countWorlds(
    game,
    (c) => c === game.friend,
    (f) => f[seat]?.length === 1,
    rules,
  );
  return Number(hits) / Number(all);
}

const moveKey = (m: Move) =>
  `${m.card}${m.jokerSuit ? `>${m.jokerSuit}` : ""}${m.jokerCall ? "!" : ""}`;

/**
 * 서로 최선으로 둘 때 내 편이 이기는 수. 공약까지 몇 장이 남았는지는 물음이 말하니 묻은 점수를 누가 갖는 방이든 그대로 둔다.
 * 런은 20장을 모두 가져와야 하니, 묻은 점수 카드를 야당이 갖는 방에서는 그만큼 모자란다
 */
function winningMoves({ game, run }: EndScene, rules: RuleSet) {
  const match = replayGame(game);
  const state: EndState = endStateOf(replayGame(game, rules));
  const need = run
    ? 20 - state.taken
    : (match.round.goal?.score as number) - endStateOf(match).taken;
  return new EndReader()
    .values(state)
    .filter((v) => v.value - state.taken >= need === state.ruling[ME])
    .map((v) => moveKey(v.move))
    .sort();
}

/* ---------- 모두 ---------- */

/** 점수 카드가 없는 패, 한 장뿐인 패마다 딜미스를 부를 수 있나. 부를 수 있는 패의 갈래가 같으면 몇 판에 한 번인지도 같다 */
const dealMissKinds = (rules: RuleSet) =>
  ["C4", "D10", "SA", "DJ", "CK"].map((card) =>
    isDealMiss(
      rules,
      `S2 S3 S4 H2 H3 D2 D3 C2 C3 ${card}`.split(" ") as Card[],
      "NT",
    ),
  );

/** 답을 규칙으로 구하지 않는 문제(물음에 든 글)와 그 까닭. 여기에도 없고 셈도 없는 문제가 생기면 standard-rule-lines.test.ts가 실패한다 */
export const NO_RULE_ANSWER = new Map<string, string>([
  ["정석대로라면 프렌드를", "흔히 고르는 요령이고, 낼 수 있는지는 묻지 않는다"],
  [COMBO_QUESTION, "카드 두 장을 고르는 가짓수다"],
  // 복기 단원(review-lessons.ts)
  ["해설에 「이 수(", "해설이 쓰는 말의 뜻이다"],
  ["평가는 무엇일까요?", "표에 적힌 두 평균의 차이로 정한다"],
  ["어디부터 다시 볼까요?", "표에 적힌 평균의 차이를 견준다"],
  ["어느 판부터 볼까요?", "표에 적힌 차이를 견준다"],
  ["어느 두 카드의 순서가", "표에 적힌 평균의 차이를 견준다"],
  [
    "주공의 돈이 평균 더 많았던 쪽",
    "표준 규칙으로 뒀다고 물음이 밝힌 판의 결과다(답은 no-trump-lessons.test.ts가 기록과 견준다)",
  ],
]);

/** 물음이 말한 값이 표준 규칙과 다른 방이면 NotPlayed */
const given =
  (said: (rules: RuleSet) => unknown, answer: (rules: RuleSet) => unknown) =>
  (rules: RuleSet) => {
    const [here, there] = [said(rules), said(STANDARD)].map((v) =>
      JSON.stringify(v),
    );
    if (here !== there) throw new NotPlayed(`물음의 값 ${there}, 방 ${here}`);
    return answer(rules);
  };

/** 이 문제의 답을 그 규칙으로 구하는 셈. 셈이 없으면 null */
export function answerUnder(
  quiz: Extract<TutorialStep, { kind: "quiz" }>,
): ((rules: RuleSet) => unknown) | null {
  const joker = JOKER_STEP_DATA.get(quiz);
  if (joker) return (rules) => jokerAnswer(joker, rules);
  // 물음이 방의 규칙을 보이니, 푸는 사람이 어느 방에 있든 답이 같다
  const room = ROOM_STEP_DATA.get(quiz);
  if (room) return () => roomAnswer(room, roomRules(room.room));
  // 물음이 인원을 말하고, 단원이 그 인원의 표준 규칙으로 한다고 밝힌다
  const seat = SEAT_STEP_DATA.get(quiz);
  if (seat) return () => seatAnswer(seat, seatRules(seat.players));
  const two = TWO_STEP_DATA.get(quiz);
  if (two) return () => twoAnswer(two, presetRules("standard2"));
  const bid = ELECTION_STEP_DATA.get(quiz);
  if (bid) return (rules) => electionAnswer(bid, rules);
  const score = SCORE_STEP_DATA.get(quiz);
  if (score) {
    const { scene, asked } = score;
    return given(
      (rules) => scoreGiven(scene, asked, rules),
      (rules) => scoreAnswer(scene, asked, rules),
    );
  }
  const first = FIRST_STEP_DATA.get(quiz);
  if (first) return (rules) => firstAnswer(first, rules);
  const count = BID_COUNT_DATA.get(quiz);
  if (count) return (rules) => bidCountAnswer(count.asked, rules);
  const value = BID_VALUE_DATA.get(quiz);
  if (value)
    return given(
      (rules) => bidValueGiven(value, rules),
      (rules) => bidValueAnswer(value, rules),
    );
  const power = POWER_RULE_DATA.get(quiz);
  if (power) return (rules) => powerRuleAnswer(power, rules);
  const money = NO_TRUMP_MONEY_DATA.get(quiz);
  if (money) return (rules) => moneyAnswer(money, rules);
  if (quiz.question === DEAL_MISS_QUESTION) return dealMissKinds;
  const record = recordAnswer(quiz);
  if (record) return record;
  return plainAnswer(quiz) && ((rules) => plainAnswer(quiz, rules));
}

/** 판 기록을 보이는 문제. 그 방에서 둘 수 없는 기록이면 NotPlayed */
function recordAnswer(quiz: TutorialStep) {
  const on =
    (game: RecordGame, answer: (rules: RuleSet) => unknown) =>
    (rules: RuleSet) => {
      try {
        replayGame(game, rules);
      } catch (error) {
        if (error instanceof RefusedAction) throw new NotPlayed(error.message);
        throw error;
      }
      return answer(rules);
    };
  /** 될 수 있는 판만 보는 셈. 마이티와, 못 본 카드마다 갈 수 있는 자리가 앞에서 본 방과 같으면 답도 같아 다시 세지 않는다 */
  const onWorlds = (game: RecordGame, answer: (rules: RuleSet) => unknown) => {
    const found = new Map<string, unknown>();
    return on(game, (rules) => {
      const { mighty, places } = new Worlds(game, rules);
      const key = JSON.stringify([mighty, [...places]]);
      if (!found.has(key)) found.set(key, answer(rules));
      return found.get(key);
    });
  };
  const read = VOID_STEP_DATA.get(quiz);
  if (read)
    return onWorlds(read.game, (r) => voidAnswer(read.game, read.asked, r));
  const friend = FRIEND_STEP_DATA.get(quiz);
  if (friend) return onWorlds(friend.game, (r) => friendAnswer(friend, r));
  const jokerRead = JOKER_READ_DATA.get(quiz);
  if (jokerRead)
    return onWorlds(jokerRead.game, (r) => jokerReadAnswer(jokerRead, r));
  const count = COUNT_STEP_DATA.get(quiz);
  if (count)
    return on(count.game, (r) => countAnswer(count.game, count.asked, r));
  const ruff = RUFF_STEP_DATA.get(quiz);
  if (ruff) return on(ruff.game, (r) => ruffAnswer(ruff.game, ruff.asked, r));
  const end =
    ENDGAME_STEP_DATA.get(quiz) ??
    LEAD_STEP_DATA.get(quiz) ??
    POWER_STEP_DATA.get(quiz)?.problem ??
    JOKER_PLAY_DATA.get(quiz)?.problem ??
    NO_TRUMP_DATA.get(quiz)?.problem ??
    FRIEND_PLAY_DATA.get(quiz)?.problem;
  if (end) return on(end.game, (r) => winningMoves(end, r));
  const odds = ODDS_STEP_DATA.get(quiz);
  if (!odds) return null;
  const { game, asked } = odds;
  // 나눠 받은 패만 보고 바닥 카드를 묻는 문제는 카드 수만으로 정해진다
  if (!game || asked.kind === "kitty") return () => null;
  return onWorlds(game, (rules) => {
    const shares = oddsCounted(game, asked, rules);
    return isCompare(asked)
      ? shares.map((v) => Math.sign(Number((v - (shares[0] ?? 0)).toFixed(9))))
      : shares.map((v) => v.toFixed(6));
  });
}

function friendAnswer(
  { game, asked }: NonNullable<ReturnType<typeof FRIEND_STEP_DATA.get>>,
  rules: RuleSet,
) {
  switch (asked.kind) {
    case "who":
    case "sure": {
      const worlds = new Worlds(game, rules);
      const isFriend: Wanted = (card) => card === game.friend;
      const verdict = (seat: number) => {
        if (seat === ME) return isMine(game, rules);
        const { has, none } = worlds.either(seat, isFriend);
        return has && none ? "unsure" : has !== null;
      };
      return asked.kind === "who"
        ? SEATS.map((_, seat) => verdict(seat) !== false)
        : verdict(asked.seat);
    }
    case "share":
      return friendShare(game, asked.seat, rules).toFixed(6);
    case "more": {
      const [a, b] = asked.seats.map((s) => friendShare(game, s, rules));
      return Math.sign(Number(((a as number) - (b as number)).toFixed(9)));
    }
  }
}

const isMine = (game: RecordGame, rules: RuleSet) =>
  friendShare(game, ME, rules) === 1;
