/*
 * 민화투 「약 막기와 죽은 약」 단원 글 속 숫자(근거 항목). 값은 엔진·카드 자료·장면·bench 기록에서 센다.
 * 시험(yak-lessons.test.ts)이 근거 항목마다 따로 다시 센다.
 */
import { cardOf, HWATU_DECK, type Kind } from "@game/hwatu";
import { cardPoints, YAK_CARDS, type YakId } from "@game/minhwatu-engine";

import { SE_TIMES } from "@/hwatu/learn/strategy-pick";

import { MIN_GAP, yakHave, yakValue } from "./yak-quiz";

/** 종류마다 덱의 첫 카드(그 종류 한 장의 점수를 엔진으로 센다) */
const firstOfKind = (kind: Kind) => {
  const c = HWATU_DECK.find((x) => x.kind === kind);
  if (!c) throw new Error(`덱에 없는 종류: ${kind}`);
  return c.id;
};

/** 장면의 먹은 패(자리마다) */
export type Piles = readonly (readonly string[])[];

/**
 * 규칙 글의 숫자
 * - kindPoints: 그 종류 카드 한 장의 점수 · yakValue: 약 점수 · yakSize: 약 카드 장수 · yakMonth: 약 카드의 달
 * - worlds: 굴려 본 횟수 · minGap: 차이 기준 점수 · seTimes: 차이가 들쭉날쭉한 폭(표준오차)의 몇 배
 */
export type RuleFact =
  | { kind: "kindPoints"; card: Kind; shown: string }
  | { kind: "yakValue" | "yakSize"; yak: YakId; shown: string }
  | { kind: "yakMonth"; yak: YakId; index: number; shown: string }
  | { kind: "worlds"; worlds: number; shown: string }
  | { kind: "minGap" | "seTimes"; shown: string };

/**
 * 문제 글의 숫자
 * - card: 카드 이름(「3월 띠」) · have: 그 사람이 먹은 그 약 카드 장수
 * - gap: 정답 수와 그 보기의 굴려 보기 평균 차이(점)
 */
export type QuizFact =
  | { kind: "card"; id: string; shown: string }
  | { kind: "have"; piles: Piles; seat: number; yak: YakId; shown: string }
  | { kind: "gap"; problem: number; option: number; shown: string };

export type YakFact = RuleFact | QuizFact;

export const toldYak = (fact: YakFact) => `**${fact.shown}**`;

const KIND_LABEL: Record<Kind, string> = {
  gwang: "광",
  animal: "열끗",
  ribbon: "띠",
  pi: "피",
};

/** 카드 이름: 달 숫자와 종류(민화투는 쌍피도 피라 「피」) */
export const cardLabel = (id: string) =>
  `${cardOf(id).month}월 ${KIND_LABEL[cardOf(id).kind]}`;

/** 굴려 보기 기록 한 문제(단원이 글에 쓰는 것만) */
export interface RecordedProblem {
  comparison: {
    stats: { move: { card: string; target?: string }; mean: number }[];
    gaps: { diff: number; se: number }[];
  };
  options: { card: string; target?: string }[];
}

/** 기록 보기 `option`의 굴려 보기 자리 */
export function statOf(p: RecordedProblem, option: number) {
  const o = p.options[option];
  const index = p.comparison.stats.findIndex(
    (s) => s.move.card === o?.card && s.move.target === o?.target,
  );
  const stat = p.comparison.stats[index];
  if (!stat) throw new Error("기록에 없는 보기");
  return { index, stat };
}
/** 정답과 그 보기의 평균 차이 */
export const gapOf = (p: RecordedProblem, option: number) =>
  p.comparison.gaps[statOf(p, option).index]?.diff ?? Number.NaN;

/**
 * 점수 차이 글(소수 첫째 자리). 굴려 보기 기준이 「보인 값으로도 5점 넘게」를 `Math.round(x × 10) / 10`으로 보니 글도 같은
 * 반올림을 쓴다(`toFixed`는 5.05를 「5.0」으로 보여 기준과 어긋났다)
 */
export const pointsText = (x: number) =>
  `${(Math.round(x * 10) / 10).toFixed(1)}점`;

export const ruleFact = {
  kindPoints: (card: Kind): RuleFact => ({
    kind: "kindPoints",
    card,
    shown: `${cardPoints(firstOfKind(card))}점`,
  }),
  yakValue: (yak: YakId): RuleFact => ({
    kind: "yakValue",
    yak,
    shown: `${yakValue(yak)}점`,
  }),
  yakSize: (yak: YakId): RuleFact => ({
    kind: "yakSize",
    yak,
    shown: `${YAK_CARDS[yak].length}장`,
  }),
  yakMonth: (yak: YakId, index: number): RuleFact => ({
    kind: "yakMonth",
    yak,
    index,
    shown: `${cardOf(YAK_CARDS[yak][index] as string).month}월`,
  }),
  worlds: (worlds: number): RuleFact => ({
    kind: "worlds",
    worlds,
    shown: `${worlds}번`,
  }),
  minGap: (): RuleFact => ({ kind: "minGap", shown: `${MIN_GAP}점` }),
  seTimes: (): RuleFact => ({ kind: "seTimes", shown: `${SE_TIMES}배` }),
};

export const quizFact = {
  card: (id: string): QuizFact => ({ kind: "card", id, shown: cardLabel(id) }),
  have: (piles: Piles, seat: number, yak: YakId): QuizFact => ({
    kind: "have",
    piles,
    seat,
    yak,
    shown: `${yakHave(piles[seat] ?? [], yak)}장`,
  }),
  gap: (p: RecordedProblem, problem: number, option: number): QuizFact => ({
    kind: "gap",
    problem,
    option,
    shown: pointsText(gapOf(p, option)),
  }),
};
