import {
  type Action,
  type Card,
  canDeclareJokerCall,
  countPoints,
  type Decision,
  deckFor,
  type FriendDeclaration,
  type Goal,
  isJoker,
  jokerCallOf,
  type Kiruda,
  lastTrickIndex,
  maxGoal,
  mightyOf,
  nextFloat,
  nextInt,
  type PlayerView,
  playableCards,
  type RngState,
  type RuleSet,
  SUITS,
  type Suit,
  scoreRound,
  shuffleInPlace,
  suitOf,
  type Trick,
  type TrickContext,
  trickWinnerIndex,
} from "@game/mighty-engine";

import {
  type Bias,
  bidBias,
  friendCardExcluded,
  friendCardHolder,
  isMemorable,
} from "./belief";
import type { Bot } from "./bot";
import { bestKiruda, cardKeepValue, estimatePoints, KIRUDAS } from "./hand";
import { heuristicBot } from "./heuristic-bot";
import { chance, forgets, type Persona, personaForSeat } from "./persona";
import {
  guessTwoSeatHand,
  lastToBid,
  twoSeatAuction,
} from "./two-seat-auction";
import { isTwoSeats } from "./two-seats";

/*
 * 2단계 봇: 카드를 낼 때 앞을 내다본다. 공약·교환·프렌드도 같은 방법으로 판 끝까지 둬 보고 정한다(아래 "판 전체 계획").
 *
 * 1. 지금까지 본 것(낸 카드, 무늬를 못 따라 낸 사람, 조커콜에 조커를 안 낸 사람)과
 *    어긋나지 않게 남의 손패를 여러 번 추측한다(determinization).
 * 2. 추측한 판마다, 낼 수 있는 카드 하나하나에 대해 남은 판을 1단계 봇끼리 끝까지 둔다.
 * 3. 판이 끝났을 때 내 돈 변화의 평균이 가장 큰 카드를 낸다.
 *
 * 엔진의 `step`은 매번 상태 전체를 깊은 복사하므로, 여기서는 카드 내기만 하는
 * 가벼운 상태를 따로 두고 엔진의 규칙 함수(낼 수 있는 카드, 트릭 승자, 점수 계산)를 그대로 쓴다.
 */

type PlayDecision = Extract<Decision, { kind: "play" }>;
export type PlayAction = Extract<Action, { type: "play" }>;

interface Sim {
  rules: RuleSet;
  kiruda: Kiruda;
  goal: Goal;
  declarer: number;
  friendDeclaration: FriendDeclaration | null;
  friend: number | null;
  friendRevealed: boolean;
  players: readonly number[];
  hands: Card[][];
  trickIndex: number;
  trick: Trick;
  jokerUsed: boolean;
  scored: number[];
  discardedPoints: number;
  /** 끝난 턴에 나온 카드. 1단계 봇이 마이티·기루다를 셀 때 쓴다 */
  played: Card[];
  done: boolean;
}

function cloneSim(sim: Sim): Sim {
  return {
    ...sim,
    hands: sim.hands.map((h) => [...h]),
    trick: { ...sim.trick, plays: [...sim.trick.plays] },
    scored: [...sim.scored],
    played: [...sim.played],
  };
}

function contextOf(sim: Sim): TrickContext {
  return { rules: sim.rules, kiruda: sim.kiruda, trickIndex: sim.trickIndex };
}

function trickCardsOf(trick: Trick) {
  return {
    cards: trick.plays.map((p) => p.card),
    jokerSuit: trick.jokerSuit,
    jokerCalled: trick.jokerCalled,
  };
}

function turnOf(sim: Sim): number {
  const last = sim.trick.plays[sim.trick.plays.length - 1];
  if (!last) return sim.trick.leader;
  const i = sim.players.indexOf(last.seat);
  return sim.players[(i + 1) % sim.players.length] as number;
}

function decisionIn(sim: Sim, seat: number): PlayDecision {
  const ctx = contextOf(sim);
  const current = trickCardsOf(sim.trick);
  const cards = playableCards(ctx, sim.hands[seat] ?? [], current);
  const leading = current.cards.length === 0;
  const callCard = jokerCallOf(sim.rules, sim.kiruda);
  const jokerCallCard =
    leading &&
    cards.includes(callCard) &&
    canDeclareJokerCall(ctx, sim.jokerUsed)
      ? callCard
      : null;
  return { kind: "play", cards, leading, jokerCallCard };
}

/** 1단계 봇에게 넘길 화면. 1단계 봇이 읽는 칸만 채운다 */
function viewIn(sim: Sim, seat: number, decision: PlayDecision): PlayerView {
  const knowsFriend = sim.friendRevealed || sim.friend === seat;
  return {
    seat,
    rules: sim.rules,
    players: [...sim.players],
    goal: sim.goal,
    declarer: sim.declarer,
    friend: knowsFriend ? sim.friend : null,
    friendRevealed: sim.friendRevealed,
    hand: sim.hands[seat] ?? [],
    friendDeclaration: sim.friendDeclaration,
    tricks: [
      {
        leader: sim.declarer,
        winner: sim.declarer,
        jokerSuit: null,
        jokerCalled: false,
        plays: sim.played.map((card) => ({ seat: -1, card })),
      },
    ],
    trickIndex: sim.trickIndex,
    trick: sim.trick,
    jokerUsed: sim.jokerUsed,
    decision,
  } as unknown as PlayerView;
}

