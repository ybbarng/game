/*
 * 고스톱 「정산」 문제(docs/60-curriculum-gostop.md 4절 ③, G5)의 판정과 글 속 숫자.
 *
 * - 문제 장면(`SettleScene`)은 판 끝 모습이다: 자리마다 먹은 패, 고를 부른 차례, 흔들기·폭탄 횟수, 이어진 나가리 수.
 *   0번 자리(나)가 늘 이긴 사람이다(스톱 또는 총통).
 * - 문제마다 가르치는 개념(`SettleConcept`)을 적는다. 판정 `settleWith`는 「아는 개념 묶음」으로 한 사람이 낼 점수를 센다.
 *   모든 개념을 알면 엔진 정산(`settlementFor`, 총통은 엔진이 판을 나눌 때 하는 정산)과 같은 값을 내고(시험이 본다),
 *   개념 하나를 모르면 그 개념 대신 흔히 하는 셈(고 덤을 빼먹음, 진 사람이 흔든 것도 곱함 등)으로 센다.
 * - 먹은 패 점수(약 점수)는 점수 세기 단원(G3)의 일이라 물음에 알려 주고, 이 단원은 그 뒤 정산만 묻는다.
 * - 글 속 숫자는 손으로 적지 않는다. 근거 항목(`SettleFact`)이 「대상 이름 + 값」으로 채우고 시험이 엔진으로 다시 센다.
 */
import {
  CHONGTONG_POINTS,
  createGostopScenario,
  GOSTOP3_RULES,
  type GostopRules,
  type GostopState,
  GUKJIN,
  MATGO_RULES,
  MEONGBAK_ANIMALS,
  PIBAK_UNDER,
  type ScoreBreakdown,
  type Settlement,
  scoreCaptured,
  settlementFor,
  step,
} from "@game/gostop-engine";
import { cardOf, HWATU_DECK, type Month } from "@game/hwatu";

import { subj, topic } from "@/lib/josa";

import { DEFAULT_GUKJIN } from "../settings";
import { DEFAULT_GUKJIN_LABEL } from "./score-quiz";

/* ───────────────────────── 장면 ───────────────────────── */

/** 판 끝 장면. 0번 자리(나)가 이긴 사람이다 */
export interface SettleScene {
  players: 2 | 3;
  /** 자리마다 먹은 패(총통이면 비어 있다) */
  captured: string[][];
  /** 고를 부른 차례대로 자리(같은 자리가 여러 번이면 그만큼 고) */
  goSeq?: number[];
  /** 자리마다 흔들기 횟수 */
  shakes?: number[];
  /** 자리마다 폭탄 횟수 */
  bombs?: number[];
  /** 앞에서 이어진 나가리 판 수 */
  nagari?: number;
  /** 처음 받은 손패에 이 달 넉 장이 있어 총통으로 이겼다 */
  chongtong?: Month;
}

/** 장면에서 `seat`이 낼 점수를 묻는다. `perPoint`가 있으면 그 점당 값으로 낼 돈을 묻는다 */
export interface SettleAsk {
  scene: SettleScene;
  seat: number;
  perPoint?: number;
}

export const WINNER = 0;
/** 자리 이름: 맞고는 나·상대, 셋이면 나·지우·하준 */
export function seatName(scene: SettleScene, seat: number): string {
  if (seat === WINNER) return "나";
  if (scene.players === 2) return "상대";
  return seat === 1 ? "지우" : "하준";
}
/** 줄 이름 앞에 붙이는 꼴: 내·상대·지우·하준 */
export const seatOwner = (scene: SettleScene, seat: number) =>
  seat === WINNER ? "내" : seatName(scene, seat);

export const goCountOf = (scene: SettleScene, seat: number) =>
  (scene.goSeq ?? []).filter((s) => s === seat).length;
export const shakesOf = (scene: SettleScene, seat: number) =>
  scene.shakes?.[seat] ?? 0;
export const bombsOf = (scene: SettleScene, seat: number) =>
  scene.bombs?.[seat] ?? 0;
export const losersOf = (scene: SettleScene) =>
  Array.from({ length: scene.players }, (_, i) => i).filter(
    (i) => i !== WINNER,
  );

/** 이 단원이 쓰는 규칙: 인원은 장면대로, 국진은 옵션 화면 기본값 */
export const rulesOf = (scene: SettleScene): GostopRules => ({
  ...(scene.players === 2 ? MATGO_RULES : GOSTOP3_RULES),
  gukjin: DEFAULT_GUKJIN,
});

