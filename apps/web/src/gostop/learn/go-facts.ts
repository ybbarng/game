/*
 * 고스톱 「흔들기·폭탄 할까」·「고 할까 스톱할까」 단원 글 속 숫자(근거 항목). 값은 엔진·장면·bench 기록에서 센다.
 * 시험(go-lessons.test.ts)이 근거 항목마다 따로 다시 센다.
 */
import {
  createGostopScenario,
  MEONGBAK_ANIMALS,
  PIBAK_UNDER,
  settlementFor,
  step,
} from "@game/gostop-engine";
import { cardOf } from "@game/hwatu";

import {
  FLIP_HAND,
  type FlipMove,
  type FlipScene,
  sameFlipMove,
} from "./flip-quiz";
import {
  CAUTIOUS_HAND,
  GO_NEAR,
  GO_RULES,
  type GoMove,
  type GoScene,
  ME,
  OPP,
  scoreOf,
  stopSettlement,
  threshold,
} from "./go-quiz";
import { cardLabel } from "./strategy-facts";
import { gwangScoreAt, piScoreAt } from "./strategy-quiz";

/** 조사에서 두 수를 견준 결과: 앞 수가 뚜렷하게 나음, 뒤 수가 뚜렷하게 나음, 차이가 기준 안(shake-survey-suite.ts가 센다) */
export interface Tally {
  first: number;
  second: number;
  unclear: number;
}

/** 흔들기·뒤집기 조사 값(shake-survey-suite.ts): 판 수, 첫 시드, 굴려 볼 세계 수(가장 나은 수는 앞 절반으로 고르고 뒤 절반으로 잰다) */
export interface SurveyParams {
  games: number;
  seedStart: number;
  worlds: number;
}

/** 고·스톱 장면을 굴려 본 결과: 스톱이 뚜렷하게 나음, 고가 뚜렷하게 나음, 차이가 기준 안(go-select-suite.ts가 센다) */
export interface GoTally {
  stop: number;
  go: number;
  unclear: number;
}

/* ───────────────────────── 엔진으로 세는 규칙 값 ───────────────────────── */

/** 고를 n번 부르고 스톱한 정산(먹은 패 점수 7점짜리 판, 박 없음) */
function settledAfterGo(n: number) {
  const s = createGostopScenario({
    rules: GO_RULES,
    hands: [[], []],
    floor: [],
    deck: [],
    // 광 셋(비광 아님) + 띠 다섯 = 3점 + 1점 … 점수 값은 쓰지 않고 덤·배수만 읽는다
    captured: [
      ["01g", "03g", "08g"],
      ["01p", "02p", "03p", "04p", "05p"],
    ],
    goCount: [n, 0],
  });
  return settlementFor(s, ME);
}

/** 고 한 번마다 더하는 덤(1고 정산의 덤) */
export const goBonusPer = () => settledAfterGo(1).goBonus;
/** 점수가 곱절이 되기 시작하는 고 수 */
export function goDoubleAt(): number {
  for (let n = 1; n <= 10; n++) if (settledAfterGo(n).goDouble > 1) return n;
  throw new Error("고 배수가 없다");
}
/** 그때 곱하는 수 */
export const goDoubleTimes = () => settledAfterGo(goDoubleAt()).goDouble;

/** 박 하나가 진 사람이 낼 점수에 곱하는 수: 광박이 걸린 정산과 걸리지 않은 정산의 비(엔진 정산) */
export function bakTimes(): number {
  const of = (theirs: string[]) =>
    settlementFor(
      createGostopScenario({
        rules: GO_RULES,
        hands: [[], []],
        floor: [],
        deck: [],
        captured: [["01g", "03g", "08g"], theirs],
      }),
      ME,
    );
  const plain = of(["11g"]);
  const bak = of(["01p"]);
  if (plain.baks[OPP]?.length !== 0 || bak.baks[OPP]?.join() !== "gwang")
    throw new Error("광박 정산을 만들지 못했다");
  return (bak.deltas[ME] ?? 0) / (plain.deltas[ME] ?? 1);
}

/** 흔들기 한 번이 이긴 사람 점수에 곱하는 수(엔진 정산) */
export function shakeTimes(): number {
  const s = createGostopScenario({
    rules: GO_RULES,
    hands: [[], []],
    floor: [],
    deck: [],
    captured: [["01g", "03g", "08g"], []],
  });
  return settlementFor({ ...s, shakes: [1, 0] }, ME).shakeDouble;
}

