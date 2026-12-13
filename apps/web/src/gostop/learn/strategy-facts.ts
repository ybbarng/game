/*
 * 고스톱 「기본 전략」 단원 글 속 숫자(근거 항목). 값은 엔진·카드 자료·장면·bench 기록에서 센다.
 * 시험(strategy-lessons.test.ts)이 근거 항목마다 따로 다시 센다.
 */
import { GUKJIN, PIBAK_UNDER } from "@game/gostop-engine";
import { cardOf, type Month } from "@game/hwatu";

import type { CountScene } from "./count-quiz";
import {
  GWANG_NEAR,
  gwangOf,
  gwangScoreAt,
  PI_NEAR,
  piForBak,
  piForScore,
  piScoreAt,
  piScored,
  piToScore,
  SETS,
  type SetName,
  setHave,
  setPoints,
} from "./strategy-quiz";

/** 누구의 먹은 패인가 */
export type Who = 0 | 1;

/**
 * 규칙 글의 숫자
 * - setPoints: 약 점수 · setSize: 약을 이루는 카드 장수
 * - piScoreAt·gwangScoreAt: 피·광 점수가 생기는 장수 · pibakUnder: 피박 문턱(이보다 적으면 피박)
 * - bakDouble: 박 하나마다 곱하는 수 · piNear·gwangNear: 「가깝다」로 보는 장수 · ssangpi: 쌍피를 피 몇 장으로 세는지
 * - worlds: 굴려 본 횟수 · minGap: 차이 기준 점수 · seTimes: 차이가 들쭉날쭉한 폭(표준오차)의 몇 배
 */
export type RuleFact =
  | { kind: "setPoints" | "setSize"; set: SetName; shown: string }
  | {
      kind:
        | "piScoreAt"
        | "gwangScoreAt"
        | "pibakUnder"
        | "bakDouble"
        | "piNear"
        | "gwangNear"
        | "ssangpi"
        | "gukjinPi"
        | "worlds"
        | "minGap"
        | "seTimes";
      shown: string;
    };

/**
 * 문제 글의 숫자
 * - card: 카드 이름(「8월 열끗」) · have: 그 사람이 먹은 그 약 카드 장수 · gwang: 광 장수
 * - piScore: 피 점수를 셀 때의 피 장수(엔진 `scoreCaptured`, 국진은 점수가 더 나는 쪽)
 * - piBak: 피박을 가를 때의 피 장수(엔진 `piCountOf`, 국진은 피로)
 * - piLeft: 상대가 피 점수까지 남은 장수 · gwangLeft: 광 점수까지 남은 장수
 * - gap: 정답 수와 그 보기의 굴려 보기 평균 차이(점) · bak: 그 보기의 피박·광박을 쓴 판의 몫
 */
export type QuizFact =
  | { kind: "card"; id: string; shown: string }
  | { kind: "month"; month: Month; shown: string }
  | {
      kind: "have";
      scene: CountScene;
      who: Who;
      set: SetName;
      shown: string;
    }
  | {
      /** piScore: 피 점수를 셀 때의 피 장수 · piBak: 피박을 가를 때의 피 장수 · gwang: 광 장수 */
      kind: "piScore" | "piBak" | "gwang";
      scene: CountScene;
      who: Who;
      shown: string;
    }
  | { kind: "piLeft" | "gwangLeft"; scene: CountScene; shown: string }
  | { kind: "gap" | "bak"; problem: number; option: number; shown: string };

export type StrategyFact = RuleFact | QuizFact;

export const toldStrategy = (fact: StrategyFact) => `**${fact.shown}**`;

/** 카드 이름: 달 숫자와 종류(쌍피는 「쌍피」) */
export function cardLabel(id: string): string {
  const c = cardOf(id);
  const kind =
    c.kind === "gwang"
      ? "광"
      : c.kind === "animal"
        ? "열끗"
        : c.kind === "ribbon"
          ? "띠"
          : (c.piValue ?? 1) === 2
            ? "쌍피"
            : "피";
  return `${c.month}월 ${kind}`;
}

/** 굴려 보기 기록 한 문제(단원이 글에 쓰는 것만) */
export interface RecordedProblem {
  comparison: {
    stats: {
      move: { card: string; take?: string };
      mean: number;
      bak: number;
    }[];
    gaps: { diff: number; se: number }[];
  };
  options: { card: string; take?: string }[];
}

/**
 * 차이·몫을 글로(소수 첫째 자리, 몫은 %로 반올림). 반올림은 `Math.round(x × 10) / 10`이다(`toFixed`는 0.85를 「0.8」로
 * 보여, 같은 값을 민화투 굴려 보기 기준과 다르게 반올림했다)
 */
