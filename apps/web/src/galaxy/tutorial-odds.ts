/*
 * 은하 한 바퀴 배우기 초급 「주사위 합」과 중급 「어디에 많이 멈추나」(docs/60-curriculum-galaxy.md 2절, 3절 다음 차례).
 *
 * 정답은 손으로 쓰지 않는다. 주사위 합은 두 주사위 눈 36가지를 세고, 「이번 차례 안」 확률과 칸마다 멈추는 평균은
 * 엔진 규칙(더블·세 번째 더블·혜성·공문 이동)을 따라가는 `@game/galaxy-ai` `hitChance`·`landingRate`로 정한다.
 * 퀴즈 정답·보기와 시험(`tutorial-odds.test.ts`)이 같은 판정 함수(`judgeSums`·`judgeWhere`)를 쓴다.
 * 문제마다 가르치는 개념(`concept`)이 있고, 그 개념만 모르는 풀이(`*_CONCEPT_VARIANT`)로 셈하면 답이 달라진다.
 * 글 속 숫자는 모두 사실(`OddsFact`)이 「대상 이름 + 값」으로 채운다.
 */
import { hitChance, landingRate } from "@game/galaxy-ai";
import {
  ASTEROID,
  BASE,
  COMET,
  NUMBERS,
  OBSERVATORY,
  rentOf,
} from "@game/galaxy-engine";

import { copula, obj, ra, ro, subj, topic, wa } from "@/lib/josa";
import { lazyLesson, once } from "@/tutorial/lazy-lesson";

import { money } from "./format";
import type { GalaxyLesson } from "./tutorial";
import {
  type BoardScene,
  boardStar,
  mine,
  sceneFacts,
  squareOfStar,
  TUTORIAL_BOARD,
} from "./tutorial-scene";

type Step = GalaxyLesson["steps"][number];
type Quiz = Extract<Step, { kind: "quiz" }>;
type Explain = Extract<Step, { kind: "explain" }>;

/** 주사위 한 개의 눈 수 */
export const FACES = 6;
/** 두 주사위 눈이 나오는 길 */
export const OUTCOMES = FACES * FACES;
/** 멈추는 평균을 글에 보이는 소수 자리 수 */
export const RATE_DIGITS = 3;
/** 「거의 같아요」를 가르는 차이(천분율, 작은 쪽 기준) */
export const SAME_PERMILLE = 200;

/** 합이 `sum`이 되는 길(첫째·둘째 주사위 눈의 차례가 다르면 다른 길) */
export const waysOf = (sum: number) =>
  sum < 2 || sum > 2 * FACES ? 0 : FACES - Math.abs(sum - (FACES + 1));

/** 합이 `sum`이 되는 두 눈(첫째, 둘째) */
export const pairsOf = (sum: number): [number, number][] =>
  Array.from({ length: FACES }, (_, i) => i + 1)
    .filter((a) => sum - a >= 1 && sum - a <= FACES)
    .map((a) => [a, sum - a]);

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
/** 기약 분수 */
export const reduce = (n: number, d: number): [number, number] => {
  const g = gcd(n, d);
  return [n / g, d / g];
};

/* ───────────── 사실: 글 속 숫자 ───────────── */

export type OddsFactKind =
  /** 두 주사위 눈이 나오는 길(values: 눈 수, 길) */
  | "outcomes"
  /** 합(values: 합) */
  | "sum"
  /** 합이 되는 길의 수(values: 합, 길) */
  | "ways"
  /** 합이 되는 두 눈(values: 합) */
  | "pairs"
  /** 합 2부터 12까지 길의 수(values: 길 11개) */
  | "table"
  /** 몇 칸 앞(values: 칸 수) */
  | "ahead"
  /** 분수(values: 분자, 분모) */
  | "fraction"
  /** 분수를 줄인 값(values: 분자, 분모, 줄인 분자, 줄인 분모) */
  | "reduced"
  /** 더블이 되는 길(values: 길) */
  | "doubles"
  /** 더블이 세 번 연달아(values: 분모, 세 번 곱한 분모) */
  | "triple"
  /** 확률을 퍼센트로(values: 천분율 × 10, 소수 한 자리) */
  | "percent"
  /** 칸에 멈추는 평균(target 칸 번호, values: 평균 × 1000) */
  | "rate"
  /** 별 칸 멈추는 평균의 가장 작은·큰 값(values: × 1000) */
  | "rateRange"
  /** 더 많은 몫(values: 퍼센트) */
  | "more"
  /** 「거의 같아요」 가름(values: 퍼센트) */
  | "same"
  /** 1단 이용료(target 별 id, values: 이용료, 별 값, 천분율) */
  | "rent"
  /** 한 사람이 한 차례에 내는 이용료 평균(target 별 id, values: 이용료, 평균 × 1000, 곱 × 1000) */
  | "income"
  /** 이용료 반올림 단위(values: 단위) */
  | "rounding"
  /** 1단 이용료 배수(values: 천분율) */
  | "rule"
  /** 별 값(target 별 id, values: 값) */
  | "value"
  /** 칸에 멈추는 평균, 이름 없이(target 칸 번호, values: 평균 × 1000) */
  | "rateShort"
  /** 칸 이름과 멈추는 평균(target 칸 번호, values: 평균 × 1000) */
  | "rateName"
  /** 두 주사위 눈이 나오는 모든 경우의 수(values: 수) */
  | "total";

