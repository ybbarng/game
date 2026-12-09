/*
 * 은하 한 바퀴 배우기 고급 「공문과 관측 의뢰」(docs/60-curriculum-galaxy.md 2절 고급, 3절 다음 차례).
 *
 * 정답은 손으로 쓰지 않는다. 공문으로 받는 별빛은 엔진 공문 처리와 같은 셈(`CARD_AMOUNTS`, 별 사실 `matchesFact`, 맡긴 별도
 * 세는 것, 별자리 공문의 둘·완성)으로, 관측 의뢰를 이루었는지는 엔진 `requestDone`으로, 판 끝 자산은 엔진 `assetsOf`에
 * 의뢰 덤 `NUMBERS.requestBonus`를 더해 정한다. 실제 판에서 그 공문을 펴거나 판을 끝내 의뢰를 펼치면 같은 값이 나오는지는
 * 시험(`tutorial-cards.test.ts`)이 엔진 `stepWithDice`·`step`으로 본다. 퀴즈 정답·보기와 시험이 같은 판정 함수(`judge`)를 쓰고,
 * 문제마다 가르치는 개념(`concept`)만 모르는 풀이(`CONCEPT_VARIANT`)로 셈하면 답이 달라진다. 글 속 숫자는 모두
 * 사실(`CardFact`)이 「대상 이름 + 값」으로 채운다.
 */
import {
  assetsOf,
  CARD_AMOUNTS,
  cardById,
  FACT_LIMITS,
  matchesFact,
  NUMBERS,
  ownedInGroup,
  permille,
  REQUEST_CARDS,
  type RequestGoal,
  requestById,
  requestDone,
  type ScenarioStar,
  STAR_SQUARES,
  type StarFact,
  starAt,
  turnLimitOf,
} from "@game/galaxy-engine";

import { copula, obj, subj, topic } from "@/lib/josa";

import { lyText, magText, money, SEASON_NAMES, squareName } from "./format";
import type { GalaxyLesson } from "./tutorial";
import {
  type BoardScene,
  boardGroup,
  boardStar,
  type SceneFacts,
  sceneFacts,
  sceneRules,
  squareOfStar,
  TUTORIAL_BOARD,
} from "./tutorial-scene";
import { seasonPairWords } from "./tutorial-seasons";

type Step = GalaxyLesson["steps"][number];
type Quiz = Extract<Step, { kind: "quiz" }>;
type Explain = Extract<Step, { kind: "explain" }>;

/* ───────────── 사실: 글 속 숫자 ───────────── */

export type CardFactKind =
  /** 별 값(target 별 id, values: 값) */
  | "price"
  /** 별 등급(target 별 id, values: 등급 × 100) */
  | "mag"
  /** 별 거리(target 별 id, values: 광년) */
  | "ly"
  /** 별 표면 온도(target 별 id, values: K) */
  | "k"
  /** 별 사실 기준(target 기준 이름, values: 값(등급은 × 100)) */
  | "limit"
  /** 공문 금액(target `CARD_AMOUNTS` 이름, values: 금액) */
  | "amount"
  /** 관측 의뢰 덤(values: 덤) */
  | "bonus"
  /** 별이 자산에 잡히는 비율(values: 천분율) */
  | "pct"
  /** 별 값의 몇 %(values: 값, 천분율, 결과) */
  | "share"
  /** 공문으로 받는 별빛(values: 값) */
  | "result"
  /** 내 별빛이 컴퓨터보다 더 느는 값(values: 값) */
  | "gap"
  /** 자산이 바뀌는 값(values: 변화) */
  | "change";

export interface CardFact {
  kind: CardFactKind;
  target: string;
  values: number[];
  text: string;
}

export type LimitName =
  | "firstMagnitude"
  | "blue"
  | "red"
  | "far"
  | "near"
  | "yellowMin"
  | "yellowMax";

/** 기준 이름 → 값(등급은 × 100). 시험은 손으로 적은 표와 견준다 */
export const LIMITS: Readonly<Record<LimitName, number>> = {
  firstMagnitude: Math.round(FACT_LIMITS.firstMagnitude * 100),
  blue: FACT_LIMITS.blue,
  red: FACT_LIMITS.red,
  far: FACT_LIMITS.far,
  near: FACT_LIMITS.near,
  yellowMin: FACT_LIMITS.yellowMin,
  yellowMax: FACT_LIMITS.yellowMax,
};

const pct = (pm: number) => `${pm / 10}%`;
const ko = (id: string) => boardStar(id).star.ko;
const kText = (k: number) =>
  k >= 10_000 && k % 10_000 === 0
    ? `${k / 10_000}만 K`
    : `${k.toLocaleString("ko-KR")} K`;