/** 장면에 국진이 있어 설정에 따라 정산이 갈릴 수 있다 */
export const hasGukjin = (scene: SettleScene) =>
  scene.captured.some((c) => c.includes(GUKJIN));

/** 이긴 사람의 먹은 패 점수(엔진, 기본 설정) */
export const winnerScore = (scene: SettleScene): ScoreBreakdown =>
  scoreCaptured(scene.captured[WINNER] ?? [], DEFAULT_GUKJIN);

/* ───────────────────────── 엔진 정산 ───────────────────────── */

/** 총통 장면의 처음 손패: 나는 그 달 넉 장과 다른 카드, 나머지는 덱 차례대로 */
export function chongtongDeal(scene: SettleScene): {
  hands: string[][];
  floor: string[];
  deck: string[];
} {
  const month = scene.chongtong;
  if (month === undefined) throw new Error("총통 장면이 아니다");
  const rules = rulesOf(scene);
  const hand = rules.players === 2 ? 10 : 7;
  const floorSize = rules.players === 2 ? 8 : 6;
  const ids = HWATU_DECK.map((c) => c.id);
  const four = ids.filter((id) => cardOf(id).month === month);
  // 다른 사람이 같은 달 넉 장을 받지 않게, 달을 건너뛰며 나눈다
  const rest = ids
    .filter((id) => cardOf(id).month !== month)
    .map((id, i) => ({ id, key: (i % 4) * 100 + i }))
    .sort((a, b) => a.key - b.key)
    .map((x) => x.id);
  const mine = [...four, ...rest.slice(0, hand - 4)];
  let at = hand - 4;
  const hands = [mine];
  for (let seat = 1; seat < rules.players; seat++) {
    hands.push(rest.slice(at, at + hand));
    at += hand;
  }
  return {
    hands,
    floor: rest.slice(at, at + floorSize),
    deck: rest.slice(at + floorSize),
  };
}

/**
 * 엔진이 낸 판 정산. 스톱은 `settlementFor`, 총통은 엔진이 다음 판을 나누며 하는 정산(멘탈 포커 판처럼 정한 패로 나눔)
 */
export function engineSettlement(scene: SettleScene): Settlement {
  const rules = rulesOf(scene);
  const n = rules.players;
  const empty = Array.from({ length: n }, () => [] as string[]);
  const base: GostopState = createGostopScenario({
    rules,
    hands: empty,
    floor: [],
    deck: [],
    captured: scene.captured.map((c) => [...c]),
  });
  if (scene.chongtong !== undefined) {
    const deal = chongtongDeal(scene);
    let s: GostopState = {
      ...base,
      captured: empty.map(() => []),
      phase: "roundEnd",
      nagari: scene.nagari ?? 0,
      fair: true,
      preset: deal,
    };
    for (let seat = 0; seat < n; seat++) {
      const r = step(s, seat, { type: "continue" });
      if (!r.ok) throw new Error(r.error);
      s = r.state;
    }
    if (s.result?.kind !== "chongtong" || s.result.winner !== WINNER)
      throw new Error("총통 장면인데 엔진이 총통으로 끝내지 않았다");
    return s.result;
  }
  const goSeq = scene.goSeq ?? [];
  const goOrder = Array.from({ length: n }, () => 0);
  goSeq.forEach((seat, i) => {
    goOrder[seat] = i + 1;
  });
  const s: GostopState = {
    ...base,
    goCount: Array.from({ length: n }, (_, i) => goCountOf(scene, i)),
    goOrder,
    lastGoSeat: goSeq.length > 0 ? (goSeq[goSeq.length - 1] as number) : null,
    shakes: Array.from(
      { length: n },
      (_, i) => shakesOf(scene, i) + bombsOf(scene, i),
    ),
    nagari: scene.nagari ?? 0,
  };
  return settlementFor(s, WINNER);
}

/** 엔진이 정한, `seat`이 낼 점수(진 사람은 양수, 내지 않으면 0. 「0 −」은 −0을 내지 않게) */
export const enginePays = (scene: SettleScene, seat: number): number =>
  0 - (engineSettlement(scene).deltas[seat] ?? 0);

/** 엔진으로 센 정답: 낼 점수, 점당 값이 있으면 낼 돈 */
export const engineAnswer = (ask: SettleAsk): number =>
  enginePays(ask.scene, ask.seat) * (ask.perPoint ?? 1);

/* ───────────────────────── 개념과 아는 셈 ───────────────────────── */