export interface OddsFact {
  kind: OddsFactKind;
  /** 별 id, 칸 번호(글자), 또는 판 전체("") */
  target: string;
  values: number[];
  text: string;
}

const CORNER_NAMES: Readonly<Record<number, string>> = {
  [BASE]: "우주국",
  [ASTEROID]: "소행성대",
  [OBSERVATORY]: "관측지",
  [COMET]: "혜성",
};

/** 칸 이름(별이면 별 이름, 모퉁이는 칸 이름) */
export function squareName(square: number): string {
  const corner = CORNER_NAMES[square];
  if (corner) return corner;
  const star = TUTORIAL_BOARD.squares[square]?.star;
  if (!star) throw new Error(`이름 없는 칸 ${square}`);
  return star.star.ko;
}

const thousandth = (x: number) => (x / 1000).toFixed(RATE_DIGITS);
const fraction = (n: number, d: number) => `${n}/${d}`;
const pairWord = ([a, b]: [number, number]) => `${wa(String(a))} ${b}`;

/** 사실의 글 조각(대상 이름 + 값). 시험도 이 함수로 다시 만든 조각과 견준다 */
export function oddsFactText(
  kind: OddsFactKind,
  target: string,
  values: readonly number[],
): string {
  const [a = 0, b = 0, c = 0, d = 0] = values;
  switch (kind) {
    case "outcomes":
      return `${a} × ${a} = ${b}가지`;
    case "sum":
      return `합 ${a}`;
    case "ways":
      return `${subj(`합 ${a}`)} 되는 경우는 ${b}가지`;
    case "pairs":
      return pairsOf(a).map(pairWord).join(", ");
    case "table":
      return values.join("·");
    case "ahead":
      return `${a}칸 앞`;
    case "fraction":
      return fraction(a, b);
    case "reduced":
      return `${fraction(a, b)} = ${fraction(c, d)}`;
    case "doubles":
      return `1과 1부터 6과 6까지 ${a}가지`;
    case "triple":
      return `${Array.from({ length: 3 }, () => fraction(1, a)).join(" × ")} = ${fraction(1, b)}`;
    case "percent":
      return `약 ${(a / 10).toFixed(1)}%`;
    case "rate":
      return `${squareName(Number(target))}에 멈추는 평균은 ${thousandth(a)}번`;
    case "rateRange":
      return `한 차례에 ${thousandth(a)}~${thousandth(b)}번`;
    case "more":
      return `약 ${a}% 더`;
    case "same":
      return `${a}%`;
    case "rent":
      return `${boardStar(target).star.ko} 1단 이용료는 ${money(b)}의 ${c / 10}%인 ${obj(money((b * c) / 1000))} 10 단위로 반올림한 ${money(a)}`;
    case "income":
      return `${boardStar(target).star.ko} ${money(a)} × ${thousandth(b)} = ${money(c / 1000)}`;
    case "rounding":
      return `${a} 단위`;
    case "rule":
      return `별 값의 ${a / 10}%`;
    case "value":
      return `별 값 ${money(a)}`;
    case "rateShort":
      return `멈추는 평균 ${thousandth(a)}번`;
    case "rateName":
      return `${squareName(Number(target))} ${thousandth(a)}번`;
    case "total":
      return String(a);
  }
}

class Facts {
  readonly list: OddsFact[] = [];
  add(kind: OddsFactKind, target: string, ...values: number[]): string {
    const text = oddsFactText(kind, target, values);
    this.list.push({ kind, target, values, text });
    return text;
  }
}

/* ───────────── 「주사위 합」 판정 ───────────── */

/** 「주사위 합」 개념 하나만 모르는 풀이 */
export type SumsVariant =
  /** 합 2~12가 모두 같은 확률이라고 본다(길을 세지 않는다) */
  | "uniform"
  /** 눈의 차례를 가리지 않고 센다(1과 6, 6과 1을 한 길로) */
  | "unordered"
  /** 더블을 한 가지(정해 둔 같은 눈)로 본다 */
  | "oneDouble"
  /** 연달아 일어날 확률을 곱하지 않고 더한다 */
  | "added"
  /** 세 번 연달아도 한 번과 같다고 본다 */
  | "once"
  /** 더블이어도 한 번 더 굴리지 않는다고 본다 */
  | "noAgain";

/** 눈 차례를 가리지 않는 두 눈 묶음(21가지) */
const UNORDERED = (FACES * (FACES + 1)) / 2;

/** 합이 되는 길(풀이에 따라) */
function waysUnder(sum: number, variant?: SumsVariant): number {
  if (variant === "uniform") return 1;
  if (variant === "unordered")
    return pairsOf(sum).filter(([a, b]) => a <= b).length;
  return waysOf(sum);
}
/** 합이 나올 확률(풀이에 따라) */
function sumChance(sum: number, variant?: SumsVariant): number {
  if (variant === "uniform") return 1 / (2 * FACES - 1);
  if (variant === "unordered") return waysUnder(sum, variant) / UNORDERED;
  return waysOf(sum) / OUTCOMES;
}
/** 더블 확률(풀이에 따라) */
function doubleChance(variant?: SumsVariant): number {
  if (variant === "oneDouble") return 1 / OUTCOMES;
  if (variant === "unordered") return FACES / UNORDERED;
  return FACES / OUTCOMES;
}

