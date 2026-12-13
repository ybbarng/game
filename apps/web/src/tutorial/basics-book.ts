/*
 * 마이티 초급 2 「바닥 카드 묻기」·초급 3 「프렌드 고르기」의 정석 술어. 정석으로 채점하는 기준(정석이 답을 하나로 정하는
 * 칸만, 고수 컴퓨터와 갈리는 칸은 빼기)은 docs/60-curriculum-mighty.md 초급 2·3에 있다.
 *
 * 정석 출처는 docs/09-ai-strategy.md 1절 표다. 이 파일은 그 표의 줄만 술어로 옮긴다.
 * - 바닥 카드 줄: 숫자만 보고 버리지 않는다. 한 무늬를 비우거나 A·아주 낮은 카드 한 장만 남겨 간을 칠 수 있게.
 *   「아주 낮은 카드」는 표가 어디까지인지 정하지 않아, 기루다 밖 카드가 모두 점수 카드(10·J·Q·K·A)인 패만 고른다
 *   (`buryClosed`). 그러면 남길 수 있는 한 장은 A이거나 점수 카드라 「아주 낮은 카드」에 기대지 않고 갈린다.
 *   마이티·조커·기루다를 묻지 않는 것은 규칙 배우기 `declarer` 단원이 이미 가르치고 채점하는 것이라 함께 본다.
 * - 프렌드 줄: 마이티 없으면 마이티, 있으면 조커, 둘 다 있으면 기루다 A. 마이티와 조커콜 카드가 함께 있으면 조커콜 무늬 A
 *   프렌드(2구에 조커콜)라는 다른 줄이 있어 정석이 하나로 닫히지 않으니 그 패는 고르지 않는다(`friendCell`).
 *
 * 틀린 풀이(이름 붙은 틀린 생각)도 같은 모양(장면 → 묻을 카드·부를 카드)으로 두고, 판정은 정석 술어 하나로 한다.
 */
import {
  type Card,
  isJoker,
  JOKER,
  jokerCallOf,
  mightyOf,
  type RuleSet,
  rankOf,
  rankPower,
  SUITS,
  type Suit,
  suitOf,
} from "@game/mighty-engine";

/* ───────────────────────── 바닥 카드 묻기 ───────────────────────── */

/** 바닥 카드를 받은 주공의 13장과 기루다 */
export interface BuryScene {
  kiruda: Suit;
  hand: Card[];
}

/**
 * 정석이 남기라는 카드: 마이티·조커·기루다와 기루다 밖 A. 바닥 카드 줄은 A를 「한 장만 남겨 간을 칠」 카드로 들고, 비울
 * 무늬도 A가 없는 무늬로 가르친다. A를 묻어 무늬를 비우는 것은 정석이 아니다
 */
export function mustKeep(rules: RuleSet, kiruda: Suit, card: Card): boolean {
  return (
    card === mightyOf(rules, kiruda) ||
    isJoker(card) ||
    suitOf(card) === kiruda ||
    rankOf(card) === "A"
  );
}

const suitCards = (hand: readonly Card[], suit: Suit) =>
  hand.filter((c) => !isJoker(c) && suitOf(c) === suit);

const otherSuits = (kiruda: Suit) => SUITS.filter((s) => s !== kiruda);

/** 간 칠 자리: 기루다 밖 무늬 가운데 비었거나 A 한 장만 남은 무늬 */
export function cutSpots(kiruda: Suit, hand: readonly Card[]): Suit[] {
  return otherSuits(kiruda).filter((s) => {
    const [first, ...rest] = suitCards(hand, s);
    return first === undefined || (rest.length === 0 && rankOf(first) === "A");
  });
}

/**
 * 정석으로 닫히는 패인가: 기루다 밖 세 무늬가 모두 2장 이상(처음부터 빈 무늬나 한 장 무늬가 없다)이고 모두 점수 카드다.
 * 그러면 묻은 뒤 남는 한 장 무늬는 A(간 칠 자리)이거나 점수 카드(간 칠 자리가 아님) 둘 가운데 하나다
 */
