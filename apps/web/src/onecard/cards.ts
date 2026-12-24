import {
  BLACK_JOKER,
  COLOR_JOKER,
  type OnecardCard,
  rankOf,
  type Suit,
  suitOf,
} from "@game/onecard-engine";

export const SUIT_NAMES: Record<Suit, string> = {
  S: "스페이드",
  D: "다이아몬드",
  H: "하트",
  C: "클로버",
};

export const SUIT_SYMBOLS: Record<Suit, string> = {
  S: "♠",
  D: "◆",
  H: "♥",
  C: "♣",
};

/** 빨간 무늬(◆·♥) */
export const isRedSuit = (suit: Suit) => suit === "D" || suit === "H";

/** 상황판 카드 글자(무늬 기호 + 숫자, 조커는 이름) */
export function onecardChip(card: string): { label: string; red: boolean } {
  const c = card as OnecardCard;
  if (c === BLACK_JOKER) return { label: "흑백 조커", red: false };
  if (c === COLOR_JOKER) return { label: "컬러 조커", red: true };
  const suit = suitOf(c);
  return suit
    ? { label: `${SUIT_SYMBOLS[suit]}${rankOf(c)}`, red: isRedSuit(suit) }
    : { label: card, red: false };
}

/** 카드 이름(화면 읽기·복기) */
export function cardName(card: OnecardCard): string {
  if (card === BLACK_JOKER) return "흑백 조커";
  if (card === COLOR_JOKER) return "컬러 조커";
  const suit = suitOf(card) as Suit;
  return `${SUIT_NAMES[suit]} ${rankOf(card)}`;
}