export type SumsAsk =
  /** 합이 되는 길은 몇 가지 */
  | { kind: "ways"; sum: number }
  /** 내 우주선에서 몇 칸 앞 두 별 가운데 다음 굴림 한 번으로 멈출 확률이 큰 별 */
  | { kind: "compare"; from: number; near: number; far: number }
  /** 더블 확률 */
  | { kind: "double" }
  /** 더블 세 번 연달아 */
  | { kind: "triple" }
  /** 이번 차례 안에 그 칸에 한 번이라도 멈출 확률 */
  | { kind: "turn"; from: number; to: number };

/** 「같아요」 보기 */
export const SAME_OPTION = "같아요";

const distance = (from: number, to: number) =>
  (to - from + TUTORIAL_BOARD.squares.length) % TUTORIAL_BOARD.squares.length;

/** 보기 하나의 값(셈 문제) 또는 고른 차례(견주는 문제: 0 가까운 별, 1 먼 별, 2 같아요) */
export function sumsValue(ask: SumsAsk, variant?: SumsVariant): number {
  switch (ask.kind) {
    case "ways":
      return waysUnder(ask.sum, variant);
    case "compare": {
      const near = sumChance(distance(ask.from, ask.near), variant);
      const far = sumChance(distance(ask.from, ask.far), variant);
      return near > far ? 0 : far > near ? 1 : 2;
    }
    case "double":
      return doubleChance(variant);
    case "triple": {
      const d = doubleChance();
      if (variant === "added") return 3 * d;
      if (variant === "once") return d;
      return d ** 3;
    }
    case "turn":
      return hitChance(
        TUTORIAL_BOARD,
        ask.from,
        ask.to,
        variant === "noAgain" ? { allowAgain: false } : {},
      );
  }
}

/** 판정: 보기 값과 정답 차례(풀이를 주면 그 풀이가 고를 차례) */
export function judgeSums(
  ask: SumsAsk,
  wrong: readonly SumsVariant[],
  variant?: SumsVariant,
): { answer: number; values: number[] } {
  if (ask.kind === "compare") {
    const answer = sumsValue(ask, variant);
    return { answer, values: [0, 1, 2] };
  }
  const values = [
    ...new Set([sumsValue(ask), ...wrong.map((w) => sumsValue(ask, w))]),
  ].sort((a, b) => a - b);
  return { answer: values.indexOf(sumsValue(ask, variant)), values };
}

/* ───────────── 「어디에 많이 멈추나」 판정 ───────────── */

/** 「어디에 많이 멈추나」 개념 하나만 모르는 풀이 */
export type WhereVariant =
  /** 모든 칸에 똑같이 멈춘다고 본다 */
  | "uniform"
  /** 「궤도 이탈」이 소행성대로 보낸다는 것을 모른다 */
  | "noOrbitCard"
  /** 세 번째 더블이 소행성대로 보낸다는 것을 모른다(어느 문제의 개념도 아니다: 빼도 답이 그대로인지 시험이 본다) */
  | "noTripleJail"
  /** 「관측지 초청」이 관측지로 보낸다는 것을 모른다 */
  | "noInvite"
  /** 「혜성 꼬리」가 혜성으로 보낸다는 것을 모른다 */
  | "noCometCard"
  /** 우주국에서 첫 굴림 한 번으로 멈출 확률로 견준다 */
  | "firstRoll"
  /** 이용료는 보지 않고 멈추는 평균만 견준다 */
  | "rateOnly";

const rounded = (rate: readonly number[]) =>
  rate.map((r) => Math.round(r * 10 ** RATE_DIGITS));

/** 칸마다 멈추는 평균 × 1000(글에 보이는 소수 셋째 자리, 풀이에 따라) */
export function ratesUnder(variant?: WhereVariant): readonly number[] {
  switch (variant) {
    case "uniform":
      return TUTORIAL_BOARD.squares.map(() => 1);
    case "noOrbitCard":
      return rounded(landingRate(TUTORIAL_BOARD, { ignoreCards: [11] }));
    case "noTripleJail":
      return rounded(landingRate(TUTORIAL_BOARD, { tripleJail: false }));
    case "noInvite":
      return rounded(landingRate(TUTORIAL_BOARD, { ignoreCards: [13] }));
    case "noCometCard":
      return rounded(landingRate(TUTORIAL_BOARD, { ignoreCards: [15] }));
    case "firstRoll":
      return TUTORIAL_BOARD.squares.map((_, sq) => waysOf(distance(BASE, sq)));
    default:
      return whereRate();
  }
}

/** 판 전체 멈추는 평균 × 1000(엔진 규칙, 글에 보이는 값) */
export const whereRate = once((): readonly number[] =>
  rounded(landingRate(TUTORIAL_BOARD)),
);

export type WhereAsk =
  /** 두 칸 가운데 20% 넘게 더 자주 멈추는 칸 */
  | { kind: "rate"; a: number; b: number }
  /** 두 별 가운데 한 사람이 한 차례에 내는 1단 이용료 평균이 20% 넘게 큰 별 */
  | { kind: "income"; a: string; b: string };

/** 「이용료 평균」 문제 장면: 두 별 모두 내 별(별자리가 달라 1단 이용료) */
const incomeScene = (a: string, b: string): BoardScene => ({
  kind: "board",
  round: 6,
  stars: mine(a, b),
  marked: [squareOfStar(a), squareOfStar(b)],
});

/** 1단 이용료(엔진 `rentOf`) */
export const singleRent = (star: string, scene: BoardScene) =>
  rentOf(sceneFacts(scene), squareOfStar(star));