function apply(sim: Sim, seat: number, action: PlayAction): void {
  const { card } = action;
  const leading = sim.trick.plays.length === 0;
  sim.hands[seat] = (sim.hands[seat] ?? []).filter((c) => c !== card);
  sim.trick.plays.push({ seat, card });
  if (leading) {
    if (isJoker(card)) sim.trick.jokerSuit = action.jokerSuit ?? null;
    sim.trick.jokerCalled = action.jokerCall === true;
  }
  if (isJoker(card)) sim.jokerUsed = true;
  const declaration = sim.friendDeclaration;
  if (declaration?.kind === "card" && declaration.card === card)
    sim.friendRevealed = true;
  if (sim.trick.plays.length < sim.players.length) return;

  // 트릭 마무리
  const ctx = contextOf(sim);
  const winnerIndex = trickWinnerIndex(ctx, trickCardsOf(sim.trick));
  const winner = (sim.trick.plays[winnerIndex] as { seat: number }).seat;
  if (sim.trickIndex === 0 && declaration?.kind === "firstTrick") {
    sim.friend = winner === sim.declarer ? null : winner;
    sim.friendRevealed = true;
  }
  const points =
    sim.rules.playerCount === 2
      ? 1
      : countPoints(sim.trick.plays.map((p) => p.card));
  if (
    sim.rules.revealFriendOnScore &&
    sim.friend !== null &&
    winner === sim.friend &&
    points > 0
  )
    sim.friendRevealed = true;
  sim.scored[winner] = (sim.scored[winner] ?? 0) + points;
  sim.played.push(...sim.trick.plays.map((p) => p.card));
  if (sim.trickIndex >= lastTrickIndex(sim.rules)) {
    sim.done = true;
    return;
  }
  sim.trickIndex++;
  sim.trick = {
    leader: winner,
    plays: [],
    jokerSuit: null,
    jokerCalled: false,
  };
}

/**
 * 가상 판 속 상대(그리고 고수가 기대는 정석). 고수 한 수를 정하는 동안만 `SearchBotOptions.rollout`으로 바뀐다.
 * bench가 옛 중수와 새 중수를 가상 상대로 견줄 때 쓴다
 */
let rollout: Bot = heuristicBot;

/** 남은 판을 1단계 봇끼리 끝까지 둔다 */
function playOut(sim: Sim, rng: RngState): void {
  while (!sim.done) {
    const seat = turnOf(sim);
    const decision = decisionIn(sim, seat);
    const action = rollout.decide(viewIn(sim, seat, decision), rng);
    apply(sim, seat, action as PlayAction);
  }
}

/** 판이 끝난 뒤 내 돈 변화 */
function payoff(sim: Sim, seat: number, money: readonly number[]): number {
  const result = scoreRound({
    rules: sim.rules,
    goal: sim.goal,
    players: sim.players,
    declarer: sim.declarer,
    friend: sim.friend,
    noFriendDeclared: sim.friendDeclaration?.kind === "none",
    scoredBySeat: sim.scored,
    discardedPoints: sim.discardedPoints,
    money,
  });
  return (result.money[seat] ?? 0) - (money[seat] ?? 0);
}

/** 지금까지 낸 카드로 알 수 있는 것: 자리마다 쥐고 있을 수 없는 카드 */
export interface Inference {
  /** 이번 판의 마이티. `voids`는 마이티를 뺀 그 무늬 카드만 말한다 */
  mighty: Card;
  /** 무늬가 떨어진 사람 */
  voids: Map<number, Set<Suit>>;
  noJoker: Set<number>;
  noMighty: Set<number>;
  /** 마이티와 조커를 함께 쥐고 있을 수는 없는 사람. 하나만은 쥐었을 수도 있다 */
  notBoth: Set<number>;
}

function nothingInferred(mighty: Card): Inference {
  return {
    mighty,
    voids: new Map(),
    noJoker: new Set(),
    noMighty: new Set(),
    notBoth: new Set(),
  };
}

/**
 * 낸 카드마다 엔진에 거꾸로 묻는다: 다른 카드 X도 쥐었다면 그 카드를 낼 수 있었나. 낼 수 없었으면 X가 없던 것이다.
 * 무늬를 못 따라 낸 것, 조커콜에 다른 카드를 낸 것, 막 턴에 못 내는 조커를 그 앞 턴에 내지 않은 것이 모두 여기서 나온다.
 * 마이티나 조커를 함께 쥐면 낼 수 있던 경우도 물어본다. 첫 턴에 마이티를 못 내는 규칙에서 선 무늬가 마이티뿐이면 아무 카드나
 * 낼 수 있고, 조커를 쥔 채 조커콜을 당하면 그 규칙에서도 마이티를 낼 수 있다
 */
export function inferFromPlays(view: PlayerView): Inference {
  const kiruda = view.goal?.kiruda ?? "NT";
  const mighty = mightyOf(view.rules, kiruda);
  const result = nothingInferred(mighty);
  const { voids, noJoker, noMighty, notBoth } = result;
  const tricks: Trick[] = view.trick
    ? [...view.tricks, view.trick]
    : view.tricks;
  // 정해진 장면은 도중의 턴부터 시작하기도 해서, 맨 뒤가 몇째 턴인지로 센다
  const first = view.trickIndex + 1 - tricks.length;

  tricks.forEach((trick, nth) => {
    const ctx: TrickContext = {
      rules: view.rules,
      kiruda,
      trickIndex: first + nth,
    };
    const { cards, jokerSuit, jokerCalled } = trickCardsOf(trick);
    trick.plays.forEach(({ seat, card }, i) => {
      const before = { cards: cards.slice(0, i), jokerSuit, jokerCalled };
      const couldPlayWith = (...held: Card[]) =>
        playableCards(ctx, [card, ...held], before).includes(card);
      for (const suit of SUITS) {
        if (voids.get(seat)?.has(suit)) continue;
        // 마이티가 아닌 그 무늬 카드 한 장. 같은 무늬 안에서는 어느 카드든 답이 같다
        const other = SUIT_SAMPLES[suit].find((c) => c !== mighty) as Card;
        if (
          couldPlayWith(other) ||
          couldPlayWith(other, mighty) ||
          couldPlayWith(other, mighty, "JK")
        )
          continue;
        voids.set(seat, (voids.get(seat) ?? new Set()).add(suit));
      }
      if (couldPlayWith(mighty, "JK")) return;
      notBoth.add(seat);
      if (!couldPlayWith("JK")) noJoker.add(seat);
      if (!couldPlayWith(mighty)) noMighty.add(seat);
    });
  });
  return result;
}