/** 자산 변화 글 */
export function changeLabel(delta: number): string {
  if (delta === 0) return "그대로예요";
  return `${money(Math.abs(delta))} ${delta > 0 ? "늘어요" : "줄어요"}`;
}
/** 내 별빛이 컴퓨터보다 더 느는 값 글 */
export function gapLabel(gap: number): string {
  return gap === 0 ? "똑같이 늘어요" : `${money(gap)} 더 늘어요`;
}

/** 사실의 글 조각(대상 이름 + 값). 시험도 이 함수로 다시 만든 조각과 견준다 */
export function cardFactText(
  kind: CardFactKind,
  target: string,
  values: readonly number[],
): string {
  const [a = 0, b = 0, c = 0] = values;
  switch (kind) {
    case "price":
      return `${ko(target)}(${money(a)})`;
    case "mag":
      return `${ko(target)}(${magText(a / 100)})`;
    case "ly":
      return `${ko(target)}(${lyText(a) ?? ""})`;
    case "k":
      return `${ko(target)}(${kText(a)})`;
    case "limit":
      return target === "firstMagnitude"
        ? magText(a / 100)
        : target === "far" || target === "near"
          ? (lyText(a) ?? "")
          : kText(a);
    case "amount":
    case "bonus":
    case "result":
      return money(a);
    case "pct":
      return pct(a);
    case "share":
      return `${money(a)}의 ${pct(b)}인 ${money(c)}`;
    case "gap":
      return gapLabel(a);
    case "change":
      return changeLabel(a);
  }
}

class Facts {
  readonly list: CardFact[] = [];
  add(kind: CardFactKind, target: string, ...values: number[]): string {
    const text = cardFactText(kind, target, values);
    this.list.push({ kind, target, values, text });
    return text;
  }
}

/* ───────────── 셈 ───────────── */

/** 개념 하나만 모르는 풀이. 틀린 보기도 이 풀이로 낸다 */
export type Variant =
  /** 등급은 숫자가 클수록 밝다고 본다 */
  | "magReversed"
  /** 「푸른 별 관측 주간」을 푸른 별마다 받는다고 본다 */
  | "perStar"
  /** 「푸른 별 관측 주간」을 공문을 편 사람만 받는다고 본다 */
  | "onlyMe"
  /** 맡긴 별은 세지 않는다고 본다 */
  | "skipMortgaged"
  /** 「별자리 선 측량」에서 완성한 별자리도 둘과 같이 받는다고 본다 */
  | "completeAsPair"
  /** 계절 하늘 지도는 그 계절 별을 셋 모으면 된다고 본다(한 별자리를 완성하지 않아도) */
  | "threeStars"
  /** 넓은 하늘 순찰을 별자리가 아니라 별 수로 센다 */
  | "countStars"
  /** 관측 의뢰 덤을 모른다 */
  | "noBonus"
  /** 산 별이 자산에 잡히지 않는다고 본다 */
  | "wholePrice"
  /** 단원 중심 개념을 모르는 풀이: 공문·의뢰를 별 사실·별자리와 상관없이 내 별 하나마다로 센다 */
  | "countAll";

/** 공문·의뢰가 세는 내 별(풀이에 따라). 맞는 값은 맡긴 별을 포함한 내 별 가운데 그 별 사실에 맞는 별 */
export function factStars(
  facts: SceneFacts,
  seat: number,
  fact: StarFact,
  variant?: Variant,
): number[] {
  return STAR_SQUARES.filter((sq) => {
    if (facts.owners[sq] !== seat) return false;
    if (variant === "skipMortgaged" && facts.mortgaged[sq]) return false;
    if (variant === "countAll") return true;
    const star = starAt(facts.board, sq)?.star;
    if (!star) return false;
    if (variant === "magReversed" && fact === "firstMagnitude")
      return star.mag >= FACT_LIMITS.firstMagnitude;
    return matchesFact(star, fact);
  });
}

/** 이 공문을 내가 폈을 때 자리 `seat`이 받는 별빛(엔진 공문 처리와 같은 셈. 시험이 실제로 펴서 견준다) */
export function cardGain(
  facts: SceneFacts,
  card: number,
  seat: number,
  variant?: Variant,
): number {
  const drawer = 0;
  switch (card) {
    case 2:
      return seat === drawer
        ? CARD_AMOUNTS.firstMagnitude *
            factStars(facts, seat, "firstMagnitude", variant).length
        : 0;
    case 3: {
      const blue = factStars(facts, seat, "blue", variant).length;
      if (variant === "onlyMe" && seat !== drawer) return 0;
      if (variant === "perStar" || variant === "countAll")
        return CARD_AMOUNTS.blue * blue;
      return blue > 0 ? CARD_AMOUNTS.blue : 0;
    }
    case 4:
      return seat === drawer
        ? CARD_AMOUNTS.far * factStars(facts, seat, "far", variant).length
        : 0;
    case 16: {
      if (seat !== drawer) return 0;
      if (variant === "countAll")
        return (
          CARD_AMOUNTS.lineSurvey *
          STAR_SQUARES.filter((sq) => facts.owners[sq] === seat).length
        );
      let total = 0;
      facts.board.groups.forEach((group, g) => {
        const owned = ownedInGroup(facts, seat, g);
        if (owned < 2) return;
        total +=
          owned >= group.squares.length && variant !== "completeAsPair"
            ? CARD_AMOUNTS.lineSurveyComplete
            : CARD_AMOUNTS.lineSurvey;
      });
      return total;
    }
    default:
      throw new Error(`이 단원이 셈하지 않는 공문 ${card}`);
  }
}