/** 두 값 가운데 20% 넘게 큰 쪽(0 앞, 1 뒤), 아니면 2 */
export function bigger(x: number, y: number): number {
  const lo = Math.min(x, y);
  const hi = Math.max(x, y);
  if ((hi - lo) * 1000 <= SAME_PERMILLE * lo) return 2;
  return x > y ? 0 : 1;
}

/** 견주는 두 값(풀이에 따라) */
export function whereValues(
  ask: WhereAsk,
  variant?: WhereVariant,
): [number, number] {
  if (ask.kind === "rate") {
    const r = ratesUnder(variant);
    return [r[ask.a] ?? 0, r[ask.b] ?? 0];
  }
  const r = ratesUnder(variant === "rateOnly" ? undefined : variant);
  const scene = incomeScene(ask.a, ask.b);
  const of = (id: string) =>
    (variant === "rateOnly" ? 1 : singleRent(id, scene)) *
    (r[squareOfStar(id)] ?? 0);
  return [of(ask.a), of(ask.b)];
}

/** 판정: 고른 차례(0 앞 칸, 1 뒤 칸, 2 거의 같아요) */
export function judgeWhere(ask: WhereAsk, variant?: WhereVariant): number {
  const [x, y] = whereValues(ask, variant);
  return bigger(x, y);
}

/* ───────────── 문제 ───────────── */

export type SumsConcept =
  /** 눈의 차례가 다르면 다른 길로 센다 */
  | "order"
  /** 합마다 길의 수가 다르다(7이 가장 많다) */
  | "ways"
  /** 더블은 여섯 가지 */
  | "doubles"
  /** 연달아 일어날 확률은 곱한다 */
  | "multiply"
  /** 더블이면 한 번 더 굴린다 */
  | "again";

export const SUMS_CONCEPT_VARIANT: Readonly<Record<SumsConcept, SumsVariant>> =
  {
    order: "unordered",
    ways: "uniform",
    doubles: "oneDouble",
    multiply: "added",
    again: "noAgain",
  };

export type WhereConcept =
  /** 「궤도 이탈」이 소행성대로 */
  | "orbitCard"
  /** 「관측지 초청」이 관측지로 */
  | "invite"
  /** 「혜성 꼬리」가 혜성으로 */
  | "cometCard"
  /** 여러 바퀴 돌면 처음 자리는 잊혀 별 칸끼리 거의 같다 */
  | "longRun"
  /** 별을 고를 때는 빈도보다 값 */
  | "value";

export const WHERE_CONCEPT_VARIANT: Readonly<
  Record<WhereConcept, WhereVariant>
> = {
  orbitCard: "noOrbitCard",
  invite: "noInvite",
  cometCard: "noCometCard",
  longRun: "firstRoll",
  value: "rateOnly",
};

export interface SumsProblem {
  id: string;
  concept: SumsConcept;
  ask: SumsAsk;
  wrong: SumsVariant[];
  quiz: Quiz;
  facts: OddsFact[];
}

export interface WhereProblem {
  id: string;
  concept: WhereConcept;
  ask: WhereAsk;
  quiz: Quiz;
  facts: OddsFact[];
}

/** 확률 보기 글: 1/6 */
function chanceLabel(p: number): string {
  for (const d of [OUTCOMES, UNORDERED, 2 * FACES - 1, 216, 12, 6, 3, 2]) {
    const n = Math.round(p * d);
    if (Math.abs(n / d - p) < 1e-12) return fraction(...reduce(n, d));
  }
  return `약 ${(p * 100).toFixed(1)}%`;
}

const starAt = (sq: number) => squareName(sq);
const permilleOf = (p: number) => Math.round(p * 1000);

function sumsQuestion(f: Facts, ask: SumsAsk): string {
  switch (ask.kind) {
    case "ways":
      return `두 주사위 눈의 ${subj(f.add("sum", "", ask.sum))} 되는 경우는 몇 가지일까요?`;
    case "compare":
      return `내 우주선은 ${starAt(ask.from)}에 있어요. ${f.add("ahead", "", distance(ask.from, ask.near))}에 ${starAt(ask.near)}, ${f.add("ahead", "", distance(ask.from, ask.far))}에 ${subj(starAt(ask.far))} 있어요. 이번 차례 첫 굴림으로 멈출 확률이 더 큰 별은 어느 쪽일까요?`;
    case "double":
      return "주사위 둘을 한 번 굴려 더블이 나올 확률은 얼마일까요?";
    case "triple":
      return "공문 「궤도 이탈」로 차례가 먼저 끝나는 경우는 빼고 주사위만 보면, 한 차례에 더블이 세 번 연달아 나와 소행성대에 걸릴 확률은 얼마일까요?";
    case "turn":
      return `내 우주선은 ${starAt(ask.from)}에 있어요. ${f.add("ahead", "", distance(ask.from, ask.to))}의 ${starAt(ask.to)}에, 더블로 한 번 더 굴리는 것까지 넣어 이번 차례 안에 한 번이라도 멈출 확률은 얼마일까요?`;
  }
}

/** 합의 길 문장 */
const waysSentence = (f: Facts, sum: number) =>
  `${f.add("ways", "", sum, waysOf(sum))}`;