/** 흔들어도 진 사람이 더 내는 것이 없다: 흔든 사람이 진 판의 정산이 흔들지 않은 판과 같다 */
export function shakeLoserSame(): boolean {
  const s = createGostopScenario({
    rules: GO_RULES,
    hands: [[], []],
    floor: [],
    deck: [],
    captured: [["01g", "03g", "08g"], ["01p"]],
  });
  const plain = settlementFor(s, ME);
  const shaken = settlementFor({ ...s, shakes: [0, 1] }, ME);
  return JSON.stringify(plain.deltas) === JSON.stringify(shaken.deltas);
}

/** 흔들 때 손패에 드는 같은 달 장수와, 흔들고 낸 뒤 상대에게 보이는 장수(엔진으로 흔들어 본다) */
export function shakeCounts(): { need: number; shown: number } {
  const hand = ["01g", "01r", "01p", "02p"];
  const s = createGostopScenario({
    rules: GO_RULES,
    hands: [hand, ["03p"]],
    floor: ["04p"],
    deck: ["05p", "06p"],
  });
  const r = step(s, ME, { type: "play", card: "01g", shake: true });
  if (!r.ok) throw new Error(r.error);
  return {
    need: hand.filter((id) => id.startsWith("01")).length,
    shown: r.state.revealed[ME]?.length ?? 0,
  };
}

/** 폭탄: 한꺼번에 먹는 장수, 상대에게서 받는 피 장수, 생기는 더미만 뒤집는 차례 수(엔진으로 터뜨려 본다) */
export function bombCounts(): { take: number; steal: number; flips: number } {
  const s = createGostopScenario({
    rules: GO_RULES,
    hands: [["01g", "01r", "01p", "02p"], ["03p"]],
    floor: ["01q", "04p"],
    deck: ["05p", "06p", "07p"],
    captured: [[], ["08p", "09p"]],
  });
  const r = step(s, ME, { type: "bomb", month: 1 });
  if (!r.ok) throw new Error(r.error);
  const mine = r.state.captured[ME] ?? [];
  return {
    take: mine.filter((id) => id.startsWith("01")).length,
    steal: mine.filter((id) => !id.startsWith("01") && !id.startsWith("05"))
      .length,
    flips: r.state.flipOwed[ME] ?? 0,
  };
}

/* ───────────────────────── 근거 항목 ───────────────────────── */

/**
 * 규칙 글의 숫자
 * - threshold: 고·스톱을 묻는 점수 · goBonus: 고 한 번 덤 · goDoubleAt·goDoubleTimes: 곱절이 되는 고 수와 곱하는 수
 * - bakDouble: 박 하나마다 곱하는 수 · pibakUnder·piScoreAt·gwangScoreAt·meongbak: 박을 가르는 장수
 * - cautiousHand: 남은 차례를 모르는 풀이의 손패 기준 · near: 「가깝다」로 보는 점수
 * - shakeNeed·shakeShown·shakeTimes·bombTake·bombSteal·bombFlips: 흔들기·폭탄 규칙 값
 * - worlds·minGap·seTimes: 굴려 본 횟수와 기준
 * - survey: 조사에서 센 장면 수(`what`이 무엇을 셌는지)
 */
export type GoRuleFact =
  | {
      kind:
        | "threshold"
        | "goBonus"
        | "goDoubleAt"
        | "goDoubleTimes"
        | "bakDouble"
        | "pibakUnder"
        | "piScoreAt"
        | "gwangScoreAt"
        | "meongbak"
        | "cautiousHand"
        | "near"
        | "shakeNeed"
        | "shakeShown"
        | "shakeTimes"
        | "bombTake"
        | "bombSteal"
        | "bombFlips"
        | "worlds"
        | "minGap"
        | "seTimes";
      shown: string;
    }
  | { kind: "survey"; what: SurveyCount; shown: string }
  /** month: 카드의 달 · ssangpi: 쌍피 한 장을 피 몇 장으로 세는지(카드 자료) */
  | { kind: "month"; month: number; shown: string }
  | { kind: "ssangpi"; shown: string };

