/*
 * 민화투 「카드 점수 세기」 문제(docs/60-curriculum-minhwatu.md 4절 ⑤, M2 문제 묶음)의 판정과 글 속 숫자.
 *
 * - 문제 장면은 판 가운데 내 차례를 시작할 때 내 먹은 패다(컴퓨터끼리 둔 판에서 골랐고, 시험이 공용 판정으로 본다).
 * - 카드 점수는 엔진 `cardPoints`·`sumPoints`로 센다. 모든 개념을 아는 셈은 엔진 `sumPoints`와 같다(시험이 본다).
 * - 문제마다 가르치는 개념(`PointsConcept`)을 적는다. 보기는 정답과 이름 붙은 틀린 셈(`POINTS_WRONG_CALCS`)이 낸 값뿐이고,
 *   작은 값부터 둔다(차례 있는 보기). 값을 지어 채우지 않는다.
 * - 글 속 숫자는 근거 항목(`PointsFact`)이 「대상 이름 + 값」으로 채우고 시험이 엔진으로 다시 센다.
 */
import { cardOf, HWATU_DECK, KIND_NAMES, type Kind } from "@game/hwatu";
import { cardPoints, sumPoints } from "@game/minhwatu-engine";

/* ───────────────────────── 개념과 아는 셈 ───────────────────────── */

/**
 * 셈에 드는 앎과, 모르면 하는 셈
 * - pi-zero: 피는 쌍피까지 0점이다(모르면: 고스톱처럼 피를 장수로 세어 피 1점, 쌍피 2점)
 * - gukjin: 9월 국진(술잔)도 열끗이라 10점이다(모르면: 고스톱처럼 국진을 쌍피로 보고 피로 센다)
 * - bi-ribbon: 12월 비띠도 띠라서 5점이다(모르면: 약이 되는 띠가 아니라고 피로 센다)
 * 문제가 가르치는 개념은 국진·비띠 둘이다(`POINTS_CONCEPTS`). 피 0점은 거의 모든 먹은 패에 피가 있어 한 문제의 개념으로 가를 수
 * 없으니(그 개념만 모르는 셈과 다른 개념만 모르는 셈이 함께 갈린다) 단원 설명의 바탕 사실로 두고, 그 틀린 셈은 보기에 둔다
 */
export type PointsIdea = "pi-zero" | "gukjin" | "bi-ribbon";
export type PointsConcept = Exclude<PointsIdea, "pi-zero">;
export const POINTS_IDEAS: readonly PointsIdea[] = [
  "pi-zero",
  "gukjin",
  "bi-ribbon",
];
export const POINTS_CONCEPTS: readonly PointsConcept[] = [
  "gukjin",
  "bi-ribbon",
];

export type PointsKnows = ReadonlySet<PointsIdea>;
export const POINTS_FULL: PointsKnows = new Set(POINTS_IDEAS);
export const pointsWithout = (...missing: PointsIdea[]): PointsKnows =>
  new Set(POINTS_IDEAS.filter((c) => !missing.includes(c)));

/** 국진 · 비띠 */
export const GUKJIN = "09a";
export const BI_RIBBON = "12r";

/** 피로 셀 때 한 장의 점수: 피를 0점으로 알면 0, 모르면 장수(쌍피는 2) */
const piPoints = (piValue: number, knows: PointsKnows) =>
  knows.has("pi-zero") ? 0 : piValue;

/** 그 앎으로 센 카드 한 장의 점수 */
export function cardPointsWith(id: string, knows: PointsKnows): number {
  const c = cardOf(id);
  if (id === GUKJIN && !knows.has("gukjin")) return piPoints(2, knows);
  if (id === BI_RIBBON && !knows.has("bi-ribbon")) return piPoints(1, knows);
  if (c.kind === "pi") return piPoints(c.piValue ?? 1, knows);
  return cardPoints(id);
}

export const pointsWith = (pile: readonly string[], knows: PointsKnows) =>
  pile.reduce((n, id) => n + cardPointsWith(id, knows), 0);

/* ───────────────────────── 문제 ───────────────────────── */

export interface PointsQuiz {
  concept: PointsConcept;
  /** 내 먹은 패(먹은 차례대로) */
  pile: string[];
}

/** 같은 종류 카드의 점수 한 벌(열끗·띠를 바꿔 셈 등) */
const swapped: Partial<Record<Kind, Kind>> = {
  animal: "ribbon",
  ribbon: "animal",
};
/** 종류마다 점수: 그 종류 대표 카드의 엔진 점수 */
const KIND_CARD: Record<Kind, string> = {
  gwang: "01g",
  animal: "02a",
  ribbon: "01r",
  pi: "01p",
};
export const kindPoints = (kind: Kind) => cardPoints(KIND_CARD[kind]);