/** 관측 의뢰를 이루었나(풀이에 따라). 맞는 값은 엔진 `requestDone` */
export function doneWith(
  facts: SceneFacts,
  request: number,
  variant?: Variant,
): boolean {
  const goal: RequestGoal = requestById(request).goal;
  const mine = STAR_SQUARES.filter((sq) => facts.owners[sq] === 0);
  if (variant === "countAll") {
    const need = goal.kind === "season" ? 3 : goal.need;
    return mine.length >= need;
  }
  if (goal.kind === "season" && variant === "threeStars")
    return (
      mine.filter(
        (sq) =>
          facts.board.groups[starAt(facts.board, sq)?.group ?? -1]?.season ===
          goal.season,
      ).length >= 3
    );
  if (goal.kind === "spread" && variant === "countStars")
    return mine.length >= goal.need;
  if (goal.kind === "fact" && variant === "skipMortgaged")
    return factStars(facts, 0, goal.fact, variant).length >= goal.need;
  return requestDone(facts, 0, request);
}

/** 별을 사면 바뀌는 판 */
export function afterBuy(facts: SceneFacts, star: string): SceneFacts {
  const sq = squareOfStar(star);
  const owners = [...facts.owners];
  const levels = [...facts.levels];
  const cash = [...facts.cash];
  owners[sq] = 0;
  levels[sq] = 1;
  cash[0] = (cash[0] ?? 0) - boardStar(star).value;
  return { ...facts, owners, levels, cash };
}

/** 판이 끝날 때 내 자산(의뢰 덤 포함, 풀이에 따라). 맞는 값은 엔진 `assetsOf` + `requestBonus` */
export function finalAssets(
  facts: SceneFacts,
  request: number,
  variant?: Variant,
): number {
  let total = assetsOf(facts, 0);
  if (variant === "wholePrice")
    total -= STAR_SQUARES.filter((sq) => facts.owners[sq] === 0).reduce(
      (t, sq) =>
        t + permille(starAt(facts.board, sq)?.value ?? 0, NUMBERS.starAsset),
      0,
    );
  if (variant !== "noBonus" && doneWith(facts, request, variant))
    total += NUMBERS.requestBonus;
  return total;
}

/* ───────────── 문제 ───────────── */

export type Concept =
  /** 등급은 숫자가 작을수록 밝다(0보다 작은 등급도 있다) */
  | "magnitude"
  /** 「푸른 별 관측 주간」은 푸른 별을 가진 사람마다 한 번, 모두 받는다 */
  | "perSeat"
  /** 맡긴 별도 내 별로 센다 */
  | "mortgaged"
  /** 「별자리 선 측량」은 완성한 별자리에 더 준다 */
  | "lineComplete"
  /** 계절 하늘 지도는 그 계절 별자리 하나를 완성해야 한다 */
  | "seasonComplete"
  /** 넓은 하늘 순찰은 서로 다른 별자리 수로 센다 */
  | "distinctGroups"
  /** 의뢰를 이루면 판 끝에 덤을 받는다 */
  | "requestBonus";

export const CONCEPT_VARIANT: Readonly<Record<Concept, Variant>> = {
  magnitude: "magReversed",
  perSeat: "perStar",
  mortgaged: "skipMortgaged",
  lineComplete: "completeAsPair",
  seasonComplete: "threeStars",
  distinctGroups: "countStars",
  requestBonus: "noBonus",
};

export type Ask =
  /** 공문 칸에서 이 공문을 펴면 내가 받는 별빛 */
  | {
      kind: "card";
      card: number;
      wrong: Variant[];
      /**
       * 개념 짝이 아닌 덧붙일 보기 값. 같은 단원의 차례 있는 보기들이 모두 가운데 순위라 정답 자리를 고르게 나눌 수 없을 때
       * 보기를 하나 더한다(공용 `tutorial/answer-slots.ts`)
       */
      more?: number[];
    }
  /** 공문 칸에서 이 공문을 펴면 내 별빛이 컴퓨터보다 얼마나 더 느나 */
  | { kind: "gap"; card: number; wrong: Variant[] }
  /** 이대로 판이 끝나면 의뢰를 이뤄 덤을 받나(보기: 못 받아요, 받아요) */
  | { kind: "request"; request: number }
  /** 이 별을 사고 판이 끝나면 내 자산이 어떻게 바뀌나 */
  | { kind: "buy"; star: string; request: number; wrong: Variant[] };