export function buryClosed(scene: BuryScene): boolean {
  if (scene.hand.length !== 13) return false;
  return otherSuits(scene.kiruda).every((s) => {
    const cards = suitCards(scene.hand, s);
    return cards.length >= 2 && cards.every((c) => rankPower(c) >= 8);
  });
}

/**
 * 정석 술어: 마이티·조커·기루다를 남기고, 묻은 뒤 새 간 칠 자리(빈 무늬나 A 한 장 무늬)가 생긴다.
 * 묻을 카드는 손에 있는 서로 다른 3장이어야 한다
 */
export function isBookBury(
  rules: RuleSet,
  scene: BuryScene,
  discard: readonly Card[],
): boolean {
  if (discard.length !== 3 || new Set(discard).size !== 3) return false;
  if (!discard.every((c) => scene.hand.includes(c))) return false;
  if (discard.some((c) => mustKeep(rules, scene.kiruda, c))) return false;
  const before = cutSpots(scene.kiruda, scene.hand);
  const after = cutSpots(
    scene.kiruda,
    scene.hand.filter((c) => !discard.includes(c)),
  );
  return after.some((s) => !before.includes(s));
}

/** 카드 차례: 숫자가 낮은 것부터, 같으면 무늬 차례(♠◆♥♣) */
const byNumber = (a: Card, b: Card) =>
  rankPower(a) - rankPower(b) ||
  SUITS.indexOf(suitOf(a) as Suit) - SUITS.indexOf(suitOf(b) as Suit);

/** 묻기 풀이: 장면 → 묻을 3장 */
export type BurySolver = (rules: RuleSet, scene: BuryScene) => Card[];

/**
 * 이름 붙은 틀린 생각 셋(docs/09 1절 바닥 카드 줄을 모르는 풀이).
 * - 숫자만 보기: 마이티·조커만 지키고 숫자가 낮은 3장(docs/09 2절이 적은 초보 실수 「바닥 카드를 숫자 순으로 버림」)
 * - 기루다 밖에서 숫자만 보기: 마이티·조커·기루다·A는 남기지만 무늬 비우기를 모르고 나머지에서 숫자가 낮은 3장
 * - A도 묻어 비우기: 비우기만 알고 A를 남기는 것은 몰라, A가 든 짧은 무늬(3장 이하, 마이티 없음)를 통째로 묻는다.
 *   그런 무늬가 없으면 기루다 밖에서 숫자가 낮은 카드로 채운다
 */
export const BURY_WRONG: Readonly<Record<string, BurySolver>> = {
  "A도 묻어 비우기": (rules, scene) => {
    const mighty = mightyOf(rules, scene.kiruda);
    const free = (c: Card) =>
      c !== mighty && !isJoker(c) && suitOf(c) !== scene.kiruda;
    const target = otherSuits(scene.kiruda)
      .map((s) => suitCards(scene.hand, s))
      .filter(
        (cs) =>
          cs.length > 0 &&
          cs.length <= 3 &&
          cs.some((c) => rankOf(c) === "A") &&
          cs.every(free),
      )
      .sort((a, b) => a.length - b.length)[0];
    const rest = scene.hand
      .filter((c) => free(c) && !target?.includes(c))
      .sort(byNumber);
    return [...(target ?? []), ...rest].slice(0, 3);
  },
  "숫자만 보기": (rules, scene) =>
    scene.hand
      .filter((c) => c !== mightyOf(rules, scene.kiruda) && !isJoker(c))
      .sort(byNumber)
      .slice(0, 3),
  "기루다 밖에서 숫자만 보기": (rules, scene) =>
    scene.hand
      .filter((c) => !mustKeep(rules, scene.kiruda, c))
      .sort(byNumber)
      .slice(0, 3),
};

/** 비울 수 있는 무늬: 기루다 밖, 3장 이하, A·마이티 없음 */
export function voidableSuits(rules: RuleSet, scene: BuryScene): Suit[] {
  return otherSuits(scene.kiruda).filter((s) => {
    const cards = suitCards(scene.hand, s);
    return (
      cards.length > 0 &&
      cards.length <= 3 &&
      !cards.some(
        (c) => rankOf(c) === "A" || c === mightyOf(rules, scene.kiruda),
      )
    );
  });
}