/**
 * 문제가 가르치는 개념과, 모르면 하는 셈
 * 고·흔들기·나가리
 * - go-bonus: 고를 부른 횟수만큼 점수를 더한다(모르면: 더하지 않는다)
 * - go-double: 3고부터 두 배씩 곱한다(모르면: 곱하지 않는다)
 * - shake: 흔들기 한 번마다 두 배(모르면: 곱하지 않는다)
 * - bomb: 폭탄도 한 번마다 두 배(모르면: 곱하지 않는다)
 * - shake-winner: 흔들기·폭탄은 이긴 사람 것만 센다(모르면: 진 사람이 한 것도 곱한다)
 * - nagari: 앞 판이 나가리면 두 배(모르면: 곱하지 않는다)
 * - nagari-chain: 나가리가 이어지면 한 판마다 또 두 배(모르면: 몇 판이 이어져도 두 배)
 * - chongtong-nagari: 총통으로 이겨도 나가리 배수가 붙는다(모르면: 총통은 늘 그 점수)
 * 박
 * - pibak: 이긴 사람에게 피 점수가 있고 진 사람 피가 모자라면 두 배(모르면: 곱하지 않는다)
 * - pibak-score: 이긴 사람에게 피 점수가 없으면 피박이 아니다(모르면: 진 사람 피만 본다)
 * - gukjin-loser: 기본 설정에서 진 사람의 국진은 피박을 피하는 쪽(쌍피)으로 센다(모르면: 열끗으로 센다)
 * - gwangbak: 이긴 사람에게 광 점수가 있고 진 사람이 광이 없으면 두 배(모르면: 곱하지 않는다)
 * - gwangbak-score: 이긴 사람에게 광 점수가 없으면 광박이 아니다(모르면: 진 사람 광만 본다)
 * - meongbak: 이긴 사람 열끗이 많으면 두 배(모르면: 곱하지 않는다)
 * - gobak: 고를 부르고 진 사람은 두 배(모르면: 곱하지 않는다)
 * - bak-stack: 박이 겹치면 박마다 두 배(모르면: 박이 몇 개든 두 배)
 * 셋이서·점당 값
 * - dokbak: 셋이 할 때 고를 부르고 진 사람이 진 사람 몫을 모두 낸다(모르면: 저마다 제 몫을 낸다)
 * - dokbak-last: 진 두 사람이 모두 고를 불렀으면 나중에 부른 사람이 낸다(모르면: 먼저 부른 사람이 낸다)
 * - per-point: 돈은 진 사람이 낼 점수(박까지 곱한 점수)에 점당 값을 곱한다(모르면: 박을 곱하기 전 점수에 곱한다)
 */
export type SettleConcept =
  | "go-bonus"
  | "go-double"
  | "shake"
  | "bomb"
  | "shake-winner"
  | "nagari"
  | "nagari-chain"
  | "chongtong-nagari"
  | "pibak"
  | "pibak-score"
  | "gukjin-loser"
  | "gwangbak"
  | "gwangbak-score"
  | "meongbak"
  | "gobak"
  | "bak-stack"
  | "dokbak"
  | "dokbak-last"
  | "per-point";

export const SETTLE_CONCEPTS: readonly SettleConcept[] = [
  "go-bonus",
  "go-double",
  "shake",
  "bomb",
  "shake-winner",
  "nagari",
  "nagari-chain",
  "chongtong-nagari",
  "pibak",
  "pibak-score",
  "gukjin-loser",
  "gwangbak",
  "gwangbak-score",
  "meongbak",
  "gobak",
  "bak-stack",
  "dokbak",
  "dokbak-last",
  "per-point",
];

export type Knows = ReadonlySet<SettleConcept>;
export const FULL: Knows = new Set(SETTLE_CONCEPTS);
export const knowingWithout = (...missing: SettleConcept[]): Knows =>
  new Set(SETTLE_CONCEPTS.filter((c) => !missing.includes(c)));

export type BakName = "pi" | "gwang" | "meong" | "go";
export const BAK_NAME: Record<BakName, string> = {
  pi: "피박",
  gwang: "광박",
  meong: "멍박",
  go: "고박",
};

/** 진 사람 피 장수(쌍피 두 장). 국진을 피박 피하는 쪽으로 세면 국진도 피 두 장 */
export function loserPiCount(cards: readonly string[], gukjinAsPi: boolean) {
  let n = 0;
  for (const id of cards) {
    const c = cardOf(id);
    if (c.kind === "pi") n += c.piValue ?? 1;
    else if (id === GUKJIN && gukjinAsPi) n += 2;
  }
  return n;
}