const SUIT_SAMPLES: Record<Suit, readonly Card[]> = {
  S: ["S2", "S3"],
  D: ["D2", "D3"],
  H: ["H2", "H3"],
  C: ["C2", "C3"],
};

/** 낸 카드로 보아 그 자리가 이 카드를 쥐고 있을 수 있나 */
export function canHold(
  inference: Inference,
  seat: number,
  card: Card,
): boolean {
  if (isJoker(card)) return !inference.noJoker.has(seat);
  if (card === inference.mighty) return !inference.noMighty.has(seat);
  const suit = suitOf(card);
  return !(suit !== null && inference.voids.get(seat)?.has(suit));
}

/**
 * 남의 손패를 한 번 추측한다. `-1` 자리는 버린 카드처럼 아무도 갖지 않은 카드다.
 * 제약이 많은 카드부터, 남은 자리 수에 비례해 무작위로 나눈다.
 */
export function sampleHands(
  pool: readonly Card[],
  needs: ReadonlyMap<number, number>,
  inference: Inference,
  rng: RngState,
  /** 카드가 그 자리에 있을 법한 무게(공약 기록 등). 없으면 모두 같다 */
  bias?: Bias,
  /** 그 자리에 있을 수 없는 카드(주공이 부른 프렌드 카드 등) */
  excluded?: (seat: number, card: Card) => boolean,
): Map<number, Card[]> {
  const seats = [...needs.keys()];
  for (let attempt = 0; attempt < 40; attempt++) {
    const strict = attempt < 30;
    const cards = shuffleInPlace(rng, [...pool]);
    const left = new Map(needs);
    const eligible = (card: Card) =>
      seats.filter(
        (s) =>
          !strict ||
          ((s === -1 || canHold(inference, s, card)) && !excluded?.(s, card)),
      );
    const weight = (s: number, card: Card) =>
      (left.get(s) ?? 0) * (bias ? bias(s, card) : 1);
    cards.sort((a, b) => eligible(a).length - eligible(b).length);
    const hands = new Map<number, Card[]>(seats.map((s) => [s, []]));
    /** 마이티와 조커를 함께 쥘 수 없는 사람이 이미 다른 하나를 받았나 */
    const paired = (s: number, card: Card) =>
      strict &&
      inference.notBoth.has(s) &&
      ((isJoker(card) && hands.get(s)?.includes(inference.mighty)) ||
        (card === inference.mighty && hands.get(s)?.some(isJoker)));
    let ok = true;
    for (const card of cards) {
      const options = eligible(card).filter(
        (s) => (left.get(s) ?? 0) > 0 && !paired(s, card),
      );
      const total = options.reduce((sum, s) => sum + weight(s, card), 0);
      if (total === 0) {
        ok = false;
        break;
      }
      let r = nextFloat(rng) * total;
      let chosen = options[options.length - 1] as number;
      for (const s of options) {
        r -= weight(s, card);
        if (r < 0) {
          chosen = s;
          break;
        }
      }
      left.set(chosen, (left.get(chosen) ?? 0) - 1);
      (hands.get(chosen) as Card[]).push(card);
    }
    if (ok) return hands;
  }
  throw new Error("손패를 추측할 수 없다");
}

/** 보이는 정보로 가벼운 상태의 뼈대를 만든다. 남의 손패는 비워 둔다 */
function baseSim(view: PlayerView): Sim {
  const goal = view.goal as Goal;
  const scored = view.money.map(() => 0);
  for (const trick of view.tricks) {
    const points =
      view.rules.playerCount === 2
        ? 1
        : countPoints(trick.plays.map((p) => p.card));
    scored[trick.winner] = (scored[trick.winner] ?? 0) + points;
  }
  const hands: Card[][] = view.money.map(() => []);
  hands[view.seat] = [...view.hand];
  return {
    rules: view.rules,
    kiruda: goal.kiruda,
    goal,
    declarer: view.declarer as number,
    friendDeclaration: view.friendDeclaration,
    friend: view.friend,
    friendRevealed: view.friendRevealed,
    players: view.players,
    hands,
    trickIndex: view.trickIndex,
    trick: view.trick
      ? { ...view.trick, plays: [...view.trick.plays] }
      : { leader: view.seat, plays: [], jokerSuit: null, jokerCalled: false },
    jokerUsed: view.jokerUsed,
    scored,
    discardedPoints: view.discarded ? countPoints(view.discarded) : 0,
    played: view.tricks.flatMap((t) => t.plays.map((p) => p.card)),
    done: false,
  };
}

/**
 * 둘이 하는 판에서 주공이 버렸을 한 장. 남는 카드가 거의 다 아무도 고르지 않은 카드라, 그 가운데 하나를 고르게 뽑는다.
 * 맨 앞 장을 쓰면 안 된다: 갈 곳이 적은 카드부터 나눠 주어, 맨 앞은 늘 주공에게 없는 무늬다.
 * 버린 점수가 셈에 드는 규칙에서만 난수를 쓴다(다른 규칙의 수는 그대로다)
 */
export function buriedByTwo(
  rules: RuleSet,
  rest: readonly Card[],
  rng: RngState,
): Card[] {
  if (!rules.discardedPointsToOpposition || rest.length === 0) return [];
  return [rest[nextInt(rng, rest.length)] as Card];
}

