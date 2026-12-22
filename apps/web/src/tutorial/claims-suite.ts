/*
 * 시험 도우미: 판 기록 단원의 풀이·설명 글이 「누구에게 어느 무늬가 있다·없다·알 수 없다」, 「그 카드는 누구 손에 있다」고 한 말을 글에서
 * 뽑는다. 글을 만든 셈을 믿지 않고, 손 장수까지 맞춰 될 수 있는 판을 모두 따진 결과와 견주려고 둔다.
 * 읽지 못한 말이 조용히 빠지지 않게, 뽑은 자리를 지운 뒤에도 그런 말투가 남은 문장을 `unread`로 돌려준다.
 */
import { type Card, SUITS, type Suit } from "@game/mighty-engine";

import { cardLabel, SUIT_SYMBOL } from "@/game/terms";

export type Says = "none" | "has" | "unsure";
export type Claim =
  /** `open`은 없는지 확실하지 않다는 말(꼭 있어도 맞다) */
  | { seat: number; suit: Suit; says: Says | "open" }
  /** 그 카드를 쥘 수 있는 자리. `several`은 누구인지 하나로 정해지지 않는다는 말 */
  | { card: Card; seats: readonly number[] | "several" };

const SYMBOLS = SUITS.map((s) => SUIT_SYMBOL[s]).join("");
const SUIT = `(?:[${SYMBOLS}]|하트)`;
const SUIT_LIST = `${SUIT}(?:·${SUIT})*`;
const CARD = `[${SYMBOLS}](?:10|[2-9JQKA])`;

const suitOfWord = (word: string): Suit =>
  word === "하트"
    ? "H"
    : (SUITS.find((s) => SUIT_SYMBOL[s] === word[0]) as Suit);
const suitsOf = (list: string) => list.split("·").map(suitOfWord);