const nagariMultiplier = (scene: SettleScene, knows: Knows) => {
  const run = scene.nagari ?? 0;
  if (run === 0 || !knows.has("nagari")) return 1;
  return knows.has("nagari-chain") ? 2 ** run : 2;
};

/** 아는 셈으로 센 판 점수(박을 곱하기 전, 진 사람마다 같은 값) */
export function pointsWith(scene: SettleScene, knows: Knows): number {
  if (scene.chongtong !== undefined) {
    const nag = knows.has("chongtong-nagari")
      ? nagariMultiplier(scene, knows)
      : 1;
    return CHONGTONG_POINTS * nag;
  }
  const go = goCountOf(scene, WINNER);
  const bonus = knows.has("go-bonus") ? go : 0;
  const goDouble = go >= 3 && knows.has("go-double") ? 2 ** (go - 2) : 1;
  const seats = knows.has("shake-winner")
    ? [WINNER]
    : Array.from({ length: scene.players }, (_, i) => i);
  let shake = 1;
  for (const seat of seats) {
    if (knows.has("shake")) shake *= 2 ** shakesOf(scene, seat);
    if (knows.has("bomb")) shake *= 2 ** bombsOf(scene, seat);
  }
  return (
    (winnerScore(scene).total + bonus) *
    goDouble *
    shake *
    nagariMultiplier(scene, knows)
  );
}

/** 아는 셈으로 본 진 사람 `seat`의 박 */
export function baksWith(
  scene: SettleScene,
  seat: number,
  knows: Knows,
): BakName[] {
  if (scene.chongtong !== undefined) return [];
  const w = winnerScore(scene);
  const theirs = scene.captured[seat] ?? [];
  const out: BakName[] = [];
  if (
    knows.has("pibak") &&
    (w.pi > 0 || !knows.has("pibak-score")) &&
    loserPiCount(theirs, knows.has("gukjin-loser")) < PIBAK_UNDER
  )
    out.push("pi");
  if (
    knows.has("gwangbak") &&
    (w.gwang > 0 || !knows.has("gwangbak-score")) &&
    !theirs.some((id) => cardOf(id).kind === "gwang")
  )
    out.push("gwang");
  if (knows.has("meongbak") && w.counts.animal >= MEONGBAK_ANIMALS)
    out.push("meong");
  if (knows.has("gobak") && goCountOf(scene, seat) > 0) out.push("go");
  return out;
}

/** 박 배수: 박마다 두 배(모르면 박이 있으면 두 배) */
export const bakMultiplier = (baks: readonly BakName[], knows: Knows) =>
  knows.has("bak-stack") ? 2 ** baks.length : baks.length > 0 ? 2 : 1;

/** 진 사람마다 제 몫(박까지 곱한 점수) */
export const ownShareWith = (scene: SettleScene, seat: number, knows: Knows) =>
  pointsWith(scene, knows) * bakMultiplier(baksWith(scene, seat, knows), knows);

/** 셋이서 독박을 쓰는 사람(아는 셈으로). 없으면 null */
export function payerWith(scene: SettleScene, knows: Knows): number | null {
  if (scene.players !== 3 || !knows.has("dokbak")) return null;
  const goSeq = (scene.goSeq ?? []).filter((s) => s !== WINNER);
  if (goSeq.length === 0) return null;
  return (
    knows.has("dokbak-last") ? goSeq[goSeq.length - 1] : goSeq[0]
  ) as number;
}

/** 아는 셈으로 센, `seat`이 낼 점수 */
export function paysWith(
  scene: SettleScene,
  seat: number,
  knows: Knows,
): number {
  if (seat === WINNER) return 0;
  const payer = payerWith(scene, knows);
  if (payer === null) return ownShareWith(scene, seat, knows);
  if (seat !== payer) return 0;
  return losersOf(scene).reduce((n, s) => n + ownShareWith(scene, s, knows), 0);
}

/** 아는 셈으로 센 답: 낼 점수, 점당 값이 있으면 낼 돈 */
export function settleWith(ask: SettleAsk, knows: Knows): number {
  const pays = paysWith(ask.scene, ask.seat, knows);
  if (ask.perPoint === undefined) return pays;
  // 모르면: 박을 곱하기 전 판 점수에 점당 값을 곱한다
  const base = knows.has("per-point") ? pays : pointsWith(ask.scene, knows);
  return base * ask.perPoint;
}

/* ───────────────────────── 문제 ───────────────────────── */