/** 비울 수 있는 무늬 수로 나눈 칸(설명의 경우 나눔과 같다) */
export type BuryCell = "none" | "one" | "two";

export function buryCell(rules: RuleSet, scene: BuryScene): BuryCell {
  const n = voidableSuits(rules, scene).length;
  return n === 0 ? "none" : n === 1 ? "one" : "two";
}

/* ───────────────────────── 프렌드 고르기 ───────────────────────── */

/** 프렌드를 부를 때 주공의 10장, 묻은 3장, 기루다 */
export interface FriendScene {
  kiruda: Suit;
  hand: Card[];
  discarded: Card[];
}

/**
 * 정석이 닫는 칸(docs/60-curriculum-mighty.md 초급 3의 ①·②·③)
 * - mightyFirst: 마이티가 없다(조커도 없다) → 마이티
 * - jokerSecond: 마이티가 있고 조커가 없다(기루다 A도 없다) → 조커
 * - aceThird: 마이티·조커가 있고 기루다 A가 없다 → 기루다 A
 * ②·③은 조커콜 카드가 없는 패만 둔다. 조커가 있는 ①과 기루다 A가 있는 ②는 정석이 같은 답을 내지만, 아래 틀린 생각이
 * 정답과 같은 답을 내 그 개념을 가르지 못해 고르지 않는다.
 * ②는 고수 컴퓨터가 대개 정석과 다른 카드를 불러 문제로 내지 않는다. 장면 고르기가 고수의 답 분포를 세려고 칸만 나눈다
 */
export type FriendCell = "mightyFirst" | "jokerSecond" | "aceThird";

export const kirudaAce = (kiruda: Suit): Card => `${kiruda}A`;

export function friendCell(
  rules: RuleSet,
  scene: FriendScene,
): FriendCell | null {
  const mighty = mightyOf(rules, scene.kiruda);
  const ace = kirudaAce(scene.kiruda);
  const jokerCall = jokerCallOf(rules, scene.kiruda);
  const strong: Card[] = [mighty, JOKER, ace];
  if (strong.some((c) => scene.discarded.includes(c))) return null;
  const has = (c: Card) => scene.hand.includes(c);
  if (!has(mighty) && !has(JOKER)) return "mightyFirst";
  if (has(jokerCall)) return null;
  if (has(mighty) && !has(JOKER) && !has(ace) && otherAce(rules, scene))
    return "jokerSecond";
  if (has(mighty) && has(JOKER) && !has(ace) && otherAce(rules, scene))
    return "aceThird";
  return null;
}

/**
 * 내 손에 있는 센 카드: 마이티 → 조커 → 기루다 A → 기루다가 아닌 A(무늬 차례 ♠◆♥♣) 차례로 내 손에 있는 첫 장.
 * 이름 붙은 틀린 생각 「내 손을 안 본다」(센 카드를 고르면서 그 카드가 내 손에 있는지 보지 않는다)가 부르는 카드다
 */
export function heldStrong(rules: RuleSet, scene: FriendScene): Card | null {
  const order: Card[] = [
    mightyOf(rules, scene.kiruda),
    JOKER,
    kirudaAce(scene.kiruda),
    ...otherSuits(scene.kiruda).map((s) => `${s}A` as Card),
  ];
  return order.find((c) => scene.hand.includes(c)) ?? null;
}

/** 기루다가 아닌 무늬의 A 가운데 부를 수 있는 첫 장(마이티는 뺀다) */
export function otherAce(rules: RuleSet, scene: FriendScene): Card | null {
  const mighty = mightyOf(rules, scene.kiruda);
  return (
    otherSuits(scene.kiruda)
      .map((s) => `${s}A` as Card)
      .find(
        (c) =>
          c !== mighty &&
          !scene.hand.includes(c) &&
          !scene.discarded.includes(c),
      ) ?? null
  );
}