/** `names`는 자리 차례 이름(0번이 나), `cards`는 판의 모든 카드 */
export function readClaims(
  text: string,
  names: readonly string[],
  cards: readonly Card[],
): { claims: Claim[]; unread: string[] } {
  const plain = text.replaceAll("**", "");
  const others = names.map((_, i) => i).slice(1);
  const NAME = `(?:${names.slice(1).join("|")})`;
  const PEOPLE = `${NAME}(?:(?:·|이나 |나 |과 |와 )${NAME})*`;
  const seatsOf = (list: string) =>
    [...list.matchAll(new RegExp(NAME, "g"))].map((m) => names.indexOf(m[0]));
  const cardOf = (label: string) =>
    cards.find((c) => cardLabel(c) === label) as Card;
  /** 그 자리 앞에서 마지막으로 나온 이름·무늬(카드의 무늬도)·카드 */
  const before = (at: number, pattern: string) =>
    [...plain.slice(0, at).matchAll(new RegExp(pattern, "g"))].at(-1)?.[0] ??
    "";
  const seatBefore = (at: number) => seatsOf(before(at, NAME));
  /** 글 전체의 첫 이름(풀이가 묻는 사람부터 말할 때) */
  const seatOfTopic = (at: number) => seatsOf(plain.slice(0, at)).slice(0, 1);
  const suitBefore = (at: number) => [suitOfWord(before(at, SUIT))];
  const say = (
    seats: number[],
    suits: readonly Suit[],
    says: Says | "open",
  ): Claim[] =>
    seats.flatMap((seat) => suits.map((suit) => ({ seat, suit, says })));

  const rules: [string, (m: RegExpMatchArray, at: number) => Claim[]][] = [
    [
      `(${PEOPLE})에게는? (${SUIT_LIST})가 (?:모두 )?없(?:어요|으니)`,
      (m) => say(seatsOf(m[1] ?? ""), suitsOf(m[2] ?? ""), "none"),
    ],
    [
      `(${NAME})에게 없는 것은 [^.]*선 무늬인 (${SUIT})예요`,
      (m) => say(seatsOf(m[1] ?? ""), suitsOf(m[2] ?? ""), "none"),
    ],
    [
      `(${NAME}) 손에는 하트만 있어요|(${NAME})(?:은|는) 하트만 남았으니`,
      (m) => say(seatsOf(m[1] ?? m[2] ?? ""), ["C", "D", "S"], "none"),
    ],
    [
      "없는 무늬를 알 수 없어요",
      (_m, at) => say(seatOfTopic(at), SUITS, "open"),
    ],
    [
      `다른 (?:세|네) 사람에게는 (${SUIT_LIST})가 없어요`,
      (m) => say(others, suitsOf(m[1] ?? ""), "none"),
    ],
    [
      `(${PEOPLE})에게도 없어요`,
      (m, at) => say(seatsOf(m[1] ?? ""), suitBefore(at), "none"),
    ],
    [
      `(${NAME})에게는? (${SUIT})가 (?:꼭 )?있어요`,
      (m) => say(seatsOf(m[1] ?? ""), suitsOf(m[2] ?? ""), "has"),
    ],
    [
      `(${SUIT})(?:가|는) 더 있는지는 (?:이 표로 )?알 수 없어요`,
      (m, at) => say(seatBefore(at), suitsOf(m[1] ?? ""), "unsure"),
    ],
    [
      `(${SUIT})가 있을 수 있으니, 더 있는지는 알 수 없어요`,
      (m, at) => say(seatBefore(at), suitsOf(m[1] ?? ""), "unsure"),
    ],
    [
      "마지막이었을 수도 있고 더 있을 수도 있어요|없다고 할 수 없어요|있는지는 알 수 없어요",
      (_m, at) => say(seatBefore(at), suitBefore(at), "unsure"),
    ],
    [
      "하트가 있는데 아껴 두었을 수도 있어요|하트가 없다는 뜻이 아니에요",
      (_m, at) => say(seatBefore(at), ["H"], "unsure"),
    ],
    [
      `(${CARD})(?:이|가) 없다는 뜻이 아니에요`,
      (m) => [{ card: cardOf(m[1] ?? ""), seats: "several" }],
    ],
    [
      `못 본 (${SUIT}) 카드 \\d+장은 모두 (${NAME}) 손에 있어요`,
      (m) =>
        say(
          others.filter((s) => s !== seatsOf(m[2] ?? "")[0]),
          suitsOf(m[1] ?? ""),
          "none",
        ).concat(say(seatsOf(m[2] ?? ""), suitsOf(m[1] ?? ""), "has")),
    ],
    [
      `(${SUIT})가 모두 (${NAME}) 손에 있으니`,
      (m) => say(seatsOf(m[2] ?? ""), suitsOf(m[1] ?? ""), "has"),
    ],
    [
      `(${CARD}(?:·${CARD})*)(?:은|는) (?:(?:내가 넘긴 카드이고 )?아직 나오지 않았으니 |내가 넘겨서 )?(${PEOPLE}) 손에 있어요`,
      (m) =>
        (m[1] ?? "").split("·").map((c) => ({
          card: cardOf(c),
          seats: seatsOf(m[2] ?? ""),
        })),
    ],
    [
      "세 사람 모두 쥐고 있을 수 있어요",
      (_m, at) => [{ card: cardOf(before(at, CARD)), seats: others }],
    ],
    [
      "누구 손에 있는지 알 수 없어요",
      (_m, at) => [
        {
          card: cardOf(plain.match(CARD)?.[0] ?? before(at, CARD)),
          seats: "several",
        },
      ],
    ],
  ];

  const claims: Claim[] = [];
  let left = plain;
  for (const [pattern, read] of rules)
    for (const m of left.matchAll(new RegExp(pattern, "g"))) {
      const found = read(m, m.index);
      if (found.length === 0) continue;
      claims.push(...found);
      // 자리를 지키며 지워 다른 규칙이 같은 말을 두 번 읽지 않게 한다
      left =
        left.slice(0, m.index) +
        "□".repeat(m[0].length) +
        left.slice(m.index + m[0].length);
    }
  const unread = left
    .split(/(?<=[.?!])\s+/)
    // 물음은 말이 아니고, 이름도 무늬 기호도 없는 문장은 표가 아니라 규칙을 말한다
    .filter(
      (s) => !s.endsWith("?") && new RegExp(`${NAME}|[${SYMBOLS}]`).test(s),
    )
    .filter(
      (s) =>
        /알 수 없|수도 있|없다고 할|뜻이 아니|꼭 있/.test(s) ||
        new RegExp(`${NAME} 손에|${NAME}에게(?:는|도)? [^.]*[없있]`).test(s),
    );
  return { claims, unread };
}

/** 될 수 있는 판을 모두 따진 결과 */
export interface ExactView {
  suit: (seat: number, suit: Suit) => Says;
  holders: (card: Card) => readonly number[];
}

/** 글이 한 말 가운데 따진 결과와 다른 것 */
export const falseClaims = (claims: readonly Claim[], exact: ExactView) =>
  claims.flatMap((c) => {
    if ("suit" in c) {
      const real = exact.suit(c.seat, c.suit);
      return real === c.says || (c.says === "open" && real !== "none")
        ? []
        : [`${c.seat}번 자리 ${c.suit}: 글은 ${c.says}, 실제는 ${real}`];
    }
    const real = exact.holders(c.card);
    const same =
      c.seats === "several"
        ? real.length > 1
        : [...c.seats].sort().join() === [...real].sort().join();
    return same ? [] : [`${c.card}: 글은 ${c.seats}, 실제는 ${real}`];
  });