export interface CardProblem {
  id: string;
  concept: Concept;
  ask: Ask;
  scene: BoardScene;
  quiz: Quiz;
  facts: CardFact[];
}

export const REQUEST_OPTIONS = [
  "못 받아요",
  `${obj(money(NUMBERS.requestBonus))} 받아요`,
] as const;

/** 값(풀이에 따라) */
export function amountOf(
  scene: BoardScene,
  ask: Ask,
  variant?: Variant,
): number {
  const facts = sceneFacts(scene);
  switch (ask.kind) {
    case "card":
      return cardGain(facts, ask.card, 0, variant);
    case "gap":
      return (
        cardGain(facts, ask.card, 0, variant) -
        cardGain(facts, ask.card, 1, variant)
      );
    case "request":
      return doneWith(facts, ask.request, variant) ? 1 : 0;
    case "buy":
      return (
        finalAssets(afterBuy(facts, ask.star), ask.request, variant) -
        finalAssets(facts, ask.request, variant)
      );
  }
}

/** 보기 값(작은 것부터, 의뢰는 0 못 받음·1 받음)과 정답 차례. 퀴즈와 시험이 같이 쓴다 */
export function judge(
  scene: BoardScene,
  ask: Ask,
  variant?: Variant,
): { answer: number; values: number[] } {
  if (ask.kind === "request")
    return { answer: amountOf(scene, ask, variant), values: [0, 1] };
  const values = [
    ...new Set([
      amountOf(scene, ask),
      ...ask.wrong.map((w) => amountOf(scene, ask, w)),
      // 개념 짝이 아닌 덧붙인 보기 값(정답 순위를 고르게 하려고, `more`)
      ...("more" in ask ? (ask.more ?? []) : []),
    ]),
  ].sort((a, b) => a - b);
  return { answer: values.indexOf(amountOf(scene, ask, variant)), values };
}

/* ───────────── 문제 목록 ───────────── */

const NOTICE_SQUARE = 4;
const BOT_START = 24;
const LAST_ROUND = turnLimitOf(sceneRules({ kind: "board" })) ?? 0;

const COUNT_WORD: Readonly<Record<number, string>> = {
  0: "없어요",
  1: "하나",
  2: "둘",
  3: "셋",
  4: "넷",
  5: "다섯",
  6: "여섯",
};
const countWord = (n: number) => COUNT_WORD[n] ?? "";

interface Spec {
  id: string;
  concept: Concept;
  ask: Ask;
  round: number;
  /** 내 우주선 자리(칸 번호, 적지 않으면 공문 칸) */
  at?: number;
  stars: ScenarioStar[];
  question: (f: Facts, facts: SceneFacts) => string;
}

const mine = (...ids: string[]): ScenarioStar[] =>
  ids.map((id) => ({ square: squareOfStar(id), owner: 0 }));
const lent = (...ids: string[]): ScenarioStar[] =>
  ids.map((id) => ({ square: squareOfStar(id), owner: 0, mortgaged: true }));
const bots = (...ids: string[]): ScenarioStar[] =>
  ids.map((id) => ({ square: squareOfStar(id), owner: 1 }));

/** 「공문 칸에 멈춰 「…」을 폈어요.」 */
const drew = (card: number) =>
  `공문 칸에 멈춰 「${cardById(card).title}」 공문을 폈어요.`;
/**
 * 의뢰 질문 첫머리: 마지막 차례, 내가 마지막 자리, 이번 굴림은 더블이 아니라 더 굴리지 않음, 내 의뢰.
 * 그래서 차례를 마치기 전에 판이 바뀔 길은 질문이 묻는 행동(사기)뿐이다
 */
const lastLead = (request: number, at: number) =>
  `둘이서 하는 기본 판의 마지막 차례이고, 이 차례는 내가 가장 늦게 해서 내 차례를 마치면 판이 끝나요. 이번 차례에 굴려 ${squareName(TUTORIAL_BOARD, at)}에 멈췄고, 더블(주사위 두 개가 같은 눈)이 아니라 더 굴리지 않아요. 내 관측 의뢰서는 ${copula(`「${requestById(request).title}」`)}.`;
/** 의뢰 문제에서 우주선을 두는 칸(관측지: 별빛만 받는 모퉁이) */
const OBSERVATORY = 16;
const list =
  (f: Facts, kind: CardFactKind, values: (id: string) => number) =>
  (ids: string[]) =>
    ids.map((id) => f.add(kind, id, values(id))).join("·");