export interface SettleQuiz {
  concept: SettleConcept;
  ask: SettleAsk;
  /** 보기(점수, 점당 값이 있으면 원) */
  options: readonly number[];
}

/** 판정: 그 앎으로 센 답이 보기와 같은가. 단원 정답과 시험이 함께 쓴다 */
export const settleFits = (
  ask: SettleAsk,
  option: number,
  knows: Knows,
): boolean => settleWith(ask, knows) === option;

export function fittingOptions(quiz: SettleQuiz, knows: Knows): number[] {
  return quiz.options.flatMap((o, i) =>
    settleFits(quiz.ask, o, knows) ? [i] : [],
  );
}

/** 정답 번호: 모든 개념을 아는 셈과 같은 보기가 꼭 하나여야 한다 */
export function settleAnswer(quiz: SettleQuiz): number {
  const fit = fittingOptions(quiz, FULL);
  if (fit.length !== 1)
    throw new Error(
      `정답이 하나가 아니다: ${quiz.concept} ${quiz.options} → ${fit}`,
    );
  return fit[0] as number;
}

/* ───────────────────────── 글 속 숫자 ───────────────────────── */

/** 「1,400원」처럼 세 자리마다 쉼표 */
export function won(n: number): string {
  return `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}원`;
}
export const points = (n: number) => `${n}점`;
export const times = (n: number) => `${n}배`;

/**
 * 규칙 글의 숫자(설명 쪽). 값은 엔진으로 센다
 * - goBonus: `go`고면 더하는 점수 · goDouble: `go`고면 곱하는 배수
 * - shake·bomb: 한 번 할 때 배수 · nagari: 나가리가 `run`판 이어졌을 때 배수
 * - chongtong: 총통 점수 · bak: 박이 `count`개일 때 배수
 * - pibakUnder: 진 사람 피가 이보다 적으면 피박 · meong: 이긴 사람 열끗이 이만큼이면 멍박
 * - piStart·gwangStart: 피·광이 몇 장부터 점수가 생기나 · ssang: 쌍피 한 장 · gukjinPi: 진 사람 국진을 피 몇 장으로
 */
export type RuleFact =
  | { kind: "goBonus"; go: string; shown: string }
  | { kind: "goDouble"; go: string; shown: string }
  | { kind: "shake"; shown: string }
  | { kind: "bomb"; shown: string }
  | { kind: "nagari"; run: string; shown: string }
  | { kind: "chongtong"; shown: string }
  | { kind: "bak"; count: string; shown: string }
  | { kind: "pibakUnder"; shown: string }
  | { kind: "meong"; shown: string }
  | { kind: "piStart"; shown: string }
  | { kind: "gwangStart"; shown: string }
  | { kind: "ssang"; shown: string }
  | { kind: "gukjinPi"; shown: string };

/**
 * 문제 글의 숫자. 값은 장면을 엔진으로 센다
 * - base: 이긴 사람 먹은 패 점수(종류·약마다와 모두)
 * - goCount: 이긴 사람 고 횟수 · did: `seat`의 흔들기·폭탄 횟수 · nagariRun: 이어진 나가리 판 수
 * - perPoint: 점당 값 · count: `seat` 먹은 패의 피(진 사람 셈)·열끗·광 장수
 * - share: 진 사람 `seat`의 제 몫 셈(판 점수 × 배수 × 박) · sum: 독박 셈 · none: 독박을 남이 써 내지 않음
 * - money: 낼 점수 × 점당 값
 */
export interface CalcFactor {
  name: string;
  shown: string;
}
export type QuizFact =
  | {
      kind: "base";
      scene: SettleScene;
      parts: CalcFactor[];
      shown: string;
    }
  | { kind: "goCount"; scene: SettleScene; shown: string }
  | {
      kind: "did";
      scene: SettleScene;
      seat: number;
      what: "shake" | "bomb";
      shown: string;
    }
  | { kind: "nagariRun"; scene: SettleScene; shown: string }
  | { kind: "perPoint"; ask: SettleAsk; shown: string }
  | {
      kind: "count";
      scene: SettleScene;
      seat: number;
      part: "pi" | "animal" | "gwang";
      shown: string;
    }
  | {
      kind: "share";
      scene: SettleScene;
      seat: number;
      base: string;
      bonus?: string;
      factors: CalcFactor[];
      shown: string;
      /** 독박 셈 안의 몫이면 그 사람 이름을 앞에 붙인다 */
      named?: boolean;
    }
  | {
      kind: "sum";
      scene: SettleScene;
      payer: number;
      parts: CalcFactor[];
      shown: string;
    }
  | { kind: "none"; scene: SettleScene; seat: number; shown: string }
  | {
      kind: "money";
      ask: SettleAsk;
      pays: string;
      perPoint: string;
      shown: string;
    };