/** 추측한 손패를 채워 넣는다. 아직 모르는 프렌드도 추측한 손패로 정한다 */
function fillWorld(
  base: Sim,
  view: PlayerView,
  hands: Map<number, Card[]>,
  rng: RngState,
): Sim {
  const sim = cloneSim(base);
  for (const [seat, cards] of hands) {
    if (seat >= 0) sim.hands[seat] = cards;
  }
  if (!view.discarded) {
    const rest = hands.get(-1) ?? [];
    sim.discardedPoints = countPoints(
      isTwoSeats(view.rules) ? buriedByTwo(view.rules, rest, rng) : rest,
    );
  }
  const declaration = view.friendDeclaration;
  if (
    !sim.friendRevealed &&
    view.friend === null &&
    declaration?.kind === "card"
  ) {
    sim.friend =
      sim.players.find((s) => sim.hands[s]?.includes(declaration.card)) ?? null;
  }
  return sim;
}

function candidates(decision: PlayDecision): PlayAction[] {
  return decision.cards.flatMap((card): PlayAction[] => {
    if (decision.leading && isJoker(card))
      return SUITS.map((jokerSuit) => ({ type: "play", card, jokerSuit }));
    if (card === decision.jokerCallCard)
      return [
        { type: "play", card },
        { type: "play", card, jokerCall: true },
      ];
    return [{ type: "play", card }];
  });
}

function sameAction(a: PlayAction, b: Action): boolean {
  return (
    b.type === "play" &&
    a.card === b.card &&
    (a.jokerSuit ?? null) === (b.jokerSuit ?? null) &&
    (a.jokerCall ?? false) === (b.jokerCall ?? false)
  );
}

/*
 * 판 전체 계획: 공약, 바닥 카드 교환, 프렌드 고르기.
 *
 * 남의 손패(공약 때는 바닥 카드까지)를 여러 번 추측하고, 고를 수 있는 것마다 판 처음부터
 * 끝까지 1단계 봇끼리 둬 본다. 같은 추측 판으로 모든 후보를 비교해 운의 차이를 줄인다.
 */

/** 판 처음(첫 트릭 전) 상태. 첫 트릭 선은 주공이다 */
function roundStart(
  rules: RuleSet,
  players: readonly number[],
  money: readonly number[],
  declarer: number,
  goal: Goal,
  friendDeclaration: FriendDeclaration,
  hands: Card[][],
  discarded: readonly Card[],
): Sim {
  let friend: number | null = null;
  if (friendDeclaration.kind === "card")
    friend =
      players.find(
        (s) => s !== declarer && hands[s]?.includes(friendDeclaration.card),
      ) ?? null;
  else if (friendDeclaration.kind === "player") friend = friendDeclaration.seat;
  return {
    rules,
    kiruda: goal.kiruda,
    goal,
    declarer,
    friendDeclaration,
    friend,
    friendRevealed: friendDeclaration.kind === "none",
    players,
    hands: hands.map((h) => [...h]),
    trickIndex: 0,
    trick: { leader: declarer, plays: [], jokerSuit: null, jokerCalled: false },
    jokerUsed: false,
    scored: money.map(() => 0),
    discardedPoints: countPoints(discarded),
    played: [],
    done: false,
  };
}

/** 주공이 버릴 카드: 남길 가치가 낮은 것부터 */
function discardFor(
  rules: RuleSet,
  hand: readonly Card[],
  kiruda: Kiruda,
  count: number,
): Card[] {
  const jokerCall = jokerCallOf(rules, kiruda);
  return [...hand]
    .sort(
      (a, b) =>
        cardKeepValue(rules, hand, kiruda, a, jokerCall) -
        cardKeepValue(rules, hand, kiruda, b, jokerCall),
    )
    .slice(0, count);
}

/** 1단계 봇과 같은 순서로 부를 만한 프렌드 후보 */
function friendCandidates(
  rules: RuleSet,
  kiruda: Kiruda,
  options: readonly FriendDeclaration[],
): FriendDeclaration[] {
  const cards = new Set(
    options.flatMap((o) => (o.kind === "card" ? [o.card] : [])),
  );
  const wanted: Card[] = [mightyOf(rules, kiruda), "JK"];
  if (kiruda !== "NT") wanted.push(`${kiruda}A`, `${kiruda}K`);
  for (const suit of SUITS) if (suit !== kiruda) wanted.push(`${suit}A`);
  if (kiruda !== "NT") wanted.push(`${kiruda}Q`);
  // 정석 순서대로 모두 후보로 둔다(맨 앞이 기준). 기쿠(기루다 Q)처럼 뒤쪽 카드도 상황에 따라 낫다.
  const result: FriendDeclaration[] = wanted
    .filter((c) => cards.has(c))
    .map((card) => ({ kind: "card", card }));
  for (const o of options)
    if (o.kind === "firstTrick" || o.kind === "none") result.push(o);
  return result;
}

/** 프렌드 선택지가 아직 없을 때(공약·교환 중) 쓸 1단계 봇식 프렌드 */
function likelyFriend(
  rules: RuleSet,
  kiruda: Kiruda,
  hand: readonly Card[],
): FriendDeclaration {
  if (!rules.friend) return { kind: "none" };
  const options: FriendDeclaration[] = deckFor(rules)
    .filter((c) => !hand.includes(c))
    .map((card) => ({ kind: "card", card }));
  return friendCandidates(rules, kiruda, options)[0] ?? { kind: "none" };
}

interface World {
  hands: Map<number, Card[]>;
}

/**
 * 남의 손패를 여러 번 추측한다. 이 규칙의 덱에서 내가 아는 카드를 뺀 나머지를 나눈다.
 * 남는 카드(바닥 카드 등)는 `-1` 자리에 둔다.
 */