const magOf = (id: string) => Math.round(boardStar(id).star.mag * 100);
const lyOf = (id: string) => boardStar(id).star.ly ?? 0;
const kOf = (id: string) => boardStar(id).star.k;

const SPECS: Spec[] = [
  {
    id: "magnitude",
    concept: "magnitude",
    ask: { kind: "card", card: 2, wrong: ["magReversed", "countAll"] },
    round: 12,
    stars: mine("Sirius", "Vega", "Rigel", "Wezen"),
    question: (f) =>
      `${drew(2)} 나는 ${obj(list(f, "mag", magOf)(["Sirius", "Vega", "Rigel", "Wezen"]))} 가졌어요. 받는 별빛은?`,
  },
  {
    id: "blue",
    concept: "perSeat",
    ask: { kind: "gap", card: 3, wrong: ["perStar", "onlyMe"] },
    round: 12,
    stars: [...mine("Rigel", "Bellatrix", "Adhara"), ...bots("Regulus")],
    question: (f) =>
      `${drew(3)} 나는 ${obj(list(f, "k", kOf)(["Rigel", "Bellatrix", "Adhara"]))}, 컴퓨터는 ${obj(f.add("k", "Regulus", kOf("Regulus")))} 가졌어요. 이 공문으로 내 별빛은 컴퓨터보다 얼마나 더 늘까요?`,
  },
  {
    id: "mortgaged",
    concept: "mortgaged",
    ask: { kind: "card", card: 4, wrong: ["skipMortgaged", "countAll"] },
    round: 12,
    stars: [...mine("Rigel", "Alshain"), ...lent("Wezen")],
    question: (f) =>
      `${drew(4)} 내 별은 ${list(f, "ly", lyOf)(["Rigel", "Alshain"])}이고, ${obj(f.add("ly", "Wezen", lyOf("Wezen")))} 우주국에 맡겼어요. 받는 별빛은?`,
  },
  {
    id: "line",
    concept: "lineComplete",
    // 보기 ✦120을 더해 넷으로(이 단원 셋짜리 금액 보기가 모두 가운데 순위라 정답 자리를 고르게 나누려고)
    ask: {
      kind: "card",
      card: 16,
      wrong: ["completeAsPair", "countAll"],
      more: [120],
    },
    round: 12,
    stars: mine("Markab", "Scheat", "Algenib", "Algieba", "Denebola", "Izar"),
    question: () =>
      `${drew(16)} 나는 ${boardGroup("Peg").ko} 별 셋(${["Markab", "Scheat", "Algenib"].map(ko).join("·")}), ${boardGroup("Leo").ko} 별 둘(${["Algieba", "Denebola"].map(ko).join("·")}), ${boardGroup("Boo").ko} 별 하나(${ko("Izar")})를 가졌어요. 받는 별빛은?`,
  },
  {
    id: "season-map",
    concept: "seasonComplete",
    ask: { kind: "request", request: 7 },
    round: LAST_ROUND,
    at: OBSERVATORY,
    stars: mine("Algieba", "Denebola", "Izar", "Muphrid"),
    question: () =>
      `${lastLead(7, OBSERVATORY)} 나는 ${boardGroup("Leo").ko}의 ${["Algieba", "Denebola"].map(ko).join("·")}, ${boardGroup("Boo").ko}의 ${obj(["Izar", "Muphrid"].map(ko).join("·"))} 가졌어요. 이대로 판이 끝나면 의뢰 덤을 받을까요?`,
  },
  {
    id: "patrol",
    concept: "distinctGroups",
    ask: { kind: "request", request: 11 },
    round: LAST_ROUND,
    at: OBSERVATORY,
    stars: mine("Markab", "Scheat", "Mirach", "Alpheratz", "Algieba", "Izar"),
    question: () =>
      `${lastLead(11, OBSERVATORY)} 나는 ${boardGroup("Peg").ko}의 ${["Markab", "Scheat"].map(ko).join("·")}, ${boardGroup("And").ko}의 ${["Mirach", "Alpheratz"].map(ko).join("·")}, ${boardGroup("Leo").ko}의 ${ko("Algieba")}, ${boardGroup("Boo").ko}의 ${obj(ko("Izar"))} 가졌어요. 이대로 판이 끝나면 의뢰 덤을 받을까요?`,
  },
  {
    id: "buy-red",
    concept: "requestBonus",
    ask: {
      kind: "buy",
      star: "Mirach",
      request: 3,
      wrong: ["noBonus", "wholePrice"],
    },
    round: LAST_ROUND,
    at: squareOfStar("Mirach"),
    stars: mine("Betelgeuse"),
    question: (f) =>
      `${lastLead(3, squareOfStar("Mirach"))} 나는 ${obj(f.add("k", "Betelgeuse", kOf("Betelgeuse")))} 가졌어요. ${topic(f.add("k", "Mirach", kOf("Mirach")))} 주인 없는 ${boardGroup("And").ko} 별이에요. ${obj(f.add("price", "Mirach", boardStar("Mirach").value))} 사면 판이 끝날 때 내 자산은 어떻게 될까요?`,
  },
];

