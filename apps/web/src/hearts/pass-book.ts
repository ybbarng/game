/*
 * 하트 초급 1 「무엇을 넘길까」의 정석 술어(docs/60-curriculum-hearts.md 2-2절, 2026-12-13 HQ 정함: 정석이 답을 하나로 정하는
 * 칸만 정석 답으로 채점한다).
 *
 * 정석 출처는 docs/hearts/02-strategy.md 1절 「카드 넘기기」 네 줄이다.
 * - ♠Q는 ♠가 짧으면(♠Q보다 낮은 ♠가 3장 이하) 넘긴다. 낮은 ♠가 넉넉하면 쥐고 있어도 지킬 수 있다.
 * - ♠A·♠K는 ♠Q를 떠안게 만드는 카드라, ♠Q를 쥐었거나 낮은 ♠가 적으면 넘긴다.
 * - 높은 카드(특히 높은 하트)를 넘기고, 낮은 카드는 남긴다. 낮은 하트는 나중에 하트 턴을 피하는 데 꼭 필요하다.
 * - 짧은 무늬의 높은 카드를 넘겨 무늬를 비우면, 그 무늬가 나올 때 점수를 버릴 수 있다.
 *
 * 이 줄들은 「높은 카드」·「적으면」·「넉넉하면 지킬 수 있다」처럼 범위를 열어 둔다. 그래서 정석이 넘길 3장을 하나로 정하는 패만
 * 고른다(`passClosed`): 높은 카드(Q·K·A)가 정확히 3장이고, 나머지는 모두 9 이하(10·J 없음)이고, ♠A·♠K가 있으면 ♠Q도 있고
 * (♠Q를 쥐었으니 넘긴다), ♠Q가 있으면 낮은 ♠가 3장 이하다(넘긴다). 그러면 정석 답은 그 높은 카드 3장이다.
 *
 * 틀린 풀이(이름 붙은 틀린 생각)도 같은 모양(장면 → 넘길 3장)으로 두고, 판정은 정석 술어 하나로 한다.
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

const spadesBelowQueen = (hand: readonly Card[]) =>
  hand.filter((c) => suitOf(c) === "S" && rankPower(c) < rankPower("SQ"));

/** 정석이 넘길 3장을 하나로 정하는 패인가 */
export function passClosed(scene: PassScene): boolean {
  const { hand } = scene;
  if (hand.length !== 13 || new Set(hand).size !== 13) return false;
  if (!hand.every((c) => isHigh(c) || isLow(c))) return false;
  if (hand.filter(isHigh).length !== 3) return false;
  const has = (c: Card) => hand.includes(c);
  if ((has("SA") || has("SK")) && !has("SQ")) return false;
  if (has("SQ") && spadesBelowQueen(hand).length > 3) return false;
  return true;
}

/** 정석 답: 높은 카드 3장 */
export const bookPass = (scene: PassScene): Card[] => scene.hand.filter(isHigh);

/** 정석 술어: 넘긴 3장이 정석 답과 같다 */
export function isBookPass(scene: PassScene, cards: readonly Card[]): boolean {
  const book = bookPass(scene);
  return (
    cards.length === 3 &&
    new Set(cards).size === 3 &&
    cards.every((c) => book.includes(c))
  );
}

/**
 * 칸(docs/60-curriculum-hearts.md 초급 1의 여덟 칸 가운데 정석이 닫는 넷)
 * - queenVoid·queen: ♠Q가 있고 낮은 ♠가 3장 이하(넘기면 무늬가 비는지로 둘)
 * - void·plain: ♠Q·♠A·♠K가 없다(넘기면 무늬가 비는지로 둘)
 * ♠Q가 있고 낮은 ♠가 넉넉한 두 칸은 정석이 「지킬 수 있다」로 열어 두어 문제로 내지 않는다
 */
export type PassCell = "queenVoid" | "queen" | "void" | "plain";

export function passCell(scene: PassScene): PassCell {
  const left = scene.hand.filter((c) => !isHigh(c));
  const voids = SUITS.some(
    (s: Suit) =>
      scene.hand.some((c) => suitOf(c) === s) &&
      !left.some((c) => suitOf(c) === s),
  );
  if (scene.hand.includes("SQ")) return voids ? "queenVoid" : "queen";
  return voids ? "void" : "plain";
}

/** 카드 차례: 높은 카드부터, 같으면 무늬 차례(♠◆♥♣) */
const highFirst = (a: Card, b: Card) =>
  rankPower(b) - rankPower(a) ||
  SUITS.indexOf(suitOf(a) as Suit) - SUITS.indexOf(suitOf(b) as Suit);

/** 넘기기 풀이: 장면 → 넘길 3장 */
export type PassSolver = (scene: PassScene) => Card[];

/**
 * 이름 붙은 틀린 생각. `concept`는 그 생각이 모르는 정석 줄이다. 그 줄을 쓰는 칸의 문제는 틀리고 다른 칸의 문제는 맞혀야
 * 한다(시험이 본다)
 * - 「♠를 모두 센다」: ♠Q보다 높은 ♠까지 세어 ♠가 넉넉하다고 보고 ♠Q를 지킨다(♠Q 칸)
 * - 「하트는 모두 위험하다」: 낮은 하트까지 하트부터 넘긴다(그 밖의 칸, docs/hearts/02 3절 처음 만든 넘기기가 한 실수)
 * - 「낮은 카드를 넘긴다」: docs/hearts/02 2절 입문의 초보 실수. 어느 칸에서도 틀린다
 */
export const PASS_WRONG: Readonly<
  Record<string, { concept: "queen" | "lowHearts" | null; solve: PassSolver }>
> = {
  "♠를 모두 센다": {
    concept: "queen",
    solve: ({ hand }) => {
      const spades = hand.filter((c) => suitOf(c) === "S").length;
      const keepQueen = hand.includes("SQ") && spades >= 4;
      return hand
        .filter((c) => !(keepQueen && c === "SQ"))
        .sort(highFirst)
        .slice(0, 3);
    },
  },
  "하트는 모두 위험하다": {
    concept: "lowHearts",
    solve: ({ hand }) =>
      [...hand]
        .sort(
          (a, b) =>
            Number(suitOf(b) === "H") - Number(suitOf(a) === "H") ||
            highFirst(a, b),
        )
        .slice(0, 3),
  },
  "낮은 카드를 넘긴다": {
    concept: null,
    solve: ({ hand }) => [...hand].sort((a, b) => highFirst(b, a)).slice(0, 3),
  },
};

/** 칸이 쓰는 정석 줄(그 줄을 모르는 틀린 생각이 그 칸 문제를 틀려야 한다) */
export const cellConcept = (cell: PassCell): "queen" | "lowHearts" =>
  cell === "queen" || cell === "queenVoid" ? "queen" : "lowHearts";