/** 노프렌드(프렌드 없이 혼자 하기) */
export const NO_FRIEND = "none";

/** 프렌드 답: 부를 카드, 또는 노프렌드 */
export type FriendAnswer = Card | typeof NO_FRIEND;

/**
 * 차례로 보고 내 손·묻은 카드에 없는 첫 카드를 부른다. 노프렌드는 언제든 고를 수 있다(정석과 틀린 생각이 함께 쓰는 셈)
 */
function firstCallable(
  scene: FriendScene,
  order: readonly (FriendAnswer | null)[],
): FriendAnswer | null {
  return (
    order.find(
      (c): c is FriendAnswer =>
        c === NO_FRIEND ||
        (c !== null && !scene.hand.includes(c) && !scene.discarded.includes(c)),
    ) ?? null
  );
}

/** 프렌드 풀이: 장면 → 프렌드 답 */
export type FriendSolver = (
  rules: RuleSet,
  scene: FriendScene,
) => FriendAnswer | null;

/** 정석: 마이티 → 조커 → 기루다 A 차례로 내 손에 없는 첫 장 */
export const bookFriend: FriendSolver = (rules, scene) =>
  firstCallable(scene, [
    mightyOf(rules, scene.kiruda),
    JOKER,
    kirudaAce(scene.kiruda),
  ]);

/**
 * 이름 붙은 틀린 생각. 정석의 차례 가운데 한 자리를 잘못 아는 풀이라, 모두 같은 셈(`firstCallable`)을 거친다.
 * `concept`는 그 생각이 모르는 칸이다. 그 칸 문제는 틀리고 다른 칸 문제는 맞혀야 한다(시험이 본다)
 */
export const FRIEND_WRONG: Readonly<
  Record<string, { concept: FriendCell | null; solve: FriendSolver }>
> = {
  "조커가 마이티보다 세다": {
    concept: "mightyFirst",
    solve: (rules, scene) =>
      firstCallable(scene, [
        JOKER,
        mightyOf(rules, scene.kiruda),
        kirudaAce(scene.kiruda),
      ]),
  },
  "다른 무늬 A가 더 낫다": {
    concept: "aceThird",
    solve: (rules, scene) =>
      firstCallable(scene, [
        mightyOf(rules, scene.kiruda),
        JOKER,
        otherAce(rules, scene),
        kirudaAce(scene.kiruda),
      ]),
  },
  // docs/09 1절 프렌드 줄의 노프렌드는 마이티·조커·A가 모두 강할 때다. 기루다 A가 없는데 혼자 하는 것은 그 줄과 다르다
  "마이티·조커가 있으면 혼자 한다": {
    concept: "aceThird",
    solve: (rules, scene) =>
      firstCallable(scene, [mightyOf(rules, scene.kiruda), JOKER, NO_FRIEND]),
  },
  // 아래 둘은 한 칸에 묶이지 않는 생각이라 개념 짝에는 쓰지 않고 보기를 만들 때만 쓴다.
  // 「내 손을 안 본다」는 센 카드를 고르며 내 손에 있는지 보지 않아 내 손의 센 카드를 부른다(모든 칸에서 틀린다)
  "내 손을 안 본다": {
    concept: null,
    solve: (rules, scene) => heldStrong(rules, scene),
  },
  "기루다 A가 가장 세다": {
    concept: null,
    solve: (rules, scene) =>
      firstCallable(scene, [
        kirudaAce(scene.kiruda),
        mightyOf(rules, scene.kiruda),
        JOKER,
      ]),
  },
};

/** 보기: 정석 답과 틀린 생각들이 내는 답(겹치면 하나), 정석 답이 맨 앞 */
export function friendChoices(
  rules: RuleSet,
  scene: FriendScene,
): FriendAnswer[] {
  const picks = [
    bookFriend(rules, scene),
    ...Object.values(FRIEND_WRONG).map((w) => w.solve(rules, scene)),
  ].filter((c): c is FriendAnswer => c !== null);
  return [...new Set(picks)];
}
