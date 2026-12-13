/*
 * 하트 초급 1 「무엇을 넘길까」의 정석 술어. 정석으로 채점하는 기준은 docs/60-curriculum-hearts.md 초급 1에 있다.
 *
 * 정석 출처는 docs/hearts/02-strategy.md 1절 「카드 넘기기」 네 줄이다.
 * - ♠Q는 ♠가 짧으면(♠Q보다 낮은 ♠가 3장 이하) 넘긴다. 낮은 ♠가 넉넉하면 쥐고 있어도 지킬 수 있다.
 * - ♠A·♠K는 ♠Q를 떠안게 만드는 카드라, ♠Q를 쥐었거나 낮은 ♠가 적으면 넘긴다.
 * - 높은 카드(특히 높은 하트)를 넘기고, 낮은 카드는 남긴다.
 * - 짧은 무늬의 높은 카드를 넘겨 무늬를 비우면, 그 무늬가 나올 때 점수를 버릴 수 있다.
 *
 * 넘길 3장을 줄의 차례로 채운다(`fill`): ① ♠Q(낮은 ♠ 3장 이하일 때)와 ♠Q를 쥐었을 때의 ♠A·♠K → ② 높은 하트 →
 * ③ 그 밖의 높은 카드. 높은 카드는 Q·K·A다. 정석이 3장을 하나로 정하는 패만 쓴다(`passClosed`):
 * - 한 차례의 카드가 남은 자리보다 많으면 그 차례 안에서 무엇을 고를지 정석이 정하지 않는다. 차례가 끝나는 곳에서 꼭 3장이 차야 한다.
 * - ♠Q가 있는데 낮은 ♠가 4장 이상(「지킬 수 있다」), ♠Q 없이 ♠A·♠K만 있는 패(「낮은 ♠가 적으면」), 10·J가 든 패(높은 카드인지
 *   정석이 정하지 않음)는 쓰지 않는다.
 * - 넘기지 않는 높은 카드가 3장 이하인 짧은 무늬에 있으면, 넷째 줄(짧은 무늬 비우기)이 다른 답을 가리킬 수 있어 쓰지 않는다.
 *
 * 틀린 풀이(이름 붙은 틀린 생각)도 같은 셈(`fill`)에 줄 하나를 빼거나 바꿔 넣은 것이다. 판정은 정석 술어 하나로 한다.
 */
import {
  type Card,
  rankPower,
  SUITS,
  type Suit,
  suitOf,
} from "@game/mighty-engine";

/** 넘기기 장면: 내 13장과 넘기는 방향 */
export interface PassScene {
  hand: Card[];
  direction: "left" | "right" | "across";
}

/** 높은 카드: Q·K·A */
export const isHigh = (c: Card) => rankPower(c) >= rankPower("SQ");
/** 낮은 카드: 9 이하 */
export const isLow = (c: Card) => rankPower(c) <= rankPower("S9");

export const spadesBelowQueen = (hand: readonly Card[]) =>
  hand.filter((c) => suitOf(c) === "S" && rankPower(c) < rankPower("SQ"));

/** 카드 차례: 높은 카드부터, 같으면 무늬 차례(♠◆♥♣) */
export const highFirst = (a: Card, b: Card) =>
  rankPower(b) - rankPower(a) ||
  SUITS.indexOf(suitOf(a) as Suit) - SUITS.indexOf(suitOf(b) as Suit);

/** 정석 줄 묶음: 어떤 줄을 아는지(틀린 생각은 그 가운데 하나를 모른다) */
export interface Lines {
  /** ♠Q를 따로 본다(낮은 ♠ 3장 이하면 먼저 넘긴다) */
  queen: boolean;
  /** ♠Q를 쥐었으면 ♠A·♠K도 먼저 넘긴다 */
  spadeAK: boolean;
  /** 높은 카드 가운데 하트를 먼저 넘긴다 */
  hearts: boolean;
}