/** 조사에서 센 것 */
export type SurveyCount =
  | "shakeAll"
  | "shakeNo"
  | "shakeYes"
  | "awareNo"
  | "awareYes"
  | "bombAll"
  | "bombNo"
  | "bombYes"
  | "canTakeAll"
  | "canTakeFlip"
  | "canTakeCard"
  | "noTakeAll"
  | "noTakeFlip"
  | "noTakeCard";

/**
 * 문제 글의 숫자
 * - score: 그 사람의 먹은 패 점수 · left: 상대가 기준 점수까지 남은 점수 · hand·oppHand: 손패 장수
 * - goCount: 내가 앞서 부른 고 수 · stop: 지금 스톱하면 상대가 내는 점수
 * - mean: 기록의 그 수 굴려 보기 평균 · gap: 정답과 다른 쪽의 평균 차이
 */
export type GoQuizFact =
  | { kind: "score"; scene: GoScene; who: 0 | 1; shown: string }
  | {
      kind: "left" | "hand" | "oppHand" | "goCount" | "stop";
      scene: GoScene;
      shown: string;
    }
  | { kind: "mean"; problem: number; move: GoMove; shown: string }
  | { kind: "gap"; problem: number; shown: string };

/**
 * 「폭탄 뒤 더미만 뒤집을까」 문제 글의 숫자
 * - flipCard: 카드 이름(「5월 열끗」) · flipsLeft: 남은 더미만 뒤집는 차례 수 · flipOppHand: 상대 손패 장수
 * - flipGap: 정답과 그 보기의 굴려 보기 평균 차이(기록 보기 번호 `option`)
 */
export type FlipQuizFact =
  | { kind: "flipCard"; id: string; shown: string }
  /** flipHand: 문제 장면의 손패 장수(장면 고르기가 정한 값) */
  | { kind: "flipHand"; shown: string }
  | { kind: "flipsLeft" | "flipOppHand"; scene: FlipScene; shown: string }
  | { kind: "flipGap"; problem: number; option: number; shown: string };

export type GoFact = GoRuleFact | GoQuizFact | FlipQuizFact;

/** 굴려 보기 기록 한 문제(「폭탄 뒤 더미만 뒤집을까」, 단원이 글에 쓰는 것만) */
export interface RecordedFlip {
  options: FlipMove[];
  comparison: { stats: { move: FlipMove; mean: number }[] };
}

/** 기록에서 그 보기의 굴려 보기 평균 */
export function flipMeanOf(rec: RecordedFlip, option: number): number {
  const m = rec.options[option];
  const s = m && rec.comparison.stats.find((x) => sameFlipMove(x.move, m));
  if (!s) throw new Error(`기록에 그 보기가 없다: ${option}`);
  return s.mean;
}

/** 정답(보기 0번)과 그 보기의 평균 차이 */
export const flipGapOf = (rec: RecordedFlip, option: number) =>
  flipMeanOf(rec, 0) - flipMeanOf(rec, option);

export const flipQuizFact = {
  hand: (): FlipQuizFact => ({ kind: "flipHand", shown: `${FLIP_HAND}장` }),
  card: (id: string): FlipQuizFact => ({
    kind: "flipCard",
    id,
    shown: cardLabel(id),
  }),
  flipsLeft: (scene: FlipScene): FlipQuizFact => ({
    kind: "flipsLeft",
    scene,
    shown: `${scene.flips}번`,
  }),
  oppHand: (scene: FlipScene): FlipQuizFact => ({
    kind: "flipOppHand",
    scene,
    shown: `${scene.oppHand}장`,
  }),
  gap: (rec: RecordedFlip, problem: number, option: number): FlipQuizFact => ({
    kind: "flipGap",
    problem,
    option,
    shown: meanText(flipGapOf(rec, option)),
  }),
};

export const toldGo = (fact: GoFact) => `**${fact.shown}**`;

/** 점수 글(소수 첫째 자리, 반올림은 `Math.round(x × 10) / 10`) */
export const meanText = (x: number) =>
  `${(Math.round(x * 10) / 10).toFixed(1)}점`;

const rule = (kind: Exclude<GoRuleFact["kind"], "survey">, shown: string) =>
  ({ kind, shown }) as GoRuleFact;