export const pointsText = (x: number) =>
  `${(Math.round(x * 10) / 10).toFixed(1)}점`;
export const shareText = (x: number) => `${Math.round(x * 100)}%`;

export const ruleFact = {
  setPoints: (set: SetName): RuleFact => ({
    kind: "setPoints",
    set,
    shown: `${setPoints(set)}점`,
  }),
  setSize: (set: SetName): RuleFact => ({
    kind: "setSize",
    set,
    shown: `${SETS[set].length}장`,
  }),
  piScoreAt: (): RuleFact => ({ kind: "piScoreAt", shown: `${piScoreAt()}장` }),
  gwangScoreAt: (): RuleFact => ({
    kind: "gwangScoreAt",
    shown: `${gwangScoreAt()}장`,
  }),
  pibakUnder: (): RuleFact => ({
    kind: "pibakUnder",
    shown: `${PIBAK_UNDER}장`,
  }),
  bakDouble: (double: number): RuleFact => ({
    kind: "bakDouble",
    shown: `${double}배`,
  }),
  piNear: (): RuleFact => ({ kind: "piNear", shown: `${PI_NEAR}장` }),
  gwangNear: (): RuleFact => ({ kind: "gwangNear", shown: `${GWANG_NEAR}장` }),
  /** 진 사람이 국진을 피로 셀 때의 장수(엔진 피박 셈) */
  gukjinPi: (): RuleFact => ({
    kind: "gukjinPi",
    shown: `${piForBak([GUKJIN])}장`,
  }),
  /** 쌍피 한 장을 피 몇 장으로 세는지(카드 자료) */
  ssangpi: (): RuleFact => ({
    kind: "ssangpi",
    shown: `${cardOf("11d").piValue}장`,
  }),
  worlds: (n: number): RuleFact => ({ kind: "worlds", shown: `${n}번` }),
  minGap: (x: number): RuleFact => ({ kind: "minGap", shown: `${x}점` }),
  seTimes: (x: number): RuleFact => ({ kind: "seTimes", shown: `${x}배` }),
};

export const quizFact = {
  card: (id: string): QuizFact => ({ kind: "card", id, shown: cardLabel(id) }),
  month: (month: Month): QuizFact => ({
    kind: "month",
    month,
    shown: `${month}월`,
  }),
  have: (scene: CountScene, who: Who, set: SetName): QuizFact => ({
    kind: "have",
    scene,
    who,
    set,
    shown: `${setHave(scene.captured[who], set)}장`,
  }),
  /** 피 점수가 났으면 엔진이 점수로 센 피 장수, 아니면 피 점수 장수에서 더 먹어야 할 장수를 뺀 것(국진을 피로 세는 몫 포함) */
  piScore: (scene: CountScene, who: Who): QuizFact => ({
    kind: "piScore",
    scene,
    who,
    shown: `${
      piScored(scene.captured[who])
        ? piForScore(scene.captured[who])
        : piScoreAt() - piToScore(scene.captured[who])
    }장`,
  }),
  piBak: (scene: CountScene, who: Who): QuizFact => ({
    kind: "piBak",
    scene,
    who,
    shown: `${piForBak(scene.captured[who])}장`,
  }),
  gwang: (scene: CountScene, who: Who): QuizFact => ({
    kind: "gwang",
    scene,
    who,
    shown: `${gwangOf(scene.captured[who])}장`,
  }),
  piLeft: (scene: CountScene): QuizFact => ({
    kind: "piLeft",
    scene,
    shown: `${piToScore(scene.captured[1])}장`,
  }),
  gwangLeft: (scene: CountScene): QuizFact => ({
    kind: "gwangLeft",
    scene,
    shown: `${gwangScoreAt() - gwangOf(scene.captured[1])}장`,
  }),
  gap: (rec: RecordedProblem, problem: number, option: number): QuizFact => ({
    kind: "gap",
    problem,
    option,
    shown: pointsText(gapOf(rec, option)),
  }),
  bak: (rec: RecordedProblem, problem: number, option: number): QuizFact => ({
    kind: "bak",
    problem,
    option,
    shown: shareText(statOf(rec, option).bak),
  }),
};

/** 기록에서 그 보기의 굴려 보기 결과 */
export function statOf(rec: RecordedProblem, option: number) {
  const o = rec.options[option];
  const i = rec.comparison.stats.findIndex(
    (s) => s.move.card === o?.card && s.move.take === o?.take,
  );
  const s = rec.comparison.stats[i];
  if (!s) throw new Error("기록에 그 보기가 없다");
  return { ...s, index: i };
}

/** 정답(보기 0)과 그 보기의 평균 차이 */
export function gapOf(rec: RecordedProblem, option: number): number {
  return statOf(rec, 0).mean - statOf(rec, option).mean;
}