function sampleWorlds(
  view: PlayerView,
  known: readonly Card[],
  count: number,
  rng: RngState,
): World[] {
  const pool = deckFor(view.rules).filter((c) => !known.includes(c));
  if (isTwoSeats(view.rules)) {
    const foe = 1 - view.seat;
    const said =
      view.election.log.findLast((l) => l.seat === foe && l.bid)?.bid ?? null;
    return Array.from({ length: count }, () => {
      const need = view.handCounts[foe] ?? 0;
      const guess = guessTwoSeatHand(view.rules, pool, need, said, rng);
      return {
        hands: new Map([
          [foe, guess.hand],
          [-1, guess.rest],
        ]),
      };
    });
  }
  const needs = new Map<number, number>();
  for (const s of view.players)
    if (s !== view.seat) needs.set(s, view.handCounts[s] ?? 0);
  const held = [...needs.values()].reduce((a, b) => a + b, 0);
  if (held > pool.length) throw new Error("손패 장수가 맞지 않는다");
  if (pool.length > held) needs.set(-1, pool.length - held);
  const inference = nothingInferred(
    mightyOf(view.rules, view.goal?.kiruda ?? "NT"),
  );
  return Array.from({ length: count }, () => ({
    // 공약 기록으로 누가 무슨 카드를 쥐었을지 기울여 추측한다.
    hands: sampleHands(pool, needs, inference, rng, bidBias(view)),
  }));
}

function handsOf(view: PlayerView, world: World, mine: readonly Card[]) {
  const hands: Card[][] = view.money.map(() => []);
  for (const [seat, cards] of world.hands) if (seat >= 0) hands[seat] = cards;
  hands[view.seat] = [...mine];
  return hands;
}

/**
 * 추측한 판의 바닥 카드. 둘이 하면 아무도 받지 않는 카드가 많아(표준 2마는 27장 가운데 바닥 카드가 1장) 받을 장수만
 * 앞에서 뗀다. 카드마다 자리를 무작위로 정했으니 어느 한 장이나 같다
 */
function kittyOf(view: PlayerView, world: World): readonly Card[] {
  const rest = world.hands.get(-1) ?? [];
  return isTwoSeats(view.rules) ? rest.slice(0, view.kittyCount) : rest;
}

/** `seat`이 이 공약으로 주공이 되어 1단계 봇처럼 바닥 카드를 바꾸고 프렌드를 부른 뒤 끝까지 뒀을 때 내 돈 변화 */
function declarerPayoff(
  view: PlayerView,
  world: World,
  { seat, goal }: { seat: number; goal: Goal },
  rng: RngState,
): number {
  const { rules } = view;
  const hands = handsOf(view, world, view.hand);
  const kitty = kittyOf(view, world);
  const full = [...(hands[seat] ?? []), ...kitty];
  const discard = discardFor(rules, full, goal.kiruda, kitty.length);
  const hand = full.filter((c) => !discard.includes(c));
  hands[seat] = hand;
  const sim = roundStart(
    rules,
    view.players,
    view.money,
    seat,
    goal,
    likelyFriend(rules, goal.kiruda, hand),
    hands,
    discard,
  );
  playOut(sim, rng);
  return payoff(sim, view.seat, view.money);
}

/** 이 계획으로 추측한 판마다 끝까지 둔 돈 변화 */
function payoffs(
  view: PlayerView,
  worlds: readonly World[],
  plan: {
    goal: Goal;
    friend: FriendDeclaration;
    hand: readonly Card[];
    discard: readonly Card[];
  },
  rng: RngState,
): number[] {
  return worlds.map((world) => {
    const sim = roundStart(
      view.rules,
      view.players,
      view.money,
      view.seat,
      plan.goal,
      plan.friend,
      handsOf(view, world, plan.hand),
      plan.discard,
    );
    playOut(sim, rng);
    return payoff(sim, view.seat, view.money);
  });
}

/**
 * 기준 후보(정석)와 짝지어 비교한 차이의 "확실히 나은 정도": 평균 차이에서 오차만큼 뺀 값.
 * 같은 추측 판끼리 빼므로 패 운은 지워지고, 남은 차이가 우연인지를 오차(표준 오차)로 가린다.
 * 어떤 후보든(초구·기아·기쿠 프렌드 등) 그 판에서 확실히 나으면 양수가 되고,
 * 적은 판에서 우연히 높게 나온 것은 오차에 묻혀 걸러진다.
 */
function sureGain(
  candidate: readonly number[],
  base: readonly number[],
  z: number,
): number {
  const n = candidate.length;
  if (n === 0) return 0;
  const diffs = candidate.map((v, i) => v - (base[i] ?? 0));
  const mean = diffs.reduce((a, b) => a + b, 0) / n;
  const variance =
    n > 1 ? diffs.reduce((a, d) => a + (d - mean) ** 2, 0) / (n - 1) : 0;
  return mean - z * Math.sqrt(variance / n);
}

/** 후보마다의 판별 결과 중, 기준(0번)보다 확실히 나은 것이 있으면 그중 가장 나은 것. 없으면 기준 */
/** 판 계획 비교의 조정값(실험용으로 바꿀 수 있다) */
export const SEARCH_TUNING = {
  /**
   * 판 계획 후보 비교에서 오차를 얼마나 깎는가. 0이면 평균이 큰 쪽.
   * 재 보니 깎을수록 약해져(예전 고수 상대 0: +0.21, 1: −0.07, 480판) 0으로 둔다.
   * 마이티는 공약·프렌드 한 번이 판을 크게 좌우해 조금이라도 나은 쪽을 고르는 편이 낫다
   */
  sureZ: 0,
  /** 공약(출마/포기) 비교에서 오차를 얼마나 깎는가. 위와 같은 까닭으로 0 */
  electZ: 0,
  /** 성향 이름별 출마 기준을 덮어쓴다 */
  bidMargins: null as Record<string, number> | null,
  /**
   * 패 어림값(`bestKiruda`)이 가장 낮은 공약보다 이만큼 넘게 모자라면 추측 판을 돌리지 않고 포기한다.
   * 추측 판이 24개라 표준 오차가 1.5~2점이어서, 잡음만으로 출마 쪽이 앞서 마이티·조커·기루다 A도 없는
   * 패로 ◆13에 나선 적이 있다(2026-10-25, 공격형 문턱 0.1)
   */
  hopelessGap: 2,
};