/**
 * 이름 붙은 틀린 셈. 보기의 오답은 이 셈들이 낸 값뿐이다
 * - 개념 하나만 모르는 셈(`concept`)
 * - 흔히 하는 틀린 셈: 열끗과 띠 점수를 바꿔 셈, 광을 열끗처럼 10점으로 셈
 */
export interface PointsWrongCalc {
  id: string;
  name: string;
  concept?: PointsConcept;
  value: (q: PointsQuiz) => number;
}

export const POINTS_WRONG_CALCS: readonly PointsWrongCalc[] = [
  {
    id: "pi-zero",
    name: "피를 고스톱처럼 장수로 셈(쌍피 2점)",
    value: (q) => pointsWith(q.pile, pointsWithout("pi-zero")),
  },
  {
    id: "gukjin",
    name: "국진을 쌍피로 봄",
    concept: "gukjin",
    value: (q) => pointsWith(q.pile, pointsWithout("gukjin")),
  },
  {
    id: "bi-ribbon",
    name: "비띠를 피로 봄",
    concept: "bi-ribbon",
    value: (q) => pointsWith(q.pile, pointsWithout("bi-ribbon")),
  },
  {
    id: "swap",
    name: "열끗과 띠 점수를 바꿔 셈",
    value: (q) =>
      q.pile.reduce((n, id) => {
        const to = swapped[cardOf(id).kind];
        return n + (to ? kindPoints(to) : cardPoints(id));
      }, 0),
  },
  {
    id: "gwang",
    name: "광을 열끗처럼 셈",
    value: (q) =>
      q.pile.reduce(
        (n, id) =>
          n +
          (cardOf(id).kind === "gwang" ? kindPoints("animal") : cardPoints(id)),
        0,
      ),
  },
];

export const pointsText = (value: number) => `${value}점`;

export interface PointsOption {
  text: string;
  value: number;
  calcs: string[];
}

/** 보기: 정답과 틀린 셈이 낸 값. 같은 글은 하나로 합치고, 작은 값부터 */
export function pointsOptionsOf(q: PointsQuiz): PointsOption[] {
  const out = new Map<string, PointsOption>();
  const add = (value: number, calc: string) => {
    const text = pointsText(value);
    const o = out.get(text);
    if (o) o.calcs.push(calc);
    else out.set(text, { text, value, calcs: [calc] });
  };
  add(pointsWith(q.pile, POINTS_FULL), "정답");
  for (const w of POINTS_WRONG_CALCS) add(w.value(q), w.id);
  return [...out.values()].sort((a, b) => a.value - b.value);
}

export function pointsFitting(
  q: PointsQuiz,
  options: readonly string[],
  knows: PointsKnows,
): number[] {
  const text = pointsText(pointsWith(q.pile, knows));
  return options.flatMap((o, i) => (o === text ? [i] : []));
}

/* ───────────────────────── 글 속 숫자 ───────────────────────── */

export const KINDS: readonly Kind[] = ["gwang", "animal", "ribbon", "pi"];

/**
 * 글 속 숫자
 * - kind: 종류 하나의 카드 점수(엔진 `cardPoints`) · total: 48장 점수 합(엔진 `sumPoints`) · cards: 화투 카드 장수
 * - count: 먹은 패에서 그 종류 장수 · sum: 먹은 패 카드 점수(엔진 `sumPoints`)
 */
export type PointsFact =
  | { kind: "kind"; of: Kind; shown: string }
  | { kind: "total" | "cards"; shown: string }
  | { kind: "count"; pile: readonly string[]; of: Kind; shown: string }
  | { kind: "sum"; pile: readonly string[]; shown: string };

export const toldPoints = (fact: PointsFact) => `**${fact.shown}**`;

export const pointsFact = {
  kind: (of: Kind): PointsFact => ({
    kind: "kind",
    of,
    shown: pointsText(kindPoints(of)),
  }),
  total: (): PointsFact => ({
    kind: "total",
    shown: pointsText(sumPoints(HWATU_DECK.map((c) => c.id))),
  }),
  cards: (): PointsFact => ({ kind: "cards", shown: `${HWATU_DECK.length}장` }),
  count: (pile: readonly string[], of: Kind): PointsFact => ({
    kind: "count",
    pile,
    of,
    shown: `${pile.filter((id) => cardOf(id).kind === of).length}장`,
  }),
  sum: (pile: readonly string[]): PointsFact => ({
    kind: "sum",
    pile,
    shown: pointsText(sumPoints(pile)),
  }),
};

export { KIND_NAMES };