export type SettleFact = RuleFact | QuizFact;

const YAK_PART_NAME = {
  gwang: "광",
  animal: "열끗",
  ribbon: "띠",
  pi: "피",
  godori: "고도리",
  hongdan: "홍단",
  cheongdan: "청단",
  chodan: "초단",
} as const;
const BREAKDOWN_PARTS = Object.keys(
  YAK_PART_NAME,
) as (keyof typeof YAK_PART_NAME)[];

const COUNT_NAME = { pi: "피", animal: "열끗", gwang: "광" } as const;

/** 곱셈 글: 「(먹은 패 **7점** + 고 덤 **2점**) × 흔들기 **2배** = **28점**」 */
function shareText(f: Extract<QuizFact, { kind: "share" }>): string {
  const who = f.named ? `${seatName(f.scene, f.seat)} 몫은 ` : "";
  if (f.scene.chongtong !== undefined) {
    const parts = [`총통 **${f.base}**`, ...f.factors.map(factorText)];
    return `${who}${parts.join(" × ")} = **${f.shown}**`;
  }
  // 곱할 배수가 없으면 괄호 없이 더하기만
  const head = !f.bonus
    ? `먹은 패 **${f.base}**`
    : f.factors.length > 0
      ? `(먹은 패 **${f.base}** + 고 덤 **${f.bonus}**)`
      : `먹은 패 **${f.base}** + 고 덤 **${f.bonus}**`;
  if (f.factors.length === 0 && !f.bonus)
    return `${who}먹은 패 점수 그대로 **${f.shown}**`;
  return `${who}${[head, ...f.factors.map(factorText)].join(" × ")} = **${f.shown}**`;
}
const factorText = (f: CalcFactor) => `${f.name} **${f.shown}**`;

/** 근거 항목을 글에 넣는 꼴: 대상 이름 + 값 */
export function toldSettle(fact: SettleFact): string {
  switch (fact.kind) {
    case "goBonus":
      return `**${fact.go}**면 **${fact.shown}**`;
    case "goDouble":
      return `**${fact.go}**면 **${fact.shown}**`;
    case "shake":
      return `흔들 때마다 **${fact.shown}**`;
    case "bomb":
      return `폭탄 한 번마다 **${fact.shown}**`;
    case "nagari":
      // 「나가리가 **1번** 나면 **2배**」, 「나가리가 **2번** 잇달아 나면 **4배**」
      return `나가리가 **${fact.run}** ${fact.run === "1번" ? "" : "잇달아 "}나면 **${fact.shown}**`;
    case "chongtong":
      return `총통은 **${fact.shown}**`;
    case "bak":
      return `박이 **${fact.count}**면 **${fact.shown}**`;
    case "pibakUnder":
      return `진 사람 피가 **${fact.shown}**`;
    case "meong":
      return `이긴 사람 열끗이 **${fact.shown}**`;
    case "piStart":
      return `피는 **${fact.shown}**부터 점수가 생겨요`;
    case "gwangStart":
      return `광은 **${fact.shown}**부터 점수가 생겨요`;
    case "ssang":
      return `쌍피 한 장은 피 **${fact.shown}**`;
    case "gukjinPi":
      return `진 사람의 국진은 피 **${fact.shown}**`;
    case "base":
      return `${fact.parts.map(factorText).join(", ")}, 모두 **${fact.shown}**`;
    case "goCount":
      return `**${fact.shown}**`;
    case "did":
      return `${fact.what === "shake" ? "흔들기를" : "폭탄을"} **${fact.shown}**`;
    case "nagariRun":
      return `나가리가 **${fact.shown}**`;
    case "perPoint":
      return `점당 **${fact.shown}**`;
    case "count": {
      const owner = seatOwner(fact.scene, fact.seat);
      return `${owner} ${topic(COUNT_NAME[fact.part])} **${fact.shown}**`;
    }
    case "share":
      return shareText(fact);
    case "sum":
      return `${fact.parts.map(factorText).join(" + ")} = **${fact.shown}**`;
    case "none":
      return `${topic(seatName(fact.scene, fact.seat))} **${fact.shown}**`;
    case "money":
      return `낼 점수 **${fact.pays}** × 점당 **${fact.perPoint}** = **${fact.shown}**`;
  }
}

