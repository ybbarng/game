/*
 * 시험 도우미(시험에서만 불러 쓴다): 두 갈래 비교 기록에서 첫 턴의 손에 다른 무늬 A가 없는 패만 가른다. 재는 자리 `firstMightyLow`는
 * A가 있는지 보지 않고 골랐고, 그 조건을 바꾸면 소스 지문이 바뀌어 전부 다시 재야 하므로 읽는 쪽에서 가른다.
 */
import { estimatePoints } from "@game/mighty-ai";
import {
  type Card,
  createRng,
  fullDeck,
  mightyOf,
  presetRules,
  rankOf,
  SUITS,
  shuffleInPlace,
  suitOf,
} from "@game/mighty-engine";

const RULES = presetRules("standard5");

/** 그 씨앗으로 나눈 패에서 주공이 바닥까지 받은 13장에 있는, 마이티가 아닌 다른 무늬 A(나누기와 기루다는 `findSpot`과 같다) */
export function sideAcesDealt(seed: number): Card[] {
  const deck = fullDeck();
  shuffleInPlace(createRng(seed), deck);
  const hand = deck.slice(0, 10);
  const kiruda = SUITS.map((suit) => ({
    suit,
    points: estimatePoints(RULES, hand, suit),
  })).reduce((a, b) => (b.points > a.points ? b : a)).suit;
  return [...hand, ...deck.slice(50)].filter(
    (c) =>
      rankOf(c) === "A" &&
      suitOf(c) !== kiruda &&
      c !== mightyOf(RULES, kiruda),
  );
}