/** 해설: 판정이 쓴 셈만 말한다 */
function sumsExplain(f: Facts, ask: SumsAsk): string {
  switch (ask.kind) {
    case "ways":
      return `${copula(f.add("pairs", "", ask.sum))}. 첫째와 둘째 주사위 눈이 바뀐 것도 다른 경우라 ${copula(waysSentence(f, ask.sum))}.`;
    case "compare": {
      const n = distance(ask.from, ask.near);
      const d = distance(ask.from, ask.far);
      const pick = sumsValue(ask);
      const ways = (k: number) =>
        `${ra(waysSentence(f, k))} ${topic(f.add("ahead", "", k))} ${copula(f.add("fraction", "", waysOf(k), OUTCOMES))}`;
      const verdict =
        pick === 2
          ? "경우의 수가 같아 확률도 같아요."
          : `${subj(starAt(pick === 0 ? ask.near : ask.far))} 더 커요.`;
      return `${ways(n)}. ${ways(d)}. ${verdict}`;
    }
    case "double":
      return `더블이 되는 경우는 ${ra(f.add("doubles", "", FACES))} ${copula(f.add("reduced", "", FACES, OUTCOMES, ...reduce(FACES, OUTCOMES)))}.`;
    case "triple":
      return `연달아 일어날 확률은 곱해요. ${copula(f.add("triple", "", reduce(FACES, OUTCOMES)[1], reduce(FACES, OUTCOMES)[1] ** 3))}.`;
    case "turn": {
      const k = distance(ask.from, ask.to);
      const first = waysOf(k);
      const once = permilleOf(sumsValue(ask, "noAgain"));
      const total = permilleOf(sumsValue(ask));
      return [
        `첫 굴림으로 ${f.add("ahead", "", k)}에 가는 경우는 ${copula(`${f.add("pairs", "", k)}뿐`)}. 첫 굴림만이면 ${copula(`${f.add("fraction", "", first, OUTCOMES)}(${f.add("percent", "", once)})`)}.`,
        `그런데 더블이 나오면 한 번 더 굴려요. 첫 굴림 더블로 선 칸에서 남은 칸만큼 굴려 ${starAt(ask.to)}에 닿는 경우가 ${obj(f.add("percent", "", total - once))} 더해, 이번 차례 안에 멈출 확률은 ${copula(f.add("percent", "", total))}.`,
        "이 자리에서는 혜성 칸이나 공문 이동을 거쳐 닿는 경우는 없어요.",
      ].join(" ");
    }
  }
}

/** 보기 글 */
function sumsOptions(ask: SumsAsk, values: readonly number[]): string[] {
  switch (ask.kind) {
    case "ways":
      return values.map((v) => `${v}가지`);
    case "compare":
      return [starAt(ask.near), starAt(ask.far), SAME_OPTION];
    case "turn":
      return values.map((v) => `약 ${(v * 100).toFixed(1)}%`);
    default:
      return values.map(chanceLabel);
  }
}

interface SumsSpec {
  id: string;
  concept: SumsConcept;
  ask: SumsAsk;
  wrong: SumsVariant[];
}

function sumsScene(ask: SumsAsk): BoardScene | undefined {
  if (ask.kind === "compare")
    return {
      kind: "board",
      round: 6,
      positions: [ask.from, 0],
      marked: [ask.near, ask.far],
    };
  if (ask.kind === "turn")
    return {
      kind: "board",
      round: 6,
      positions: [ask.from, 0],
      marked: [ask.to],
    };
  return undefined;
}

function sumsProblem(spec: SumsSpec): SumsProblem {
  const f = new Facts();
  const question = sumsQuestion(f, spec.ask);
  const { answer, values } = judgeSums(spec.ask, spec.wrong);
  const explain = sumsExplain(f, spec.ask);
  const scene = sumsScene(spec.ask);
  return {
    id: spec.id,
    concept: spec.concept,
    ask: spec.ask,
    wrong: spec.wrong,
    facts: f.list,
    quiz: {
      kind: "quiz",
      question,
      ...(scene ? { scene } : {}),
      options: sumsOptions(spec.ask, values),
      // 가짓수·확률 보기는 판정 값을 작은 것부터 둔 것이라 화면에서 차례를 깨지 않는다
      ordered: spec.ask.kind !== "compare",
      answer,
      explain,
    },
  };
}

const SUMS_SPECS: SumsSpec[] = [
  {
    id: "ways",
    concept: "order",
    ask: { kind: "ways", sum: 7 },
    wrong: ["unordered", "uniform"],
  },
  {
    id: "compare-7",
    concept: "ways",
    ask: {
      kind: "compare",
      from: squareOfStar("Scheat"),
      near: squareOfStar("Izar"),
      far: squareOfStar("Betelgeuse"),
    },
    wrong: [],
  },
  {
    id: "compare-4",
    concept: "ways",
    ask: {
      kind: "compare",
      from: squareOfStar("Rigel"),
      near: squareOfStar("Adhara"),
      far: squareOfStar("Almach"),
    },
    wrong: [],
  },
  {
    id: "compare-8",
    concept: "ways",
    ask: {
      kind: "compare",
      from: squareOfStar("Muphrid"),
      near: squareOfStar("Sulafat"),
      far: squareOfStar("Tarazed"),
    },
    wrong: [],
  },
  {
    id: "compare-5",
    concept: "ways",
    ask: {
      kind: "compare",
      from: BASE,
      near: squareOfStar("Izar"),
      far: squareOfStar("Rigel"),
    },
    wrong: [],
  },
  {
    id: "double",
    concept: "doubles",
    ask: { kind: "double" },
    wrong: ["oneDouble", "unordered"],
  },
  {
    id: "triple",
    concept: "multiply",
    ask: { kind: "triple" },
    wrong: ["added", "once"],
  },
  {
    id: "turn",
    concept: "again",
    ask: {
      kind: "turn",
      from: squareOfStar("Betelgeuse"),
      to: squareOfStar("Almach"),
    },
    wrong: ["noAgain"],
  },
];