function pickSure(
  samples: readonly (readonly number[])[],
  z = SEARCH_TUNING.sureZ,
): number {
  const base = samples[0] ?? [];
  let best = 0;
  let bestGain = 0;
  samples.forEach((s, i) => {
    if (i === 0) return;
    const gain = sureGain(s, base, z);
    if (gain > bestGain) {
      bestGain = gain;
      best = i;
    }
  });
  return best;
}

function mean(values: readonly number[]): number {
  return values.length === 0
    ? 0
    : values.reduce((a, b) => a + b, 0) / values.length;
}

function planExchange(
  view: PlayerView,
  decision: Extract<Decision, { kind: "exchange" }>,
  worldCount: number,
  rng: RngState,
): Action | null {
  const { rules } = view;
  const worlds = sampleWorlds(view, view.hand, worldCount, rng);
  // 기루다 후보: 당선 공약과, 바꿀 수 있는 공약 중 패가 좋아 보이는 둘
  const lowest = (kiruda: Kiruda) =>
    decision.goals
      .filter((g) => g.kiruda === kiruda)
      .sort((a, b) => a.score - b.score)[0];
  const goals: Goal[] = [decision.electedGoal];
  const others = KIRUDAS.filter((k) => k !== decision.electedGoal.kiruda)
    .map((k) => ({
      goal: lowest(k),
      estimate: estimatePoints(rules, view.hand, k),
    }))
    .filter((o): o is { goal: Goal; estimate: number } => o.goal !== undefined)
    .sort((a, b) => b.estimate - b.goal.score - (a.estimate - a.goal.score))
    .slice(0, 2);
  goals.push(...others.map((o) => o.goal));

  // 첫 후보(당선 공약 그대로, 정석대로 버리기)를 기준으로, 확실히 나은 후보가 있을 때만 바꾼다.
  const plans: Action[] = [];
  const samples: number[][] = [];
  for (const goal of goals) {
    const base = discardFor(rules, view.hand, goal.kiruda, view.hand.length);
    const count = decision.discardCount;
    // 버릴 카드: 1단계 봇이 고른 것과, 그중 한 장을 다음 후보로 바꾼 것들
    const sets: Card[][] = [base.slice(0, count)];
    const spare = base[count];
    if (spare)
      for (let i = 0; i < count; i++) {
        const set = base.slice(0, count);
        set[i] = spare;
        sets.push(set);
      }
    for (const discard of sets) {
      const hand = view.hand.filter((c) => !discard.includes(c));
      plans.push({ type: "exchange", goal, discard });
      samples.push(
        payoffs(
          view,
          worlds,
          {
            goal,
            friend: likelyFriend(rules, goal.kiruda, hand),
            hand,
            discard,
          },
          rng,
        ),
      );
    }
  }
  return plans[pickSure(samples)] ?? null;
}

function planFriend(
  view: PlayerView,
  decision: Extract<Decision, { kind: "friend" }>,
  worldCount: number,
  rng: RngState,
): Action | null {
  const goal = view.goal;
  if (!goal) return null;
  const candidates = friendCandidates(
    view.rules,
    goal.kiruda,
    decision.options,
  );
  if (candidates.length <= 1) return null;
  const known = [...view.hand, ...(view.discarded ?? [])];
  const worlds = sampleWorlds(view, known, worldCount, rng);
  const discard = view.discarded ?? [];
  // 첫 후보(정석 순서의 첫 카드)를 기준으로, 이 판에서 확실히 나은 프렌드가 있으면 그것을 부른다.
  // 초구·노프렌드·기아·기쿠 무엇이든 상황에 따라 나을 수 있다. 정해 둔 순서나 감점은 없다.
  const samples = candidates.map((friend) =>
    payoffs(view, worlds, { goal, friend, hand: view.hand, discard }, rng),
  );
  const friend = candidates[pickSure(samples)];
  return friend ? { type: "friend", friend } : null;
}

/**
 * 내가 포기했을 때의 기대 이득. 추측한 판마다 다른 사람 중 패가 가장 좋은 사람이 주공이 된다고 보고
 * (이미 공약한 사람이 있으면 그 사람, 더 센 패가 있으면 그 사람이 올린다), 나는 프렌드나 야당으로
 * 끝까지 둬 본다. 추측한 판마다의 돈 변화를 돌려준다. 아무도 나설 패가 아니면 다시 섞으므로 0이다.
 */
function passPayoffs(
  view: PlayerView,
  floor: number,
  worlds: readonly World[],
  rng: RngState,
): number[] {
  const { rules } = view;
  const current = view.election.goal;
  const bidder = view.election.bidder;
  return worlds.map((world) => {
    let pick: { seat: number; goal: Goal } | null =
      current && bidder !== null && bidder !== view.seat
        ? { seat: bidder, goal: current }
        : null;
    let bestEstimate = pick ? pick.goal.score : floor - 0.5;
    for (const seat of view.players) {
      if (seat === view.seat || view.election.passed[seat]) continue;
      const hand = world.hands.get(seat) ?? [];
      for (const kiruda of KIRUDAS) {
        const estimate = estimatePoints(rules, hand, kiruda);
        if (estimate >= bestEstimate + (pick ? 1 : 0)) {
          bestEstimate = estimate;
          pick = {
            seat,
            goal: {
              kiruda,
              score: Math.min(20, Math.max(floor, Math.floor(estimate))),
            },
          };
        }
      }
    }
    return pick ? declarerPayoff(view, world, pick, rng) : 0;
  });
}