function sceneOf(spec: Spec): BoardScene {
  const last = spec.ask.kind === "request" || spec.ask.kind === "buy";
  const card =
    spec.ask.kind === "card" || spec.ask.kind === "gap"
      ? spec.ask.card
      : undefined;
  return {
    kind: "board",
    round: spec.round,
    positions: [spec.at ?? NOTICE_SQUARE, BOT_START],
    stars: spec.stars,
    ...(last ? { last: true } : {}),
    ...(card !== undefined ? { card } : {}),
    ...(spec.ask.kind === "buy"
      ? { marked: [squareOfStar(spec.ask.star)] }
      : {}),
  };
}

/** 공문 해설: 맞는 별과 금액 */
function cardWork(f: Facts, facts: SceneFacts, ask: Ask): string {
  if (ask.kind === "card" && ask.card === 2) {
    const stars = factStars(facts, 0, "firstMagnitude").map(nameOf);
    return `등급은 숫자가 작을수록 밝아서, ${f.add("limit", "firstMagnitude", LIMITS.firstMagnitude)}까지 밝은 별은 ${stars.join("·")} ${copula(countWord(stars.length))}. 별마다 ${obj(f.add("amount", "firstMagnitude", CARD_AMOUNTS.firstMagnitude))} 받아 ${copula(f.add("result", "", cardGain(facts, 2, 0)))}.`;
  }
  if (ask.kind === "card" && ask.card === 4) {
    const stars = factStars(facts, 0, "far").map(nameOf);
    return `별 사실로 셈하는 공문은 맡긴 별도 함께 세요. ${f.add("limit", "far", LIMITS.far)}보다 먼 별은 ${stars.join("·")} ${copula(countWord(stars.length))}. 별마다 ${obj(f.add("amount", "far", CARD_AMOUNTS.far))} 받아 ${copula(f.add("result", "", cardGain(facts, 4, 0)))}.`;
  }
  if (ask.kind === "card" && ask.card === 16) {
    const lines: string[] = [];
    facts.board.groups.forEach((group, g) => {
      const owned = ownedInGroup(facts, 0, g);
      if (owned < 2) return;
      lines.push(
        owned >= group.squares.length
          ? `${obj(group.ko)} 완성해 ${obj(f.add("amount", "lineSurveyComplete", CARD_AMOUNTS.lineSurveyComplete))} 받아요.`
          : `${topic(group.ko)} 별이 ${countWord(owned)}이라 ${obj(f.add("amount", "lineSurvey", CARD_AMOUNTS.lineSurvey))} 받아요.`,
      );
    });
    lines.push(
      `별이 하나뿐인 별자리는 받지 않아요. 모두 ${copula(f.add("result", "", cardGain(facts, 16, 0)))}.`,
    );
    return lines.join(" ");
  }
  // 「푸른 별 관측 주간」: 가진 사람마다 한 번
  const me = cardGain(facts, 3, 0);
  const bot = cardGain(facts, 3, 1);
  return `별마다가 아니라 푸른 별을 가진 사람마다 한 번 받고, 공문을 펴지 않은 컴퓨터도 받아요. 나도 ${f.add("result", "", me)}, 컴퓨터도 ${f.add("result", "", bot)} 받아 내 별빛은 ${f.add("gap", "", me - bot)}.`;
}
const nameOf = (sq: number) => starAt(TUTORIAL_BOARD, sq)?.star.ko ?? "";
/** 「「별빛 측정 수당」은」(공문 이름 + 은·는) */
const title = (card: number) => topic(`「${cardById(card).title}」`);