/* ---------- 규칙 글의 값(엔진으로 센다) ---------- */

/** 규칙 숫자를 엔진에 물어볼 맞고 장면: 이긴 사람은 비광 없는 광 넉 장(4점), 진 사람은 광 하나와 피 여섯 장 */
const PROBE: SettleScene = {
  players: 2,
  captured: [
    ["01g", "03g", "08g", "11g"],
    ["12g", "04p", "04q", "05p", "05q", "06p", "06q"],
  ],
};
const probe = (patch: Partial<SettleScene>) =>
  engineSettlement({ ...PROBE, ...patch });

/** 피·광 카드(쌍피·비광 빼고)를 한 장씩 더해 처음 점수가 나는 장수 */
function startOf(part: "pi" | "gwang"): number {
  const all = HWATU_DECK.filter(
    (c) => c.kind === part && c.piValue !== 2 && c.id !== "12g",
  ).map((c) => c.id);
  const n = all.findIndex(
    (_, i) => scoreCaptured(all.slice(0, i + 1), DEFAULT_GUKJIN)[part] > 0,
  );
  return n + 1;
}

export const ruleFact = {
  goBonus: (go: number): RuleFact => ({
    kind: "goBonus",
    go: `${go}고`,
    shown: points(probe({ goSeq: Array(go).fill(WINNER) }).goBonus),
  }),
  goDouble: (go: number): RuleFact => ({
    kind: "goDouble",
    go: `${go}고`,
    shown: times(probe({ goSeq: Array(go).fill(WINNER) }).goDouble),
  }),
  shake: (): RuleFact => ({
    kind: "shake",
    shown: times(probe({ shakes: [1, 0] }).shakeDouble),
  }),
  bomb: (): RuleFact => ({
    kind: "bomb",
    shown: times(probe({ bombs: [1, 0] }).shakeDouble),
  }),
  nagari: (run: number): RuleFact => ({
    kind: "nagari",
    run: `${run}번`,
    shown: times(probe({ nagari: run }).nagariDouble),
  }),
  chongtong: (): RuleFact => ({
    kind: "chongtong",
    shown: points(
      engineSettlement({ ...PROBE, captured: [[], []], chongtong: 1 }).points,
    ),
  }),
  /** 박 `count`개(고박 → 고박·광박 → …)일 때 진 사람 몫 ÷ 판 점수 */
  bak: (count: number): RuleFact => {
    // 진 사람: 고를 불렀다(고박), 광이 없다(광박)
    const loser =
      count >= 2
        ? [
            "04p",
            "04q",
            "05p",
            "05q",
            "06p",
            "06q",
            "02a",
            "04a",
            "08a",
            "01r",
            "02r",
            "03r",
          ]
        : [
            "12g",
            "04p",
            "04q",
            "05p",
            "05q",
            "06p",
            "06q",
            "02a",
            "04a",
            "08a",
            "01r",
            "02r",
            "03r",
          ];
    const s = engineSettlement({
      players: 2,
      captured: [["01g", "03g", "08g", "11g", "05r", "06r", "07r"], loser],
      goSeq: [1],
    });
    return {
      kind: "bak",
      count: `${count}개`,
      shown: times(-(s.deltas[1] ?? 0) / s.points),
    };
  },
  pibakUnder: (): RuleFact => ({
    kind: "pibakUnder",
    shown: `${PIBAK_UNDER}장`,
  }),
  meong: (): RuleFact => ({ kind: "meong", shown: `${MEONGBAK_ANIMALS}장` }),
  piStart: (): RuleFact => ({ kind: "piStart", shown: `${startOf("pi")}장` }),
  gwangStart: (): RuleFact => ({
    kind: "gwangStart",
    shown: `${startOf("gwang")}장`,
  }),
  ssang: (): RuleFact => ({
    kind: "ssang",
    shown: `${loserPiCount(["12d"], false)}장`,
  }),
  gukjinPi: (): RuleFact => ({
    kind: "gukjinPi",
    shown: `${loserPiCount([GUKJIN], true)}장`,
  }),
};

/* ---------- 문제 글의 값(엔진으로 센다) ---------- */