/** 둘이 하는 판에서 내가 포기했을 때의 기대 이득. 이미 공약한 상대가 주공이고, 아직이면 상대가 가장 낮은 공약을 부른다 */
function twoSeatPassPayoffs(
  view: PlayerView,
  worlds: readonly World[],
  rng: RngState,
): number[] {
  const foe = 1 - view.seat;
  const { goal, passed } = view.election;
  return worlds.map((world) => {
    // 상대도 이미 포기했으면 다시 나눈다
    if (passed[foe]) return 0;
    const end = goal
      ? { seat: foe, goal }
      : twoSeatAuction(view.rules, handsOf(view, world, view.hand), {
          turn: foe,
          goal: null,
          bidder: null,
          passed: passed.map((p, seat) => p || seat === view.seat),
        });
    return end ? declarerPayoff(view, world, end, rng) : 0;
  });
}

/** 내가 이 공약을 부른 뒤의 주공과 공약. 둘이 하는 판은 상대가 더 부를지까지 이어 본다 */
function afterBid(
  view: PlayerView,
  world: World,
  goal: Goal,
): { seat: number; goal: Goal } {
  const mine = { seat: view.seat, goal };
  const { rules, election } = view;
  const foe = 1 - view.seat;
  if (!isTwoSeats(rules) || goal.score >= maxGoal(rules)) return mine;
  if (election.passed[foe] && !rules.passAgain) return mine;
  const passed = election.passed.map((p) => p && !rules.passAgain);
  return (
    twoSeatAuction(rules, handsOf(view, world, view.hand), {
      turn: foe,
      goal,
      bidder: view.seat,
      passed,
    }) ?? mine
  );
}

/** 공약 판단의 근거(복기 해설에도 쓴다) */
export interface ElectionAnalysis {
  /** 패 어림값이 가장 좋은 기루다와 어림 장수 */
  estimate: { kiruda: Kiruda; estimate: number };
  /** 지금 부를 수 있는 가장 낮은 공약 숫자 */
  floor: number;
  /** 어림값이 너무 모자라 추측 판을 돌리지 않았다 */
  hopeless: boolean;
  /** 출마한다면 가장 나은 공약과 추측한 판에서의 돈(판마다) */
  bid: { goal: Goal; samples: number[] } | null;
  /** 포기했을 때 같은 추측 판에서의 돈 */
  stay: number[];
}

/** 출마했을 때와 포기했을 때를 같은 추측 판끼리 둬 보고 비교한다 */
export function analyzeElection(
  view: PlayerView,
  decision: Extract<Decision, { kind: "election" }>,
  worldCount: number,
  rng: RngState,
): ElectionAnalysis {
  const { rules } = view;
  const floor = Math.min(...decision.bids.map((g) => g.score));
  const estimate = bestKiruda(rules, view.hand);
  if (
    decision.canPass &&
    !lastToBid(view) &&
    estimate.estimate < floor - SEARCH_TUNING.hopelessGap
  )
    return { estimate, floor, hopeless: true, bid: null, stay: [] };
  const worlds = sampleWorlds(view, view.hand, worldCount, rng);

  let best: { goal: Goal; samples: number[] } | null = null;
  for (const kiruda of KIRUDAS) {
    const bids = decision.bids
      .filter((g) => g.kiruda === kiruda)
      .sort((a, b) => a.score - b.score);
    const lowest = bids[0];
    if (!lowest) continue;
    const samples = worlds.map((world) =>
      declarerPayoff(view, world, afterBid(view, world, lowest), rng),
    );
    if (!best || mean(samples) > mean(best.samples))
      best = { goal: lowest, samples };
  }
  const pass = () =>
    isTwoSeats(rules)
      ? twoSeatPassPayoffs(view, worlds, rng)
      : passPayoffs(view, floor, worlds, rng);
  const stay = decision.canPass ? pass() : worlds.map(() => 0);
  return { estimate, floor, hopeless: false, bid: best, stay };
}

function planElection(
  view: PlayerView,
  decision: Extract<Decision, { kind: "election" }>,
  worldCount: number,
  rng: RngState,
  persona: Persona,
): Action | null {
  if (decision.canDealMiss || decision.bids.length === 0) return null;
  // 6·7마는 당선 뒤 한 사람을 죽이고 다시 나눠 손패가 달라지므로 어림으로 둔다.
  if (view.rules.playerCount > 5) return null;
  const { hopeless, bid, stay } = analyzeElection(
    view,
    decision,
    worldCount,
    rng,
  );
  if (hopeless) return { type: "pass" };
  if (bid && lastToBid(view)) return { type: "bid", goal: bid.goal };
  // 포기했을 때(프렌드·야당)와 같은 추측 판끼리 비교해, 출마가 확실히 나은 정도가 성향의 기준을 넘어야
  // 나선다. 마이티를 들었어도 주공으로 이기는 판이 많으면 출마하고, 애매하면 포기한다.
  const margin = SEARCH_TUNING.bidMargins?.[persona.name] ?? persona.bidMargin;
  if (bid && sureGain(bid.samples, stay, SEARCH_TUNING.electZ) > margin)
    return { type: "bid", goal: bid.goal };
  return decision.canPass ? { type: "pass" } : null;
}

/**
 * 카드를 낼 때 남의 손패를 추측하는 함수를 만든다. 부를 때마다 한 번 추측해 자리마다의 손을 돌려준다(`-1`은 버린 카드).
 * 드러난 프렌드가 아직 내지 않은 프렌드 카드는 나누지 않고 그 프렌드의 손에 둔다.
 */