export const BOOK: Lines = { queen: true, spadeAK: true, hearts: true };

/** 줄의 차례대로 나눈 넘길 카드 무리(앞 무리부터 채운다). 무리 안은 높은 카드부터 */
export function tiers(hand: readonly Card[], lines: Lines): Card[][] {
  const queen =
    lines.queen && hand.includes("SQ") && spadesBelowQueen(hand).length <= 3;
  const first: Card[] = [
    ...(queen ? (["SQ"] as Card[]) : []),
    ...(lines.spadeAK && hand.includes("SQ")
      ? hand.filter((c) => c === "SA" || c === "SK")
      : []),
  ];
  const rest = hand.filter((c) => isHigh(c) && !first.includes(c));
  const hearts = lines.hearts ? rest.filter((c) => suitOf(c) === "H") : [];
  const others = rest.filter((c) => !hearts.includes(c));
  return [first, hearts, others].map((t) => [...t].sort(highFirst));
}

/** 무리 차례로 3장을 채운다(무리 안은 높은 카드부터) */
export function fill(hand: readonly Card[], lines: Lines): Card[] {
  return tiers(hand, lines).flat().slice(0, 3);
}

/** 정석 답 */
export const bookPass = (scene: PassScene): Card[] => fill(scene.hand, BOOK);

/** 정석 술어: 넘긴 3장이 정석 답과 같다 */
export function isBookPass(scene: PassScene, cards: readonly Card[]): boolean {
  const book = bookPass(scene);
  return (
    cards.length === 3 &&
    new Set(cards).size === 3 &&
    cards.every((c) => book.includes(c))
  );
}

/** 정석이 넘길 3장을 하나로 정하는 패인가(머리 주석의 조건) */
export function passClosed(scene: PassScene): boolean {
  const { hand } = scene;
  if (hand.length !== 13 || new Set(hand).size !== 13) return false;
  if (!hand.every((c) => isHigh(c) || isLow(c))) return false;
  const has = (c: Card) => hand.includes(c);
  if ((has("SA") || has("SK")) && !has("SQ")) return false;
  if (has("SQ") && spadesBelowQueen(hand).length > 3) return false;
  // 차례가 끝나는 곳에서 꼭 3장이 찬다
  let filled = 0;
  let exact = false;
  for (const t of tiers(hand, BOOK)) {
    if (t.length === 0) continue;
    filled += t.length;
    if (filled === 3) exact = true;
    if (filled >= 3) break;
  }
  if (!exact) return false;
  const book = bookPass(scene);
  const length = (s: Suit) => hand.filter((c) => suitOf(c) === s).length;
  return hand
    .filter((c) => isHigh(c) && !book.includes(c))
    .every((c) => length(suitOf(c) as Suit) > 3);
}

/**
 * 칸: 정석 답을 가르는 줄. 그 줄을 모르는 풀이가 틀린다
 * - queen: ♠Q(♠A·♠K 없이)를 먼저 넘긴다. 고수 컴퓨터의 다수 의견이 정석과 달라 문제로 내지 않고 고르기 도구가 분포만 센다
 * - spadeAK: ♠Q를 쥐었으니 ♠Q와 ♠A·♠K를 먼저 넘긴다
 * - hearts: 높은 카드 가운데 하트를 먼저 넘긴다
 */
export type PassCell = "queen" | "spadeAK" | "hearts";

/** 칸 나누기: 정석 답에 ♠A·♠K가 들면 spadeAK, ♠Q가 들면 queen, 아니면 hearts(고르기 도구가 개념 짝으로 다시 확인한다) */
export function passCell(scene: PassScene): PassCell {
  const book = bookPass(scene);
  if (book.includes("SA") || book.includes("SK")) return "spadeAK";
  if (book.includes("SQ")) return "queen";
  return "hearts";
}

/** 넘기기 풀이: 장면 → 넘길 3장 */
export type PassSolver = (scene: PassScene) => Card[];