export const sumsProblems = once((): readonly SumsProblem[] =>
  SUMS_SPECS.map(sumsProblem),
);

/** 「거의 같아요」 보기 */
export const NEAR_SAME_OPTION = "거의 같아요";

const rateFact = (f: Facts, sq: number) =>
  f.add("rate", String(sq), whereRate()[sq] ?? 0);

/** 두 값의 차이(작은 쪽 기준 퍼센트, 반올림) */
export const morePercent = (x: number, y: number) =>
  Math.round((100 * (Math.max(x, y) - Math.min(x, y))) / Math.min(x, y));

/** 판정에서 그 칸이 더 많은 까닭(문제 개념) */
const REASON: Readonly<Record<WhereConcept, string>> = {
  orbitCard: "공문 「궤도 이탈」이 우주선을 소행성대로 보내기 때문이에요.",
  invite: "공문 「관측지 초청」이 우주선을 관측지로 보내기 때문이에요.",
  cometCard: "공문 「혜성 꼬리」가 우주선을 혜성으로 보내기 때문이에요.",
  longRun: "",
  value: "",
};

function whereQuestion(f: Facts, ask: WhereAsk): string {
  const same = f.add("same", "", SAME_PERMILLE / 10);
  const pickSame = obj(`「${NEAR_SAME_OPTION}」`);
  if (ask.kind === "rate") {
    // 모퉁이와 견주는 별은 그 별의 멈추는 평균을 보인다(설명 글에는 별 칸 범위만 있다)
    const corner = (sq: number) => sq in CORNER_NAMES;
    const named = (sq: number, other: number) =>
      !corner(sq) && corner(other)
        ? `${squareName(sq)}(${f.add("rateShort", String(sq), whereRate()[sq] ?? 0)})`
        : squareName(sq);
    return `${wa(named(ask.a, ask.b))} ${named(ask.b, ask.a)} 가운데, 한 사람이 한 차례에 작은 쪽보다 ${same} 넘게 더 자주 멈추는 칸은 어디일까요? 차이가 ${same} 안쪽이면 ${pickSame} 골라요.`;
  }
  const sa = squareOfStar(ask.a);
  const sb = squareOfStar(ask.b);
  const star = (id: string, sq: number) =>
    `${boardStar(id).star.ko}(${f.add("value", id, boardStar(id).value)}, ${f.add("rateShort", String(sq), whereRate()[sq] ?? 0)})`;
  return `내 별 ${wa(star(ask.a, sa))} ${star(ask.b, sb)} 가운데, 상대 한 사람이 한 차례에 내게 내는 1단 이용료의 평균이 작은 쪽보다 ${same} 넘게 큰 별은 어느 쪽일까요? 차이가 ${same} 안쪽이면 ${pickSame} 골라요.`;
}

function whereExplain(
  f: Facts,
  ask: WhereAsk,
  concept: WhereConcept,
  scene: BoardScene,
): string {
  const pick = judgeWhere(ask);
  if (ask.kind === "rate") {
    const [x, y] = whereValues(ask);
    const lines = [
      `${copula(rateFact(f, ask.a))}. ${copula(rateFact(f, ask.b))}.`,
    ];
    if (pick === 2) {
      lines.push(
        `차이가 ${f.add("same", "", SAME_PERMILLE / 10)} 안쪽이라 거의 같아요.`,
      );
      if (concept === "longRun") {
        const first = (sq: number) => {
          const k = distance(BASE, sq);
          return `${f.add("ahead", "", k)} ${topic(squareName(sq))} ${f.add("fraction", "", waysOf(k), OUTCOMES)}`;
        };
        lines.push(
          `우주국에서 첫 굴림 한 번만 보면 ${first(ask.a)}, ${ra(first(ask.b))} 크게 달라요. 그런데 판을 여러 바퀴 돌면 처음 어디서 출발했는지는 잊혀, 별 칸끼리는 거의 같아져요.`,
        );
      }
    } else {
      const name = squareName(pick === 0 ? ask.a : ask.b);
      lines.push(
        `${subj(name)} ${f.add("more", "", morePercent(x, y))} 멈춰요. ${REASON[concept]}`,
      );
    }
    return lines.join(" ");
  }
  const income = (id: string) => {
    const sq = squareOfStar(id);
    const rent = singleRent(id, scene);
    const rate = whereRate()[sq] ?? 0;
    return f.add("income", id, rent, rate, rent * rate);
  };
  const rentText = (id: string) =>
    f.add(
      "rent",
      id,
      singleRent(id, scene),
      boardStar(id).value,
      NUMBERS.rent.single,
    );
  const [x, y] = whereValues(ask);
  const winner = boardStar(pick === 0 ? ask.a : ask.b).star.ko;
  return [
    `${rentText(ask.a)}, ${copula(rentText(ask.b))}.`,
    `이용료 × 멈추는 평균은 ${income(ask.a)}, ${copula(income(ask.b))}.`,
    `${subj(winner)} ${f.add("more", "", morePercent(x, y))} 커요. 멈추는 평균은 거의 같아도 이용료가 별 값을 따라가기 때문이에요.`,
  ].join(" ");
}