/** 의뢰 해설 */
function requestWork(f: Facts, facts: SceneFacts, request: number): string {
  const goal = requestById(request).goal;
  const done = requestDone(facts, 0, request);
  const bonus = f.add("bonus", "", NUMBERS.requestBonus);
  if (goal.kind === "season") {
    const groups = facts.board.groups.filter((g) => g.season === goal.season);
    const counts = groups
      .map(
        (g) =>
          `${g.ko} ${countWord(g.squares.filter((sq) => facts.owners[sq] === 0).length)}`,
      )
      .join(", ");
    return `${SEASON_NAMES[groups[0]?.home ?? 0]} 별자리 별을 모두 몇 개 모았는지가 아니라, 한 별자리의 별을 모두 가져 완성해야 해요. 내 별은 ${copula(counts)}. ${done ? "완성한 별자리가 있어요" : "완성한 별자리가 없어요"}. 그래서 ${obj(bonus)} ${done ? "받아요" : "못 받아요"}.`;
  }
  const groups = facts.board.groups.filter(
    (_, g) => ownedInGroup(facts, 0, g) > 0,
  );
  return `별 수가 아니라 별을 가진 별자리 수로 세요. 내 별은 ${groups.map((g) => g.ko).join("·")}에 있어 별자리가 ${countWord(groups.length)}이라 ${goal.kind === "spread" ? countWord(goal.need) : ""}${done ? "을 채워요" : "에 못 미쳐요"}. 그래서 ${obj(bonus)} ${done ? "받아요" : "못 받아요"}.`;
}

/** 사기 + 의뢰 해설 */
function buyWork(
  f: Facts,
  facts: SceneFacts,
  ask: Extract<Ask, { kind: "buy" }>,
): string {
  const value = boardStar(ask.star).value;
  const after = afterBuy(facts, ask.star);
  const change = assetsOf(after, 0) - assetsOf(facts, 0);
  const goal = requestById(ask.request).goal;
  const lines = [
    `사면 별 값만큼 별빛이 줄고, 별은 자산에 ${f.add("share", "", value, NUMBERS.starAsset, permille(value, NUMBERS.starAsset))}만 잡혀 자산이 ${f.add("change", "", change)}.`,
  ];
  if (goal.kind === "fact") {
    const red = factStars(after, 0, goal.fact).map(nameOf);
    lines.push(
      `그런데 ${f.add("limit", "red", LIMITS.red)}보다 낮은 붉은 별이 ${red.join("·")} ${subj(countWord(red.length))} 되어 의뢰를 이뤄요. 판이 끝나면 의뢰서를 펼쳐 ${obj(f.add("bonus", "", NUMBERS.requestBonus))} 받아요.`,
    );
  }
  lines.push(
    `그래서 판이 끝날 때 자산이 ${f.add("change", "", finalAssets(after, ask.request) - finalAssets(facts, ask.request))}.`,
  );
  return lines.join(" ");
}

function problem(spec: Spec): CardProblem {
  const scene = sceneOf(spec);
  const facts = sceneFacts(scene);
  const f = new Facts();
  const question = spec.question(f, facts);
  const { answer, values } = judge(scene, spec.ask);
  const ask = spec.ask;
  const explain =
    ask.kind === "request"
      ? requestWork(f, facts, ask.request)
      : ask.kind === "buy"
        ? buyWork(f, facts, ask)
        : cardWork(f, facts, ask);
  const options =
    ask.kind === "request"
      ? [...REQUEST_OPTIONS]
      : ask.kind === "gap"
        ? values.map(gapLabel)
        : ask.kind === "buy"
          ? values.map(changeLabel)
          : values.map(money);
  return {
    id: spec.id,
    concept: spec.concept,
    ask,
    scene,
    facts: f.list,
    quiz: {
      kind: "quiz",
      question,
      scene,
      options,
      answer,
      // 금액·차이·자산 보기는 판정 값을 작은 것부터 둔 것이라 화면에서 차례를 깨지 않는다
      ordered: ask.kind !== "request",
      explain,
    },
  };
}

export const CARD_PROBLEMS: readonly CardProblem[] = SPECS.map(problem);

/* ───────────── 설명 ───────────── */

export interface CardExplain {
  step: Explain;
  facts: CardFact[];
}

