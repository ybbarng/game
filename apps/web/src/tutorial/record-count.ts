/*
 * 판 기록에서 카드를 세는 단원(마이티·하트 「남은 카드 세기」)이 함께 쓰는 풀이 글과 보기 만들기.
 * 게임마다 다른 것(무엇을 세고 무엇을 빼는지, 틀린 셈)은 게임 쪽 셈 파일에 둔다.
 */
import type { Card, Suit } from "@game/mighty-engine";

import { cardLabel, SUIT_SYMBOL } from "@/game/terms";
import { josaOf, obj, ro, subj, topic } from "@/lib/josa";

import { mixedIn, type TrickRecord } from "./trick-record";

export const cardList = (cards: readonly Card[]) =>
  cards.map(cardLabel).join("·");

export const suitCards = (suit: Suit) => `${SUIT_SYMBOL[suit]} 카드`;

/** 무늬 그림 뒤 조사. 스페이드·다이아몬드·하트·클로버 모두 받침이 없어 하트로 고른다 */
export const suitSubj = (symbols: string) => symbols + josaOf("하트", subj);
export const suitObj = (symbols: string) => symbols + josaOf("하트", obj);
export const suitTopic = (symbols: string) => symbols + josaOf("하트", topic);
export const suitRo = (symbols: string) => symbols + josaOf("하트", ro);

export const notIn = (cards: readonly Card[], seen: ReadonlySet<Card>) =>
  cards.filter((c) => !seen.has(c));

/** 「모두 13장이에요. 나온 것 5장(…), 내 손 3장(…)을 빼면 13 − 5 − 3 = 5장이에요.」 */
export function subtractionText(
  what: string,
  total: number,
  places: readonly { name: string; cards: readonly Card[] }[],
): string {
  const parts = places.filter((p) => p.cards.length > 0);
  const left = parts.reduce((n, p) => n - p.cards.length, total);
  const named = parts.map(
    (p) => `${p.name} ${p.cards.length}장(${cardList(p.cards)})`,
  );
  return `${topic(what)} 모두 ${total}장이에요. ${obj(named.join(", "))} 빼면 ${[total, ...parts.map((p) => p.cards.length)].join(" − ")} = ${left}장이에요.`;
}

/** 다른 무늬로 시작한 턴에 섞여 나온 그 무늬 카드를 짚는 말(없으면 빈 글) */
export function mixedText(record: TrickRecord, suit: Suit): string {
  const mixed = mixedIn(record, suit);
  if (mixed.length === 0) return "";
  const plays = mixed.map(
    (m) => `${m.turn}턴의 ${cardLabel(m.card)}(${record.seats[m.seat]?.name})`,
  );
  return `${plays.join(", ")}처럼 다른 무늬로 시작한 턴에 나온 카드도 세요.`;
}

/** 보기: 정답과 틀린 셈이 낸 값. 같은 글은 합친다. 수는 작은 것부터(0보다 작은 수는 뺀다), 그 밖은 정답이 먼저 */
export function valueOptions<V>(
  right: V,
  wrong: readonly (V | null)[],
  toText: (value: V) => string,
): { options: string[]; answer: number; ordered: boolean } {
  const values = [right, ...wrong].filter(
    (v): v is V => v !== null && (typeof v !== "number" || v >= 0),
  );
  const ordered = typeof right === "number";
  if (ordered) values.sort((a, b) => Number(a) - Number(b));
  const options = [...new Set(values.map(toText))];
  return { options, answer: options.indexOf(toText(right)), ordered };
}