interface WhereSpec {
  id: string;
  concept: WhereConcept;
  ask: WhereAsk;
}

function whereScene(ask: WhereAsk): BoardScene {
  if (ask.kind === "income") return incomeScene(ask.a, ask.b);
  return { kind: "board", marked: [ask.a, ask.b] };
}

function whereOptions(ask: WhereAsk): string[] {
  const names =
    ask.kind === "rate"
      ? [squareName(ask.a), squareName(ask.b)]
      : [boardStar(ask.a).star.ko, boardStar(ask.b).star.ko];
  return [...names, NEAR_SAME_OPTION];
}

function whereProblem(spec: WhereSpec): WhereProblem {
  const f = new Facts();
  const scene = whereScene(spec.ask);
  const question = whereQuestion(f, spec.ask);
  const explain = whereExplain(f, spec.ask, spec.concept, scene);
  return {
    id: spec.id,
    concept: spec.concept,
    ask: spec.ask,
    facts: f.list,
    quiz: {
      kind: "quiz",
      question,
      scene,
      options: whereOptions(spec.ask),
      answer: judgeWhere(spec.ask),
      explain,
    },
  };
}

const WHERE_SPECS: WhereSpec[] = [
  {
    id: "asteroid",
    concept: "orbitCard",
    ask: { kind: "rate", a: ASTEROID, b: squareOfStar("Sirius") },
  },
  {
    id: "observatory",
    concept: "invite",
    ask: { kind: "rate", a: squareOfStar("Regulus"), b: OBSERVATORY },
  },
  {
    id: "comet",
    concept: "cometCard",
    ask: { kind: "rate", a: COMET, b: squareOfStar("Algenib") },
  },
  {
    id: "long-run",
    concept: "longRun",
    ask: {
      kind: "rate",
      a: squareOfStar("Alpheratz"),
      b: squareOfStar("Sheliak"),
    },
  },
  {
    id: "value",
    concept: "value",
    ask: { kind: "income", a: "Markab", b: "Sirius" },
  },
];

export const whereProblems = once((): readonly WhereProblem[] =>
  WHERE_SPECS.map(whereProblem),
);

/* ───────────── 설명 ───────────── */

export interface OddsExplain {
  lesson: "sums" | "where";
  step: Explain;
  facts: OddsFact[];
}

function sumsExplains(): OddsExplain[] {
  const a = new Facts();
  const sums = Array.from({ length: 2 * FACES - 1 }, (_, i) => i + 2);
  const seven = FACES + 1;
  const ways = {
    kind: "explain" as const,
    title: "두 눈의 합",
    body: [
      "판은 칸이 고리로 이어져 있고, 출발 칸은 **우주국**이에요. 그 밖에 살 수 있는 **별** 칸, 우주국이 보내는 지시(**공문**)를 펴는 공문 칸, 모퉁이 칸이 있어요. 주사위 둘을 굴려 나온 눈의 합만큼 앞으로 가요.",
      `두 주사위 눈이 나오는 경우는 ${copula(a.add("outcomes", "", FACES, OUTCOMES))}. 어느 경우든 나올 확률은 같아요. 첫째와 둘째 주사위 눈이 서로 바뀐 것도 다른 경우로 세요.`,
      `${copula(waysSentence(a, seven))}(${a.add("pairs", "", seven)}). 가장 자주 나오는 합이에요.`,
      `${a.add("sum", "", 2)}부터 ${a.add("sum", "", 2 * FACES)}까지 경우의 수는 차례로 ${copula(`${a.add("table", "", ...sums.map(waysOf))}가지`)}.`,
      `그래서 이번 차례 첫 굴림으로 몇 칸 앞 칸에 멈출 확률은 (그 칸 수가 합이 되는 경우의 수) ÷ ${copula(a.add("total", "", OUTCOMES))}. 예를 들어 ${a.add("ahead", "", seven)} 칸이면 ${copula(a.add("reduced", "", waysOf(seven), OUTCOMES, ...reduce(waysOf(seven), OUTCOMES)))}.`,
    ],
  };
  const b = new Facts();
  const [, dd] = reduce(FACES, OUTCOMES);
  const doubles = {
    kind: "explain" as const,
    title: "더블과 한 번 더",
    body: [
      `**더블**(주사위 두 개가 같은 숫자)이 되는 경우는 ${ra(b.add("doubles", "", FACES))} 확률이 ${copula(b.add("reduced", "", FACES, OUTCOMES, ...reduce(FACES, OUTCOMES)))}.`,
      "더블이 나오면 멈춘 칸에서 할 일을 하고 **한 번 더** 굴려요. 한 차례에 더블이 세 번 연달아 나오면 움직이지 않고 판의 모퉁이 칸인 **소행성대**에 걸려요. 걸리면 다음 차례에 별빛(이 게임의 돈)을 내거나 더블이 나와야 바로 나가요.",
      `연달아 일어날 확률은 곱해요. 더블이 세 번 연달아 나올 확률은 ${copula(b.add("triple", "", dd, dd ** 3))}.`,
      "한 번 더 굴리면 그만큼 더 가니, 첫 굴림으로는 닿기 어려운 칸에도 한 차례 안에 멈출 수 있어요.",
      "**혜성** 칸에 멈추면 한 번 더 굴려 더 가요. 공문 칸에 멈추면 공문 한 장을 펴서 따르는데, 다른 칸으로 가라는 공문도 있어요.",
      "「이번 차례 안」에 멈출 확률은 이런 이동을 이 게임 규칙대로 모두 따라가 셈해요. 공문은 어느 장이든 같은 확률로 나온다고 봐요.",
    ],
  };
  return [
    { lesson: "sums", step: ways, facts: a.list },
    { lesson: "sums", step: doubles, facts: b.list },
  ];
}