/** 엔진 정산을 배수 이름마다 나눈 것(흔들기·폭탄은 장면의 횟수로 나눠 보이고, 곱은 엔진 값과 같다) */
function shareFactors(scene: SettleScene, seat: number): CalcFactor[] {
  const s = engineSettlement(scene);
  const out: CalcFactor[] = [];
  if (scene.chongtong === undefined) {
    if (s.goDouble > 1) out.push({ name: "고 배수", shown: times(s.goDouble) });
    const shakes = shakesOf(scene, WINNER);
    const bombs = bombsOf(scene, WINNER);
    if (2 ** (shakes + bombs) !== s.shakeDouble)
      throw new Error("흔들기·폭탄 배수가 엔진과 다르다");
    if (shakes > 0) out.push({ name: "흔들기", shown: times(2 ** shakes) });
    if (bombs > 0) out.push({ name: "폭탄", shown: times(2 ** bombs) });
  }
  if (s.nagariDouble > 1)
    out.push({ name: "나가리", shown: times(s.nagariDouble) });
  for (const bak of s.baks[seat] ?? [])
    out.push({ name: BAK_NAME[bak], shown: times(2) });
  return out;
}

/** 진 사람 `seat`의 제 몫(엔진: 판 점수 × 박 배수) */
function ownShare(scene: SettleScene, seat: number): number {
  const s = engineSettlement(scene);
  return s.points * 2 ** (s.baks[seat]?.length ?? 0);
}

export const quizFact = {
  base: (scene: SettleScene): QuizFact => {
    const b = winnerScore(scene);
    return {
      kind: "base",
      scene,
      parts: BREAKDOWN_PARTS.filter((p) => b[p] > 0).map((p) => ({
        name: YAK_PART_NAME[p],
        shown: points(b[p]),
      })),
      shown: points(b.total),
    };
  },
  goCount: (scene: SettleScene): QuizFact => ({
    kind: "goCount",
    scene,
    shown: `${engineSettlement(scene).goCount}고`,
  }),
  did: (
    scene: SettleScene,
    seat: number,
    what: "shake" | "bomb",
  ): QuizFact => ({
    kind: "did",
    scene,
    seat,
    what,
    shown: `${what === "shake" ? shakesOf(scene, seat) : bombsOf(scene, seat)}번`,
  }),
  nagariRun: (scene: SettleScene): QuizFact => ({
    kind: "nagariRun",
    scene,
    shown: `${Math.log2(engineSettlement(scene).nagariDouble)}번`,
  }),
  perPoint: (ask: SettleAsk): QuizFact => ({
    kind: "perPoint",
    ask,
    shown: won(ask.perPoint ?? 0),
  }),
  count: (
    scene: SettleScene,
    seat: number,
    part: "pi" | "animal" | "gwang",
  ): QuizFact => {
    const cards = scene.captured[seat] ?? [];
    const n =
      part === "pi"
        ? seat === WINNER
          ? scoreCaptured(cards, DEFAULT_GUKJIN).counts.pi
          : loserPiCount(cards, DEFAULT_GUKJIN === "best")
        : scoreCaptured(cards, DEFAULT_GUKJIN).counts[part];
    return { kind: "count", scene, seat, part, shown: `${n}장` };
  },
  share: (scene: SettleScene, seat: number, named = false): QuizFact => {
    const s = engineSettlement(scene);
    return {
      kind: "share",
      scene,
      seat,
      base: points(
        scene.chongtong !== undefined
          ? CHONGTONG_POINTS
          : (s.breakdown?.total ?? 0),
      ),
      ...(s.goBonus > 0 ? { bonus: points(s.goBonus) } : {}),
      factors: shareFactors(scene, seat),
      shown: points(ownShare(scene, seat)),
      ...(named ? { named } : {}),
    };
  },
  sum: (scene: SettleScene): QuizFact => {
    const s = engineSettlement(scene);
    if (s.payer === null) throw new Error("독박 장면이 아니다");
    return {
      kind: "sum",
      scene,
      payer: s.payer,
      parts: losersOf(scene).map((seat) => ({
        name: `${seatName(scene, seat)} 몫`,
        shown: points(ownShare(scene, seat)),
      })),
      shown: points(-(s.deltas[s.payer] ?? 0)),
    };
  },
  none: (scene: SettleScene, seat: number): QuizFact => ({
    kind: "none",
    scene,
    seat,
    shown: points(enginePays(scene, seat)),
  }),
  money: (ask: SettleAsk): QuizFact => ({
    kind: "money",
    ask,
    pays: points(enginePays(ask.scene, ask.seat)),
    perPoint: won(ask.perPoint ?? 0),
    shown: won(engineAnswer(ask)),
  }),
};

/** 「지우가」·「내가」 */
export const seatSubj = (scene: SettleScene, seat: number) =>
  subj(seatName(scene, seat));

export { DEFAULT_GUKJIN_LABEL };