export function handGuesser(
  view: PlayerView,
  persona: Persona,
): (rng: RngState) => Map<number, Card[]> {
  // 끝난 턴의 낮은 잡카드는 성향에 따라 잊는다(사람은 기루다와 큰 카드 위주로 센다).
  const remembered = view.tricks
    .flatMap((t) => t.plays.map((p) => p.card))
    .filter(
      (c) =>
        isMemorable(view, c) ||
        !forgets(persona, view.seat, view.roundNumber, c),
    );
  const seen = new Set<Card>([
    ...view.hand,
    ...remembered,
    ...(view.trick?.plays.map((p) => p.card) ?? []),
    ...(view.discarded ?? []),
  ]);
  const known = friendCardHolder(view);
  if (known) seen.add(known.card);
  const pool = deckFor(view.rules).filter((c) => !seen.has(c));
  const needs = new Map<number, number>();
  for (const s of view.players) {
    if (s !== view.seat)
      needs.set(s, (view.handCounts[s] ?? 0) - (s === known?.seat ? 1 : 0));
  }
  const held = [...needs.values()].reduce((a, b) => a + b, 0);
  needs.set(-1, pool.length - held);
  const inference = inferFromPlays(view);
  const bias = bidBias(view);
  return (rng) => {
    const hands = sampleHands(pool, needs, inference, rng, bias, (s, c) =>
      friendCardExcluded(view, s, c),
    );
    if (known) hands.get(known.seat)?.push(known.card);
    return hands;
  };
}

/**
 * 낼 수 있는 수마다 남의 손패를 추측해 끝까지 둬 본 평균 돈(복기 해설에도 쓴다).
 * 카드 내기 차례가 아니면 null
 */
export function evaluatePlays(
  view: PlayerView,
  rng: RngState,
  worlds = 64,
  persona: Persona = personaForSeat(view.seat),
): { action: PlayAction; mean: number }[] | null {
  const decision = view.decision;
  if (decision?.kind !== "play" || view.goal === null) return null;
  const actions = candidates(decision);
  const guess = handGuesser(view, persona);
  const base = baseSim(view);

  const totals = actions.map(() => 0);
  for (let w = 0; w < worlds; w++) {
    const world = fillWorld(base, view, guess(rng), rng);
    actions.forEach((action, i) => {
      const sim = cloneSim(world);
      apply(sim, view.seat, action);
      playOut(sim, rng);
      totals[i] = (totals[i] ?? 0) + payoff(sim, view.seat, view.money);
    });
  }
  return actions.map((action, i) => ({
    action,
    mean: (totals[i] ?? 0) / worlds,
  }));
}

export interface SearchBotOptions {
  /** 카드 하나를 고를 때 추측해 보는 판 수. 많을수록 강하고 느리다 */
  worlds?: number;
  /** 공약·교환·프렌드를 정할 때 추측해 보는 판 수. 0이면 1단계 봇처럼 어림한다 */
  planWorlds?: number;
  /** 성향. 없으면 자리마다 정해진 성향(`personaForSeat`)을 쓴다 */
  persona?: Persona;
  /** 가상 판 속 상대이자 기대는 정석. 없으면 중수(`heuristicBot`). bench에서 옛 중수와 견줄 때 쓴다 */
  rollout?: Bot;
}

/**
 * 고수: 남의 손패를 추측해 끝까지 둬 보고 고르는 봇. 많이 해 본 사람처럼
 * 공약 기록으로 패를 짐작하고, 큰 카드와 기루다는 세지만 작은 카드는 가끔 잊고,
 * 비슷한 수면 정석을 따르되 가끔 다른 수도 둔다. 버릇은 성향(`Persona`)마다 다르다.
 */
export function createSearchBot(options: SearchBotOptions = {}): Bot {
  const worlds = options.worlds ?? 64;
  const planWorlds = options.planWorlds ?? 24;
  const book = options.rollout ?? heuristicBot;
  return {
    name: "search",
    decide(view, rng) {
      const before = rollout;
      rollout = book;
      try {
        return decideWith(view, rng);
      } finally {
        rollout = before;
      }
    },
  };

  function decideWith(view: PlayerView, rng: RngState): Action {
    const decision = view.decision;
    const persona = options.persona ?? personaForSeat(view.seat);
    const fallback = book.decide(view, rng);
    if (planWorlds > 0) {
      const planned =
        decision?.kind === "election"
          ? planElection(view, decision, planWorlds, rng, persona)
          : decision?.kind === "exchange"
            ? planExchange(view, decision, planWorlds, rng)
            : decision?.kind === "friend"
              ? planFriend(view, decision, planWorlds * 2, rng)
              : null;
      if (planned) return planned;
    }
    if (decision?.kind !== "play" || view.goal === null) return fallback;
    if (candidates(decision).length <= 1) return fallback;

    const values = evaluatePlays(view, rng, worlds, persona);
    if (!values) return fallback;
    return chooseAction(
      values.map((v) => v.action),
      values.map((v) => v.mean),
      fallback,
      persona,
      rng,
    );
  }
}

/**
 * 평균 돈이 가장 큰 수를 고르되, 그와 비슷한 수(성향의 `closeMargin` 안)에 정석(중수의 수)이 있으면
 * 정석을 따른다. 추측한 판 수가 적어 생기는 오차로 어색한 수를 두지 않게 하고, 사람처럼 정석에 기댄다.
 * 가끔(`whim`)은 비슷한 수 가운데 아무거나 골라 매번 똑같이 두지 않는다.
 */
function chooseAction(
  actions: readonly PlayAction[],
  values: readonly number[],
  fallback: Action,
  persona: Persona,
  rng: RngState,
): Action {
  const best = Math.max(...values);
  const close = actions.filter(
    (_, i) => (values[i] ?? -Infinity) >= best - persona.closeMargin,
  );
  if (close.length > 1 && chance(rng, persona.whim))
    return close[Math.floor(nextFloat(rng) * close.length)] as Action;
  const book = close.find((a) => sameAction(a, fallback));
  if (book) return book;
  return actions[values.indexOf(best)] as Action;
}

export const searchBot: Bot = createSearchBot();