export const goRuleFact = {
  threshold: () => rule("threshold", `${threshold()}점`),
  goBonus: () => rule("goBonus", `${goBonusPer()}점`),
  goDoubleAt: () => rule("goDoubleAt", `${goDoubleAt()}번`),
  goDoubleTimes: () => rule("goDoubleTimes", `${goDoubleTimes()}배`),
  bakDouble: () => rule("bakDouble", `${bakTimes()}배`),
  pibakUnder: () => rule("pibakUnder", `${PIBAK_UNDER}장`),
  piScoreAt: () => rule("piScoreAt", `${piScoreAt()}장`),
  gwangScoreAt: () => rule("gwangScoreAt", `${gwangScoreAt()}장`),
  meongbak: () => rule("meongbak", `${MEONGBAK_ANIMALS}장`),
  cautiousHand: () => rule("cautiousHand", `${CAUTIOUS_HAND}장`),
  near: () => rule("near", `${GO_NEAR}점`),
  shakeNeed: () => rule("shakeNeed", `${shakeCounts().need}장`),
  shakeShown: () => rule("shakeShown", `${shakeCounts().shown}장`),
  shakeTimes: () => rule("shakeTimes", `${shakeTimes()}배`),
  bombTake: () => rule("bombTake", `${bombCounts().take}장`),
  bombSteal: () => rule("bombSteal", `${bombCounts().steal}장`),
  bombFlips: () => rule("bombFlips", `${bombCounts().flips}번`),
  worlds: (n: number) => rule("worlds", `${n}번`),
  minGap: (x: number) => rule("minGap", `${x}점`),
  seTimes: (x: number) => rule("seTimes", `${x}배`),
  survey: (what: SurveyCount, n: number): GoRuleFact => ({
    kind: "survey",
    what,
    shown: `${n}번`,
  }),
  month: (month: number): GoRuleFact => ({
    kind: "month",
    month,
    shown: `${month}월`,
  }),
  ssangpi: (): GoRuleFact => ({
    kind: "ssangpi",
    shown: `${cardOf("11d").piValue}장`,
  }),
};

export const goQuizFact = {
  score: (scene: GoScene, who: 0 | 1): GoQuizFact => ({
    kind: "score",
    scene,
    who,
    shown: `${scoreOf(scene.captured[who])}점`,
  }),
  left: (scene: GoScene): GoQuizFact => ({
    kind: "left",
    scene,
    shown: `${threshold() - scoreOf(scene.captured[OPP])}점`,
  }),
  hand: (scene: GoScene): GoQuizFact => ({
    kind: "hand",
    scene,
    shown: `${scene.hand.length}장`,
  }),
  oppHand: (scene: GoScene): GoQuizFact => ({
    kind: "oppHand",
    scene,
    shown: `${scene.oppHand}장`,
  }),
  goCount: (scene: GoScene): GoQuizFact => ({
    kind: "goCount",
    scene,
    shown: `${scene.goCount}번`,
  }),
  stop: (scene: GoScene): GoQuizFact => ({
    kind: "stop",
    scene,
    shown: `${stopSettlement(scene).deltas[ME] ?? 0}점`,
  }),
  mean: (rec: RecordedGo, problem: number, move: GoMove): GoQuizFact => ({
    kind: "mean",
    problem,
    move,
    shown: meanText(meanOf(rec, move)),
  }),
  gap: (rec: RecordedGo, problem: number): GoQuizFact => ({
    kind: "gap",
    problem,
    shown: meanText(gapOfGo(rec)),
  }),
};

/** 굴려 보기 기록 한 문제(단원이 글에 쓰는 것만) */
export interface RecordedGo {
  answer: GoMove;
  comparison: { stats: { move: GoMove; mean: number }[] };
}

/** 기록에서 그 수의 굴려 보기 평균 */
export function meanOf(rec: RecordedGo, move: GoMove): number {
  const s = rec.comparison.stats.find((x) => x.move === move);
  if (!s) throw new Error(`기록에 그 수가 없다: ${move}`);
  return s.mean;
}

/** 정답과 다른 쪽의 평균 차이 */
export const gapOfGo = (rec: RecordedGo) =>
  meanOf(rec, rec.answer) - meanOf(rec, rec.answer === "go" ? "stop" : "go");
