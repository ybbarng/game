import type { RuleSet } from "@game/mighty-engine";

import type { BookRule } from "./heuristic-bot";

/**
 * 둘이 하는 판에서만 쓰는 값. 둘이 하면 공약과 득점이 점수 카드 장수가 아니라 이긴 턴 수(13턴 가운데)라, 세 명부터의
 * 어림과 요령이 맞지 않는다. 값을 정한 재기는 docs/10 11절.
 */
export const isTwoSeats = (rules: RuleSet): boolean => rules.playerCount === 2;

/**
 * 패의 세기(`handStrength`)로 어림한 주공의 이긴 턴 수. 실수 없는 중수끼리 서로 공약하고 바닥 카드를 바꾸며 둔 표준 2마
 * 5,000판에서 맞췄다(판마다 어림과 1.4턴쯤 다르다)
 */
export const twoSeatTurns = (strength: number): number => 3.4 + strength * 0.58;

/**
 * 어림한 턴 수보다 이만큼 위까지 부른다. 못 지키면 모자란 턴 수만큼만 잃어서, 상대에게 주공을 내주기보다 조금 높게 부르는
 * 쪽이 돈으로 낫다. 더하는 양이 −1부터 +3까지 다른 컴퓨터끼리 모두 붙여, 어느 상대에게도 밀리지 않은 값이다
 */
export const TWO_SEAT_OVERBID = 2;

/** 둘이 하면 손해라 쓰지 않는 요령. 하나씩 빼 봐도 두 묶음 모두 낫다 */
const TWO_SEAT_OFF: ReadonlySet<BookRule> = new Set([
  "voidSuit",
  "kirudaCut",
  "jokerCallOdds",
]);

export const twoSeatBook = (
  book: ReadonlySet<BookRule>,
): ReadonlySet<BookRule> =>
  new Set([...book].filter((rule) => !TWO_SEAT_OFF.has(rule)));
