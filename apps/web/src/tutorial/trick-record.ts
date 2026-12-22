/*
 * 판 기록 장면: 지금까지 나온 턴들(누가 무엇을 냈나)과 내 손을 배우기 설명·퀴즈에 보이는 형식과, 그 기록에서 세는 셈.
 * 한 턴에 한 장씩 내고 선 무늬를 따라 내는 게임(마이티·하트)이 함께 쓴다. 게임마다 다른 것은 게임 쪽에 둔다:
 * 엔진 기록을 이 형식으로 옮기는 것(마이티 `mighty-record.ts`, 하트 `hearts/hearts-record.ts`), 무늬와 상관없이 낼 수 있는 카드(마이티의 마이티·조커).
 * 화면은 `components/tutorial/TrickRecordTable.tsx`가 그린다.
 */
import {
  type Card,
  isJoker,
  RANKS,
  rankPower,
  type Suit,
  suitOf,
} from "@game/mighty-engine";

export interface RecordedPlay {
  seat: number;
  card: Card;
}

export interface RecordedTrick {
  leader: number;
  /** 낸 차례대로. 지금 진행 중인 턴은 다 차지 않았다 */
  plays: RecordedPlay[];
  /** 따라 내야 하는 무늬. 조커가 선이면 부른 무늬 */
  leadSuit: Suit | null;
  /** 이긴 자리. 진행 중이면 null */
  winner: number | null;
  /** 마이티: 선이 조커콜을 외쳤다 */
  called?: boolean;
}

export interface TrickRecord {
  /** 자리 번호 순서의 이름과 역할(주공·프렌드). 0번이 나 */
  seats: { name: string; role?: string }[];
  /** 표 위에 보이는 판 정보(「기루다 ♥」·「공약 15」) */
  facts: string[];
  tricks: RecordedTrick[];
  /** 표의 첫 턴이 판의 몇째 턴인가(1부터). 없으면 첫 턴부터 */
  from?: number;
  /** 지금 내 손 */
  hand: Card[];
  /** 모든 손이 보이는 판: 자리마다 지금 손. 표의 맨 위 줄에 자리 칸마다 세로로 보이고, 「내 손」 줄은 두지 않는다 */
  open?: Card[][];
  /** 내가 묻은 카드(마이티 주공만) */
  buried?: Card[];
  /** 하트: 내가 넘긴 카드(넘기지 않은 판에는 없다) */
  passed?: Card[];
  /** 하트: 표에서 바탕색으로 눈에 띄게 할 점수 카드 */
  penalties?: Card[];
  /** 턴을 가져간 카드를 화면 읽기로 부르는 말. 없으면 「이김」 */
  wonWord?: string;
}

export const playsOf = (record: TrickRecord): RecordedPlay[] =>
  record.tricks.flatMap((t) => t.plays);

export const inSuit = (cards: readonly Card[], suit: Suit): Card[] =>
  cards.filter((c) => suitOf(c) === suit);

/** 다른 무늬로 시작한 턴에 섞여 나온 그 무늬 카드(간·버린 카드)와 턴 번호(1부터) */
export function mixedIn(
  record: TrickRecord,
  suit: Suit,
): { turn: number; seat: number; card: Card }[] {
  return record.tricks.flatMap((t, i) =>
    t.leadSuit === suit
      ? []
      : t.plays.flatMap((p) =>
          suitOf(p.card) === suit ? [{ turn: i + 1, ...p }] : [],
        ),
  );
}

/** 같은 무늬에서 그 카드보다 높은 카드, 높은 것부터 */
export function higherThan(card: Card): Card[] {
  if (isJoker(card)) return [];
  return RANKS.map((r) => `${suitOf(card) as Suit}${r}` as Card)
    .filter((c) => rankPower(c) > rankPower(card))
    .reverse();
}

/** 같은 무늬에서 그 카드보다 낮은 카드, 높은 것부터 */
export function lowerThan(card: Card): Card[] {
  if (isJoker(card)) return [];
  return RANKS.map((r) => `${suitOf(card) as Suit}${r}` as Card)
    .filter((c) => rankPower(c) < rankPower(card))
    .reverse();
}

/**
 * 선 무늬를 따라 내지 않은 기록. 이 사람은 그 무늬가 없다. `free`는 무늬와 상관없이 낼 수 있어 아무것도 알려 주지 않는 카드
 */
export function missedFollows(
  record: TrickRecord,
  free: (card: Card) => boolean = () => false,
): { turn: number; seat: number; card: Card; suit: Suit }[] {
  return record.tricks.flatMap((t, i) => {
    const suit = t.leadSuit;
    if (suit === null) return [];
    return t.plays
      .slice(1)
      .flatMap((p) =>
        free(p.card) || suitOf(p.card) === suit
          ? []
          : [{ turn: i + 1, ...p, suit }],
      );
  });
}
