import {
  type Card,
  type Goal,
  isJoker,
  isValidBid,
  lowestGoal,
  maxGoal,
  type PlayerView,
  type RngState,
  type RuleSet,
  rankPower,
  shuffleInPlace,
} from "@game/mighty-engine";

import { bestKiruda, estimatePoints } from "./hand";
import { isTwoSeats, TWO_SEAT_OVERBID } from "./two-seats";

/*
 * 둘이 하는 판의 공약을 고수가 내다볼 때 쓰는 셈: 두 사람이 공약을 어떻게 이어 갈지와, 상대가 무엇을 쥐고 있을지.
 * 값을 정한 재기는 docs/10 11절.
 */

/** 두 장 가운데 앞면 카드를 갖는가. J 이상이나 조커면 갖고, 아니면 안 보이는 다음 카드를 갖는다 */
export const takesFaceUp = (card: Card): boolean =>
  isJoker(card) || rankPower(card) >= rankPower("SJ");

/**
 * 상대가 이미 포기했고 아직 공약이 없다. 여기서 나까지 포기하면 카드를 다시 나눈다. 최소 공약이 높은 방에서는 다시
 * 나누기만 되풀이돼 판이 나아가지 않으니, 컴퓨터는 이때 포기하지 않고 가장 낮은 공약을 부른다
 */
export const lastToBid = (view: PlayerView): boolean =>
  isTwoSeats(view.rules) &&
  view.election.goal === null &&
  view.players.some((s) => s !== view.seat && view.election.passed[s]);

/** 두 사람이 중수의 기준으로 공약을 이어 갈 때의 주공과 공약. 부를 수 있는 공약이 없으면 null */
export function twoSeatAuction(
  rules: RuleSet,
  hands: readonly (readonly Card[])[],
  start: {
    turn: number;
    goal: Goal | null;
    bidder: number | null;
    passed: readonly boolean[];
  },
): { seat: number; goal: Goal } | null {
  const best = hands.map((hand) => bestKiruda(rules, hand));
  const passed = [...start.passed];
  let { turn, goal, bidder } = start;
  // 부를 때마다 공약이 오르거나 한 사람이 포기하므로 끝난다
  for (;;) {
    const other = 1 - turn;
    const { kiruda, estimate } = best[turn] as (typeof best)[number];
    let score = lowestGoal(rules, kiruda);
    while (
      score <= maxGoal(rules) &&
      !isValidBid(rules, goal, { kiruda, score })
    )
      score++;
    const forced = goal === null && passed[other];
    const wants = score <= Math.floor(estimate + TWO_SEAT_OVERBID);
    if (score <= maxGoal(rules) && (wants || forced)) {
      goal = { kiruda, score };
      bidder = turn;
      if (rules.passAgain) passed.fill(false);
      if (score >= maxGoal(rules) || passed[other]) return { seat: turn, goal };
    } else {
      passed[turn] = true;
      if (goal !== null && bidder !== null) return { seat: bidder, goal };
      if (passed[other]) return null;
    }
    turn = other;
  }
}

/** 공약에 맞는 패를 찾아 다시 나눠 보는 횟수. 넘으면 나눠 본 패 가운데 공약에 가장 가까운 것을 쓴다 */
const BELIEVE_TRIES = 40;

/**
 * 상대의 손패와 남은 카드를 추측한다. 무작위로 나눈 패가 아니라, 두 장 가운데 하나씩 골라 모은 패이고 부른 공약을 부를
 * 만한 패다. 이것을 셈하지 않으면 상대를 실제보다 약하게 본다
 */
export function guessTwoSeatHand(
  rules: RuleSet,
  pool: readonly Card[],
  need: number,
  said: Goal | null,
  rng: RngState,
): { hand: Card[]; rest: Card[] } {
  const deal = () => {
    const deck = shuffleInPlace(rng, [...pool]);
    const hand: Card[] = [];
    const left: Card[] = [];
    while (hand.length < need) {
      const faceUp = deck.pop() as Card;
      // 남은 카드로 손패를 채울 수 있을 때만 버린다
      if (takesFaceUp(faceUp) || deck.length <= need - hand.length) {
        hand.push(faceUp);
      } else {
        left.push(faceUp);
        hand.push(deck.pop() as Card);
      }
    }
    return { hand, rest: shuffleInPlace(rng, [...deck, ...left]) };
  };
  let nearest = deal();
  if (!said) return nearest;
  let dealt = nearest;
  let least = Infinity;
  for (let i = 0; i < BELIEVE_TRIES; i++) {
    if (i > 0) dealt = deal();
    const { kiruda, estimate } = bestKiruda(rules, dealt.hand);
    const own = estimatePoints(rules, dealt.hand, said.kiruda);
    const short = Math.max(0, said.score - TWO_SEAT_OVERBID - own);
    if (kiruda === said.kiruda && short === 0) return dealt;
    // 공약에 모자란 턴 수와, 부른 기루다가 가장 나은 기루다에 못 미치는 턴 수를 더한다
    const gap = short + (estimate - own);
    if (gap < least) {
      least = gap;
      nearest = dealt;
    }
  }
  return nearest;
}