/**
 * 이름 붙은 틀린 생각. `concept`는 그 생각이 모르는 줄이다. 그 줄이 답을 가르는 칸의 문제는 틀리고 다른 칸의 문제는 맞혀야
 * 한다(시험이 본다). `concept`가 없는 것은 줄 여럿을 모르는 생각이다
 */
export const PASS_WRONG: Readonly<
  Record<string, { concept: PassCell | null; solve: PassSolver }>
> = {
  // ♠Q를 쥔 패에서는 ♠Q 줄과 ♠A·K 줄이 같은 장면에서 함께 답을 가르므로 한 생각으로 묶는다
  "♠Q·A·K를 따로 보지 않는다": {
    concept: "spadeAK",
    solve: ({ hand }) => fill(hand, { ...BOOK, queen: false, spadeAK: false }),
  },
  "하트를 따로 보지 않는다": {
    concept: "hearts",
    solve: ({ hand }) => fill(hand, { ...BOOK, hearts: false }),
  },
  "가장 높은 3장": {
    concept: null,
    solve: ({ hand }) => [...hand].sort(highFirst).slice(0, 3),
  },
  "낮은 카드를 넘긴다": {
    concept: null,
    solve: ({ hand }) => [...hand].sort((a, b) => highFirst(b, a)).slice(0, 3),
  },
};

/**
 * 미션 지름길: 13장에서 3장을 고르는 미션을 카드 겉모습만 보고 푸는 풀이(사람이 쓸 만한 단서, 체스 `MOVE_SHORTCUTS`·화투
 * 선례). 정석 줄을 모르고도 정답이 나오면 그 미션은 지름길에 맞힌 것이다
 */
export const PASS_SHORTCUTS: Readonly<Record<string, PassSolver>> = {
  "가장 높은 3장": ({ hand }) => [...hand].sort(highFirst).slice(0, 3),
  "하트부터 높은 순": ({ hand }) =>
    [...hand]
      .sort(
        (a, b) =>
          Number(suitOf(b) === "H") - Number(suitOf(a) === "H") ||
          highFirst(a, b),
      )
      .slice(0, 3),
  "♠부터 높은 순": ({ hand }) =>
    [...hand]
      .sort(
        (a, b) =>
          Number(suitOf(b) === "S") - Number(suitOf(a) === "S") ||
          highFirst(a, b),
      )
      .slice(0, 3),
  "점수 카드(♠Q·하트)부터 높은 순": ({ hand }) =>
    [...hand]
      .sort(
        (a, b) =>
          Number(b === "SQ" || suitOf(b) === "H") -
            Number(a === "SQ" || suitOf(a) === "H") || highFirst(a, b),
      )
      .slice(0, 3),
  "♠Q·A·K부터, 나머지는 높은 순": ({ hand }) =>
    [...hand]
      .sort(
        (a, b) =>
          Number(["SQ", "SK", "SA"].includes(b)) -
            Number(["SQ", "SK", "SA"].includes(a)) || highFirst(a, b),
      )
      .slice(0, 3),
  "짧은 무늬의 카드부터 높은 순": ({ hand }) => {
    const length = (c: Card) =>
      hand.filter((x) => suitOf(x) === suitOf(c)).length;
    return [...hand]
      .sort((a, b) => length(a) - length(b) || highFirst(a, b))
      .slice(0, 3);
  },
  "낮은 3장": ({ hand }) =>
    [...hand].sort((a, b) => highFirst(b, a)).slice(0, 3),
};

/** 미션 묶음에서 지름길마다 맞힌 미션 수 */
export function passShortcutHits(
  scenes: readonly PassScene[],
): Map<string, number> {
  return new Map(
    Object.entries(PASS_SHORTCUTS).map(([name, solve]) => [
      name,
      scenes.filter((s) => isBookPass(s, solve(s))).length,
    ]),
  );
}