function explains(): CardExplain[] {
  const a = new Facts();
  const facts = {
    kind: "explain" as const,
    title: "별 사실로 셈하는 공문",
    body: [
      "**별빛**(✦)은 이 게임의 돈이에요. 판의 출발 칸은 **우주국**(게임 속 관리 기관)이고, **공문** 칸에 멈추면 우주국 공문 한 장을 펴서 따라요. 공문 몇 장은 내가 가진 별의 사실로 받거나 낼 값이 정해져요.",
      "별 사실은 셋이에요. 밝기는 **등급**(숫자가 작을수록 밝고, 아주 밝은 별은 앞에 −가 붙어요), 거리는 광년(빛이 한 해 동안 가는 거리), 표면 온도는 K(켈빈, 높을수록 푸르고 낮을수록 붉어요)로 적어요.",
      `${title(2)} 가진 별 가운데 ${a.add("limit", "firstMagnitude", LIMITS.firstMagnitude)}까지 밝은 별마다 ${obj(a.add("amount", "firstMagnitude", CARD_AMOUNTS.firstMagnitude))}, ${title(4)} ${a.add("limit", "far", LIMITS.far)}보다 먼 별마다 ${obj(a.add("amount", "far", CARD_AMOUNTS.far))}, ${title(10)} ${a.add("limit", "near", LIMITS.near)}보다 가까운 별마다 ${obj(a.add("amount", "near", CARD_AMOUNTS.near))}, ${title(12)} 표면 온도 ${a.add("limit", "yellowMin", LIMITS.yellowMin)}에서 ${a.add("limit", "yellowMax", LIMITS.yellowMax)}까지인 노란 별과 주황 별마다 ${obj(a.add("amount", "yellow", CARD_AMOUNTS.yellow))} 줘요. ${title(8)} ${a.add("limit", "red", LIMITS.red)}보다 낮은 붉은 별마다 우주국에 ${obj(a.add("amount", "red", CARD_AMOUNTS.red))} 내야 해요.`,
      `${title(3)} 별마다가 아니에요. 표면 온도 ${subj(a.add("limit", "blue", LIMITS.blue))} 넘는 푸른 별을 하나라도 가진 사람은 공문을 편 사람이 아니어도 누구나 ${obj(a.add("amount", "blue", CARD_AMOUNTS.blue))} 받아요.`,
      `별빛이 모자라면 내 별을 우주국에 맡기고 별빛을 받을 수 있어요. 별 사실로 셈하는 공문과 별자리 공문에서는 **맡긴 별**도 내 별로 함께 세요. 다만 ${title(6)} 맡긴 별을 빼고 세요.`,
    ],
  };
  const b = new Facts();
  const seasonGroups = [0, 1, 2, 3]
    .map((s) => `${topic(SEASON_NAMES[s] ?? "")} ${seasonPairWords(s)}`)
    .join(", ");
  const factNeed = REQUEST_CARDS.find((c) => c.goal.kind === "fact")?.goal;
  const spread = REQUEST_CARDS.find((c) => c.goal.kind === "spread")?.goal;
  const requests = {
    kind: "explain" as const,
    title: "별자리 공문과 관측 의뢰",
    body: [
      `별자리마다 별이 ${countWord(STAR_SQUARES.length / TUTORIAL_BOARD.groups.length)}이고, 같은 별자리 별을 모두 가지면 **별자리 완성**이에요. ${title(16)} 같은 별자리 별을 둘 이상 가진 별자리마다 ${obj(b.add("amount", "lineSurvey", CARD_AMOUNTS.lineSurvey))} 주고, 완성한 별자리에는 그 대신 ${obj(b.add("amount", "lineSurveyComplete", CARD_AMOUNTS.lineSurveyComplete))} 줘요.`,
      `**관측 의뢰**를 켠 판은 판 처음에 모두 우주국 의뢰서 한 장을 몰래 받아요. 판이 끝나면 모두 펼쳐, 이루었으면 우주국이 ${obj(b.add("bonus", "", NUMBERS.requestBonus))} 줘요. 의뢰에서도 맡긴 별을 내 별로 세요.`,
      `의뢰서는 세 가지예요. 「${requestById(3).title}」처럼 별 사실이 이름인 의뢰서는 밝은 별, 푸른 별, 붉은 별, 먼 별, 가까운 별, 노란 별이나 주황 별 가운데 한 가지를 ${factNeed?.kind === "fact" ? countWord(factNeed.need) : ""} 이상 가지면 이뤄요. 기준은 위 공문과 같아요. 「${requestById(7).title}」처럼 계절이 이름인 의뢰서는 그 계절 별자리 하나를 완성해야 해요. ${copula(seasonGroups)}. 넓은 하늘 순찰은 서로 다른 별자리 ${spread?.kind === "spread" ? countWord(spread.need) : ""}에 별을 하나씩 가지면 이뤄요. 한 별자리에 별을 여럿 가져도 하나로 세요.`,
      `판 끝 순위는 **자산**으로 정해요. 자산에는 별빛과 함께, 가진 별마다 별 값의 ${subj(b.add("pct", "", NUMBERS.starAsset))} 들어가요. 그래서 별을 사면 별 값만큼 별빛이 줄고 자산에는 그 ${b.add("pct", "", NUMBERS.starAsset)}만 다시 더해져요. 의뢰 덤은 별빛으로 받아 자산에 그대로 더해져요.`,
    ],
  };
  return [
    { step: facts, facts: a.list },
    { step: requests, facts: b.list },
  ];
}

export const CARD_EXPLAINS: readonly CardExplain[] = explains();

/** 고급 「공문과 관측 의뢰」 */
export const CARDS_LESSON: GalaxyLesson = {
  id: "cards",
  title: "공문과 관측 의뢰",
  summary: "가진 별로 공문에서 받을 값과 의뢰 덤을 셈한다",
  steps: [
    ...CARD_EXPLAINS.map((e) => e.step),
    ...CARD_PROBLEMS.map((p) => p.quiz),
  ],
};