function whereExplains(): OddsExplain[] {
  const a = new Facts();
  const stars = TUTORIAL_BOARD.squares.flatMap((s) =>
    s.star ? [whereRate()[s.index] ?? 0] : [],
  );
  const lo = Math.min(...stars);
  const hi = Math.max(...stars);
  const corners = {
    kind: "explain" as const,
    title: "모퉁이 셋에 많이 멈춰요",
    body: [
      "판은 칸이 고리로 이어져 있어요. 네 모퉁이 칸은 출발 칸 **우주국**, 소행성대, 관측지, 혜성이고, 그 밖에는 살 수 있는 **별 칸**과, 우주국이 보내는 지시(**공문**)를 펴는 공문 칸이 있어요.",
      "**멈추는 평균**은 한 사람이 한 차례에 그 칸에 멈추는 평균 횟수예요.",
      `주사위 둘의 합은 ${subj(a.add("sum", "", FACES + 1))} 가장 자주 나와서, 우주국에서 출발한 첫 굴림만 보면 ${a.add("ahead", "", FACES + 1)} 칸에 가장 많이 멈춰요. 그런데 판을 여러 바퀴 돌면 처음 어디서 출발했는지는 잊혀, 멈추는 평균은 판 전체에서 고르게 셈한 값이에요.`,
      `별 칸은 ${copula(a.add("rateRange", "", lo, hi))}. 가장 많이 멈추는 별 칸도 가장 적은 별 칸보다 ${a.add("more", "", morePercent(lo, hi))} 멈출 뿐이에요.`,
      `네 모퉁이 가운데 셋은 더 많이 멈춰요. ${a.add("rateName", String(ASTEROID), whereRate()[ASTEROID] ?? 0)}, ${a.add("rateName", String(OBSERVATORY), whereRate()[OBSERVATORY] ?? 0)}, ${copula(a.add("rateName", String(COMET), whereRate()[COMET] ?? 0))}. ${ro(a.add("rateName", String(BASE), whereRate()[BASE] ?? 0))} 별 칸과 비슷해요.`,
      "공문 칸에 멈추면 공문 한 장을 펴서 따라요. 공문 「궤도 이탈」과, 한 차례에 더블(주사위 두 개가 같은 숫자)이 세 번 연달아 나오는 것이 우주선을 소행성대로 보내요. 공문 「관측지 초청」은 관측지로, 공문 「혜성 꼬리」는 혜성으로 보내요.",
      "이 값은 더블, 소행성대, 혜성, 공문 이동을 이 게임 규칙대로 따라가 셈했어요. 공문은 어느 장이든 같은 확률로 나온다고 보고, 소행성대에 걸린 사람은 돈을 내지 않고 주사위를 굴려 나간다고 봐요. 값은 소수 셋째 자리까지 반올림해 나타냈어요.",
    ],
    scene: { kind: "board" as const, marked: [ASTEROID, OBSERVATORY, COMET] },
  };
  const b = new Facts();
  const value = {
    kind: "explain" as const,
    title: "자주 멈추기보다 값",
    body: [
      "**별빛**(✦)은 이 게임의 돈이에요. 별 칸마다 값이 있어요. 별을 사면 그 별에 **정거장** 1단(첫 단계)이 서고, 남이 내 별에 멈추면 내게 정거장 **이용료**를 내요.",
      `1단 이용료는 ${obj(b.add("rule", "", NUMBERS.rent.single))} ${ro(b.add("rounding", "", 10))} 반올림한 값이에요. 그래서 비싼 별일수록 한 번 멈출 때 받는 이용료가 커요.`,
      "상대 한 사람이 한 차례에 내 별에 내는 이용료의 평균은 이용료 × 멈추는 평균이에요. 별 칸끼리는 멈추는 평균이 거의 같으니, 별을 고를 때는 얼마나 자주 멈추는지보다 값을 봐요.",
    ],
  };
  return [
    { lesson: "where", step: corners, facts: a.list },
    { lesson: "where", step: value, facts: b.list },
  ];
}

export const oddsExplains = once((): readonly OddsExplain[] => [
  ...sumsExplains(),
  ...whereExplains(),
]);

/** 초급 「주사위 합」 */
export const SUMS_LESSON = lazyLesson<GalaxyLesson>(
  {
    id: "sums",
    title: "주사위 합",
    summary: "이번 차례에 어느 칸에 멈출지 확률을 센다",
  },
  () => [
    ...oddsExplains()
      .filter((e) => e.lesson === "sums")
      .map((e) => e.step),
    ...sumsProblems().map((p) => p.quiz),
  ],
);

/** 중급 「어디에 많이 멈추나」 */
export const WHERE_LESSON = lazyLesson<GalaxyLesson>(
  {
    id: "where",
    title: "어디에 많이 멈추나",
    summary: "별 칸끼리는 거의 같고 모퉁이 셋에만 많이 멈춘다",
  },
  () => [
    ...oddsExplains()
      .filter((e) => e.lesson === "where")
      .map((e) => e.step),
    ...whereProblems().map((p) => p.quiz),
  ],
);
