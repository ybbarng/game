import {
  type Action,
  cardPoints,
  isPenaltyCard,
  type PlayerView,
  passTarget,
  QUEEN_OF_SPADES,
} from "@game/hearts-engine";
import {
  type Card,
  type RngState,
  rankPower,
  type Suit,
  suitOf,
} from "@game/mighty-engine";

/** 하트 컴퓨터. 자기 자리에서 보이는 정보만 받는다 */
export interface HeartsBot {
  readonly name: string;
  decide(view: PlayerView, rng: RngState): Action;
}

/** 지금까지 나온 카드(끝난 턴과 지금 턴) */
export function playedCards(view: PlayerView): Set<Card> {
  return new Set<Card>([
    ...view.tricks.flatMap((t) => t.plays.map((p) => p.card)),
    ...(view.trick?.plays.map((p) => p.card) ?? []),
  ]);
}

/** 선 무늬를 따라 내지 못해 그 무늬가 떨어진 것이 드러난 자리 */
export function knownVoids(view: PlayerView): Map<number, Set<Suit>> {
  const voids = new Map<number, Set<Suit>>();
  const tricks = [...view.tricks, ...(view.trick ? [view.trick] : [])];
  for (const trick of tricks) {
    const first = trick.plays[0];
    if (!first) continue;
    const lead = suitOf(first.card);
    for (const play of trick.plays.slice(1)) {
      if (lead !== null && suitOf(play.card) !== lead) {
        const set = voids.get(play.seat) ?? new Set<Suit>();
        set.add(lead);
        voids.set(play.seat, set);
      }
    }
  }
  return voids;
}

/** 내가 넘겨준 카드 중 아직 안 나온 것과 받은 사람 */
export function passedTo(
  view: PlayerView,
): { seat: number; cards: Card[] } | null {
  const mine = view.myPass;
  if (!mine || view.direction === "none" || view.phase === "passing")
    return null;
  const played = playedCards(view);
  return {
    seat: passTarget(view.seat, view.direction),
    cards: mine.filter((c) => !played.has(c)),
  };
}

export function queenOut(view: PlayerView): boolean {
  return playedCards(view).has(QUEEN_OF_SPADES);
}

export function bySuit(cards: readonly Card[], suit: Suit): Card[] {
  return cards.filter((c) => suitOf(c) === suit);
}

export function highest(cards: readonly Card[]): Card | undefined {
  return [...cards].sort((a, b) => rankPower(b) - rankPower(a))[0];
}

export function lowest(cards: readonly Card[]): Card | undefined {
  return [...cards].sort((a, b) => rankPower(a) - rankPower(b))[0];
}

/**
 * 자리마다 먹은 벌점 카드의 점수(하트 1점, ♠Q 13점). 문 슛은 이 카드를 모두 먹는 것이라
 * ◆J(−10점 옵션)를 뺀 값인 `takenPoints`로는 깨졌는지 알 수 없다(◆J와 하트 하나면 −9점).
 */
export function penaltyTaken(view: PlayerView): number[] {
  const taken = view.takenPoints.map(() => 0);
  for (const { winner, plays } of view.tricks)
    for (const { card } of plays)
      if (isPenaltyCard(card))
        taken[winner] = (taken[winner] ?? 0) + cardPoints(card, view.rules);
  return taken;
}

/**
 * 문 슛을 노리는 것 같은 자리: 벌점 카드를 한 사람만 먹었고 그게 8점 이상이다.
 * 그 사람이 벌점 카드를 다 가져가지 못하게 막아야 한다. 문 슛이 없는 규칙이면 막을 것이 없다.
 */
export function moonThreat(view: PlayerView): number | null {
  if (view.rules.moon === "off") return null;
  const scorers = penaltyTaken(view)
    .map((p, s) => ({ p, s }))
    .filter(({ p }) => p > 0);
  const only = scorers.length === 1 ? scorers[0] : undefined;
  if (!only || only.s === view.seat) return null;
  return only.p >= 8 ? only.s : null;
}
