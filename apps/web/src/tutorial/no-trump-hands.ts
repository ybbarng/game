/**
 * 「노기루다·노프렌드·런」에서 무엇을 부를지 묻는 문제의 패. 처음 나눠 준 열 장이고, 섞은 덱에서 씨앗 차례로 뽑은 후보를 조금씩 둬 본
 * 뒤 골랐다. 답은 그 패를 쥐고 나머지를 다시 나눈 판을 고수 컴퓨터끼리 많이 두어 정한다(`no-trump-hands.strength.ts`, 고를 때와 다른 씨앗).
 */
import type { Card, Suit } from "@game/mighty-engine";

const hand = (kiruda: Suit, cards: string) => ({
  kiruda,
  cards: cards.split(" ") as Card[],
});

/** `kiruda`는 기루다로 삼을 무늬(가장 많은 무늬) */
export const BID_HANDS = {
  /** 네 장을 넘는 무늬가 없고 A·K·조커가 다섯 장 */
  flat: hand("C", "H9 JK D2 S4 CA CQ DA SJ CK DK"),
  /** 네 장을 넘는 무늬가 없고 A·K·조커가 네 장 */
  flatFour: hand("D", "H9 SA H2 DK S7 CA DA C2 D8 DQ"),
  /** 한 무늬가 여섯 장이고 A·K·조커가 `flatFour`처럼 네 장 */
  long: hand("D", "SA C9 DK D3 HA DA D10 D8 H7 D6"),
  /** 한 무늬가 여섯 장(A·K)이고, 선을 되찾아 올 카드는 다른 무늬의 A 한 장뿐 */
  longOne: hand("D", "D7 H3 S8 DA DK DQ DJ H7 CA D9"),
  /** 마이티·조커·기루다 A를 모두 쥐고 기루다가 여섯 장 */
  alone: hand("C", "CQ JK C8 C6 C3 SA S9 CA C10 H2"),
} as const satisfies Record<string, { kiruda: Suit; cards: Card[] }>;

export type BidHandId = keyof typeof BID_HANDS;
