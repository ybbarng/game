/*
 * 받아치기 표(docs/60-curriculum-onecard.md 입문 3). 손으로 쓰지 않고 엔진 판정(`canCounter`)에서 만든다:
 * 줄(맨 위 공격 카드 종류)과 칸(받아칠 카드 종류)마다 덱의 모든 카드 짝을 엔진에 물어,
 * 모두 되면 「된다」, 모두 안 되면 「안 된다」, 맨 위와 무늬가 같은 것만 되면 「같은 무늬만」으로 둔다.
 * 셋 어디에도 맞지 않으면 줄·칸 나누기가 엔진 규칙보다 거칠다는 뜻이라 만들 때 실패한다.
 * 규칙 화면 표와 배우기 퀴즈 해설이 함께 쓴다. 규칙 값은 이 사이트 기본(`STANDARD_ONECARD_RULES`)
 */
import {
  BLACK_JOKER,
  COLOR_JOKER,
  canCounter,
  isAttackCard,
  isJoker,
  ONECARD_DECK,
  type OnecardCard,
  rankOf,
  STANDARD_ONECARD_RULES,
  type Suit,
  suitOf,
} from "@game/onecard-engine";

import { ro, topic } from "@/lib/josa";

import { SUIT_SYMBOLS } from "./cards";

export type CounterVerdict = "yes" | "sameSuit" | "no";

export interface CounterKind {
  id: "2" | "A" | "joker" | "other";
  /** 표 머리글 */
  label: string;
  has: (card: OnecardCard) => boolean;
}

const TWO: CounterKind = {
  id: "2",
  label: "2",
  has: (c) => rankOf(c) === "2",
};
const ACE: CounterKind = {
  id: "A",
  label: "A",
  has: (c) => rankOf(c) === "A",
};
const JOKER: CounterKind = { id: "joker", label: "조커", has: isJoker };
const OTHER: CounterKind = {
  id: "other",
  label: "그 밖",
  has: (c) => !isAttackCard(c),
};

/** 줄: 버린 더미 맨 위의 공격 카드(♠A는 A, 흑백·컬러 조커는 조커에 든다) */
export const COUNTER_ROWS: readonly CounterKind[] = [TWO, ACE, JOKER];
/** 칸: 공격받은 사람이 내려는 카드 */
export const COUNTER_COLUMNS: readonly CounterKind[] = [TWO, ACE, JOKER, OTHER];

/** 엔진 판정: 맨 위 공격 카드 `top` 위에 `card`로 받아칠 수 있나 */
export function counters(top: OnecardCard, card: OnecardCard): boolean {
  return canCounter(
    {
      rules: STANDARD_ONECARD_RULES,
      top,
      suit: suitOf(top),
      attack: 1,
    },
    card,
  );
}

function verdictOf(row: CounterKind, column: CounterKind): CounterVerdict {
  const same = new Set<boolean>();
  const other = new Set<boolean>();
  for (const top of ONECARD_DECK.filter(row.has))
    for (const card of ONECARD_DECK.filter(column.has)) {
      if (card === top) continue;
      const sameSuit = !isJoker(top) && suitOf(card) === suitOf(top);
      (sameSuit ? same : other).add(counters(top, card));
    }
  const all = new Set([...same, ...other]);
  if (all.size === 1) return all.has(true) ? "yes" : "no";
  if (same.size === 1 && same.has(true) && other.size === 1 && other.has(false))
    return "sameSuit";
  throw new Error(
    `받아치기 표: ${row.label} 위 ${column.label} 칸을 한 값으로 나타낼 수 없다`,
  );
}

export interface CounterRow {
  row: CounterKind;
  cells: { column: CounterKind; verdict: CounterVerdict }[];
}

export const COUNTER_TABLE: readonly CounterRow[] = COUNTER_ROWS.map((row) => ({
  row,
  cells: COUNTER_COLUMNS.map((column) => ({
    column,
    verdict: verdictOf(row, column),
  })),
}));

/** 표 칸 글 */
export const VERDICT_TEXT: Record<CounterVerdict, string> = {
  yes: "○",
  sameSuit: "같은 무늬만",
  no: "×",
};

/** 표 칸을 화면 읽기로 읽을 글 */
export const VERDICT_SPOKEN: Record<CounterVerdict, string> = {
  yes: "받아칠 수 있어요.",
  sameSuit: "같은 무늬만 받아칠 수 있어요.",
  no: "받아칠 수 없어요.",
};

/** 카드를 짧게(「♣2」, 「흑백 조커」) */
export function shortCardName(card: OnecardCard): string {
  if (card === BLACK_JOKER) return "흑백 조커";
  if (card === COLOR_JOKER) return "컬러 조커";
  return `${SUIT_SYMBOLS[suitOf(card) as Suit]}${rankOf(card)}`;
}

/** 카드가 드는 줄 */
export function rowOf(card: OnecardCard): CounterRow | undefined {
  return COUNTER_TABLE.find(({ row }) => row.has(card));
}

/** 한 줄을 문장으로: 「2 위에는 아무 2, 같은 무늬 A, 조커로 받아칠 수 있어요.」 */
export function rowRule({ row, cells }: CounterRow): string {
  const ok = cells.flatMap(({ column, verdict }) =>
    verdict === "yes"
      ? [
          column.id === "2" || column.id === "A"
            ? `아무 ${column.label}`
            : column.label,
        ]
      : verdict === "sameSuit"
        ? [`같은 무늬 ${column.label}`]
        : [],
  );
  const list = ro(ok.join(", "));
  return `${row.label} 위에는 ${ok.length === 1 ? `${list}만` : list} 받아칠 수 있어요.`;
}

/** 이름 목록 뒤에 은/는 */
export function namesTopic(cards: readonly OnecardCard[]): string {
  return topic(cards.map(shortCardName).join("·"));
}
