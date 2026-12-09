/*
 * 화투패 익히기(고스톱·민화투·나이롱뽕 공통, docs/60-curriculum-gostop.md 0단계 H1~H4)의 퀴즈 판정과 글 속 숫자.
 *
 * - 퀴즈마다 가르치는 개념(`CardConcept`)을 적는다. 판정 `fits`는 「아는 개념 묶음」을 받아 보기가 그 앎과 어긋나지 않는지 본다.
 *   정답은 모든 개념을 아는 풀이(`FULL`)와 어긋나지 않는 보기 하나다(`answerIndex`, 단원 글과 시험이 같은 함수를 쓴다).
 *   시험(card-quiz.test.ts)은 그 퀴즈의 개념 하나만 뺀 풀이로는 정답 하나가 나오지 않는지(틀린 보기를 고르거나 하나로 못 정하는지) 본다.
 * - 정답은 카드 자료(`@game/hwatu`)와 엔진 규칙으로 정한다: 같은 달은 `sameMonth`, 손패 묶음은 나이롱뽕 엔진
 *   `naturalPpongMonths`, 뽕할 수 있는지는 나이롱뽕 엔진 `step`이 응답 창을 여는지로 본다.
 * - 글 속 숫자는 손으로 적지 않는다. 근거 항목(`CardFact`)이 「대상 이름 + 값」으로 채우고 시험이 카드 자료·엔진으로 다시 센다.
 */
import {
  CHEONGDAN,
  CHODAN,
  cardOf,
  GODORI,
  HONGDAN,
  HWATU_DECK,
  type HwatuCard,
  KIND_NAMES,
  MONTH_NAMES,
  type Month,
  sameMonth,
} from "@game/hwatu";
import {
  createNyrongppongScenario,
  naturalPpongMonths,
  step,
} from "@game/nyrongppong-engine";

import { subj, topic } from "@/lib/josa";

/** 그림에 붙이는 표시 글자. 보기 글자와 같다 */
export const TAGS = ["가", "나", "다", "라", "마", "바"] as const;
export type Tag = (typeof TAGS)[number];

export const MONTHS: readonly Month[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/* ───────────────────────── 카드를 알아보는 단서 ───────────────────────── */

/** 퀴즈에서 고르는 종류 이름. 쌍피는 피 가운데 「쌍」 도장이 찍힌 카드다 */
export type KindLabel = "광" | "열끗" | "띠" | "피" | "쌍피";
export const KIND_LABELS: readonly KindLabel[] = [
  "광",
  "열끗",
  "띠",
  "피",
  "쌍피",
];

export function kindLabel(card: HwatuCard): KindLabel {
  if (card.kind === "pi" && card.piValue === 2) return "쌍피";
  return KIND_NAMES[card.kind] as KindLabel;
}

/**
 * 광·열끗 카드에 그려진 동물·물건(docs/27 2절, `HwatuArt`의 `CardArt`). 열끗 이름은 카드 자료 이름과 같다
 * (국진만 자료 이름이 「국진」이고 그림은 술잔). 새인지는 고도리 퀴즈에서 「새면 다 고도리」로 아는 풀이가 쓴다
 */
export const PICTURED: Readonly<
  Record<string, { what: string; bird: boolean }>
> = {
  "01g": { what: "학", bird: true },
  "02a": { what: "꾀꼬리", bird: true },
  "03g": { what: "장막", bird: false },
  "04a": { what: "두견새", bird: true },
  "05a": { what: "다리", bird: false },
  "06a": { what: "나비", bird: false },
  "07a": { what: "멧돼지", bird: false },
  "08g": { what: "보름달", bird: false },
  "08a": { what: "기러기", bird: true },
  "09a": { what: "술잔", bird: false },
  "10a": { what: "사슴", bird: false },
  "11g": { what: "봉황", bird: true },
  "12g": { what: "우산 쓴 선비", bird: false },
  "12a": { what: "제비", bird: true },
};

/** 같은 달 다른 카드와 바탕 그림이 다른 카드(11월 쌍피는 붉은 오동잎, 12월 쌍피는 번개와 북). 그림 시험이 확인한다 */
export const isOddPicture = (card: HwatuCard) =>
  card.kind === "pi" && card.piValue === 2;

/** 카드 묶음(근거 항목과 고르기 퀴즈가 쓴다) */
export type CardSet =
  | "gwang"
  | "animal"
  | "ribbon"
  | "pi"
  | "ssangpi"
  | "bigwang"
  | "godori"
  | "gukjin"
  | "hongdan"
  | "cheongdan"
  | "chodan"
  | "bitti";

export const SET_NAMES: Record<CardSet, string> = {
  gwang: "광",
  animal: "열끗",
  ribbon: "띠",
  pi: "피",
  ssangpi: "쌍피",
  bigwang: "비광",
  godori: "고도리 새",
  gukjin: "국진",
  hongdan: "홍단",
  cheongdan: "청단",
  chodan: "초단",
  bitti: "비띠",
};

export function inSet(card: HwatuCard, set: CardSet): boolean {
  const has = (ids: readonly string[]) => ids.includes(card.id);
  switch (set) {
    case "gwang":
      return card.kind === "gwang";
    case "animal":
      return card.kind === "animal";
    case "ribbon":
      return card.kind === "ribbon";
    case "pi":
      return card.kind === "pi";
    case "ssangpi":
      return card.kind === "pi" && card.piValue === 2;
    case "bigwang":
      return card.special === "rainGwang";
    case "godori":
      return has(GODORI);
    case "gukjin":
      return card.special === "cup";
    case "hongdan":
      return has(HONGDAN);
    case "cheongdan":
      return has(CHEONGDAN);
    case "chodan":
      return has(CHODAN);
    case "bitti":
      return card.kind === "ribbon" && card.ribbon === "plain";
  }
}

export const cardsIn = (set: CardSet) =>
  HWATU_DECK.filter((c) => inSet(c, set));
export const monthsIn = (set: CardSet): Month[] => [
  ...new Set(cardsIn(set).map((c) => c.month)),
];

/* ───────────────────────── 개념과 아는 풀이 ───────────────────────── */

/**
 * 퀴즈가 가르치는 개념. 시험은 개념마다 그 개념만 모르는 풀이를 만들어 짝지은 퀴즈를 풀게 한다.
 * 열두 달(H1)
 * - picture: 같은 달 카드는 같은 꽃·나무를 바탕으로 그린다(모르면: 숫자를 가린 카드의 달을 하나도 모른다)
 * - ssari: 4월 흑싸리는 검은 잎, 7월 홍싸리는 붉은 잎(모르면: 둘을 「싸리」로만 알아 가리지 못한다)
 * - odd-picture: 11·12월에는 바탕이 다른 카드가 한 장씩 있다(모르면: 그 카드의 달을 모른다)
 * 광·열끗·띠·피(H2)
 * - gwang-mark: 「光」 표시가 있으면 동물·물건이 그려져도 광(모르면: 그림만 보고 열끗이라 한다)
 * - animal: 「光」 없이 동물·물건이 그려지면 열끗(모르면: 바탕만 있는 피로 본다)
 * - ribbon: 긴 끈이 그려지면 띠(모르면: 피로 본다)
 * - ssang-mark: 「쌍」 도장이 찍힌 피는 쌍피(모르면: 그냥 피로 본다)
 * - pi: 바탕 그림만 있으면 피(모르면: 어느 종류인지 정하지 못한다)
 * - gwang-months: 광이 있는 달(모르면: 어느 달에 광이 있는지 모른다)
 * - ribbon-months: 띠가 없는 달(모르면: 그 달에 무엇이 없는지 모른다)
 * 이름 있는 카드(H3)
 * - bigwang: 비광은 12월 비의 광(모르면: 광 가운데 어느 것인지 모른다)
 * - godori: 고도리 새는 2·4·8월 열끗뿐(모르면: 새가 그려진 카드를 모두 고도리로 고른다)
 * - gukjin: 국진은 9월 국화의 열끗(모르면: 열끗 가운데 어느 것인지 모른다)
 * - bitti: 12월 띠는 글씨 없는 붉은 끈이어도 초단이 아니다(모르면: 글씨 없는 붉은 띠를 모두 초단으로 고른다)
 * - cheongdan: 청단은 푸른 끈에 「청단」(모르면: 어느 띠인지 모른다)
 * - chodan-months: 초단은 4·5·7월(모르면: 어느 달인지 모른다)
 * 같은 달 짝(H4)
 * - same-month: 짝은 종류가 아니라 같은 달(모르면: 같은 종류끼리 짝으로 고른다)
 * - all-pairs: 같은 달이 여럿이면 모두 짝(모르면: 처음 찾은 하나만 고른다)
 * - bundle: 같은 달이 석 장 이상 모인 손패 묶음(모르면: 두 장 모인 달까지 묶음으로 센다)
 * - need-two: 뽕은 버린 카드와 같은 달을 두 장 이상 들어야 부른다(모르면: 한 장만 있어도 부를 수 있다고 본다)
 */
export type CardConcept =
  | "picture"
  | "ssari"
  | "odd-picture"
  | "gwang-mark"
  | "animal"
  | "ribbon"
  | "ssang-mark"
  | "pi"
  | "gwang-months"
  | "ribbon-months"
  | "bigwang"
  | "godori"
  | "gukjin"
  | "bitti"
  | "cheongdan"
  | "chodan-months"
  | "same-month"
  | "all-pairs"
  | "bundle"
  | "need-two";

export const CARD_CONCEPTS: readonly CardConcept[] = [
  "picture",
  "ssari",
  "odd-picture",
  "gwang-mark",
  "animal",
  "ribbon",
  "ssang-mark",
  "pi",
  "gwang-months",
  "ribbon-months",
  "bigwang",
  "godori",
  "gukjin",
  "bitti",
  "cheongdan",
  "chodan-months",
  "same-month",
  "all-pairs",
  "bundle",
  "need-two",
];

/** 아는 개념 묶음 */
export type Knows = ReadonlySet<CardConcept>;
export const FULL: Knows = new Set(CARD_CONCEPTS);
export const without = (concept: CardConcept): Knows =>
  new Set(CARD_CONCEPTS.filter((c) => c !== concept));

/** 숫자를 가린 카드를 보고 떠올리는 달 */
export function monthsSeen(card: HwatuCard, knows: Knows): readonly Month[] {
  if (!knows.has("picture")) return MONTHS;
  if (isOddPicture(card))
    return knows.has("odd-picture") ? [card.month] : MONTHS;
  if ((card.month === 4 || card.month === 7) && !knows.has("ssari"))
    return [4, 7];
  return [card.month];
}

/** 카드를 보고 떠올리는 종류 */
export function kindsSeen(card: HwatuCard, knows: Knows): readonly KindLabel[] {
  // 바탕만 있는 카드로 볼 때
  const plain = (): readonly KindLabel[] =>
    knows.has("pi") ? ["피"] : KIND_LABELS;
  switch (card.kind) {
    case "gwang":
      if (knows.has("gwang-mark")) return ["광"];
      // 광에도 학·장막·달·봉황·선비가 그려져 있다
      return knows.has("animal") ? ["열끗"] : plain();
    case "animal":
      return knows.has("animal") ? ["열끗"] : plain();
    case "ribbon":
      return knows.has("ribbon") ? ["띠"] : plain();
    case "pi":
      if (card.piValue === 2 && knows.has("ssang-mark")) return ["쌍피"];
      return plain();
  }
}

/* ───────────────────────── 퀴즈 ───────────────────────── */

/** 고르기 퀴즈가 고르는 것 */
export type PickWhat =
  | { kind: "set"; set: CardSet }
  /** 손패 카드 `hand`의 짝(바닥에서) */
  | { kind: "pair"; hand: string };

/**
 * 묻는 것. 답은 보기마다 하나씩 `Answer`로 적는다
 * - months: 숫자를 가린 카드(가·나…)는 각각 몇 월인가
 * - kind: 이 카드는 어느 종류인가
 * - lacks: 그 달 카드에 없는 종류는
 * - noGwang: 보기 달 가운데 광이 없는 달은
 * - pick: 표시한 카드 가운데 `what`인 것을 모두(없으면 빈 묶음)
 * - monthsOf: 그 묶음이 있는 달
 * - bundle: 손패에서 같은 달이 석 장 이상 모인 달
 * - call: 남이 `discard`를 버렸을 때 내 손패로 뽕을 부를 수 있나
 */
export type Ask =
  | { kind: "months"; cards: readonly string[] }
  | { kind: "kind"; card: string }
  | { kind: "lacks"; month: Month }
  | { kind: "noGwang" }
  | { kind: "pick"; cards: readonly string[]; what: PickWhat }
  | { kind: "monthsOf"; set: CardSet }
  | { kind: "bundle"; hand: readonly string[] }
  | { kind: "call"; discard: string; hand: readonly string[] };

export type Answer =
  | { kind: "months"; months: readonly Month[] }
  | { kind: "kind"; label: KindLabel }
  | { kind: "month"; month: Month }
  | { kind: "tags"; tags: readonly Tag[] }
  | { kind: "monthList"; months: readonly Month[] }
  | { kind: "yesNo"; yes: boolean };

export interface CardQuiz {
  concept: CardConcept;
  ask: Ask;
  options: readonly Answer[];
}

const sameList = <T>(a: readonly T[], b: readonly T[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

/** 표시 글자가 붙는 카드(고르기 퀴즈 차례대로) */
export function tagOf(cards: readonly string[], id: string): Tag {
  const i = cards.indexOf(id);
  const tag = TAGS[i];
  if (!tag) throw new Error(`표시 글자가 없는 카드: ${id}`);
  return tag;
}

/** 그 카드가 고르기 대상인지, 앎으로 떠올리는 값(참·거짓 가운데 어느 것이 될 수 있나) */
function pickSeen(
  what: PickWhat,
  card: HwatuCard,
  knows: Knows,
): readonly boolean[] {
  const both = [true, false];
  if (what.kind === "pair") {
    const hand = cardOf(what.hand);
    if (knows.has("same-month")) return [sameMonth(card.id, hand.id)];
    return [kindLabel(card) === kindLabel(hand)];
  }
  const truth = inSet(card, what.set);
  switch (what.set) {
    case "bigwang":
      return knows.has("bigwang")
        ? [truth]
        : card.kind === "gwang"
          ? both
          : [false];
    case "godori":
      return knows.has("godori") ? [truth] : [PICTURED[card.id]?.bird === true];
    case "gukjin":
      return knows.has("gukjin")
        ? [truth]
        : card.kind === "animal"
          ? both
          : [false];
    case "chodan":
      // 12월 띠도 글씨 없는 붉은 끈이다
      if (!knows.has("bitti") && inSet(card, "bitti")) return [true];
      return [truth];
    case "cheongdan":
      return knows.has("cheongdan")
        ? [truth]
        : card.kind === "ribbon"
          ? both
          : [false];
    default:
      return [truth];
  }
}

/** 손패에서 같은 달이 몇 장 이상 모이면 묶음으로 세나. 아는 풀이는 엔진(`naturalPpongMonths`)이 정한 장수 */
export function bundleMonths(hand: readonly string[], knows: Knows): Month[] {
  if (knows.has("bundle")) return naturalPpongMonths(hand);
  const counts = new Map<Month, number>();
  for (const id of hand) {
    const m = cardOf(id).month;
    counts.set(m, (counts.get(m) ?? 0) + 1);
  }
  return [...counts]
    .filter(([, n]) => n >= 2)
    .map(([m]) => m)
    .sort((a, b) => a - b);
}

/**
 * 남이 `discard`를 버렸을 때 내(0번) 손패 `hand`로 뽕을 부를 수 있나. 나이롱뽕 엔진이 실제로 나에게 응답 창을 여는지로 본다:
 * 1번 자리가 여섯 장(버릴 차례)에서 그 카드를 버린다
 */
export function engineCanCall(
  discard: string,
  hand: readonly string[],
): boolean {
  const used = new Set([discard, ...hand]);
  const filler = HWATU_DECK.map((c) => c.id).filter(
    (id) => !used.has(id) && !sameMonth(id, discard),
  );
  const theirs = [discard, ...filler.slice(0, 5)];
  const state = createNyrongppongScenario({
    hands: [[...hand], theirs],
    turn: 1,
  });
  const result = step(state, 1, { type: "discard", card: discard });
  if (!result.ok) throw new Error(result.error);
  return result.state.call?.responses.some((r) => r.seat === 0) === true;
}

/** 뽕을 부를 수 있다고 떠올리나 */
function callSeen(discard: string, hand: readonly string[], knows: Knows) {
  if (knows.has("same-month") && knows.has("need-two"))
    return engineCanCall(discard, hand);
  const d = cardOf(discard);
  const matching = hand.filter((id) =>
    knows.has("same-month")
      ? sameMonth(id, discard)
      : kindLabel(cardOf(id)) === kindLabel(d),
  ).length;
  return knows.has("need-two") ? engineNeed() <= matching : matching >= 1;
}

/** 엔진이 뽕 응답 창을 여는 가장 적은 같은 달 장수(1장부터 늘려 본다) */
export function engineNeed(): number {
  const discard = "07p";
  const same = HWATU_DECK.filter((c) => c.month === 7 && c.id !== discard).map(
    (c) => c.id,
  );
  const others = ["01p", "02p", "03p", "05p"];
  for (let k = 1; k <= same.length; k++)
    if (engineCanCall(discard, [...same.slice(0, k), ...others.slice(k - 1)]))
      return k;
  throw new Error("엔진이 뽕 응답 창을 열지 않는다");
}

/** 엔진이 묶음(자연뽕)으로 세는 가장 적은 같은 달 장수 */
export function engineBundle(): number {
  const four = HWATU_DECK.filter((c) => c.month === 4).map((c) => c.id);
  for (let k = 1; k <= four.length; k++)
    if (naturalPpongMonths(four.slice(0, k)).length > 0) return k;
  throw new Error("엔진이 묶음을 세지 않는다");
}

/** 보기가 앎과 어긋나지 않는가(판정). 단원의 정답과 시험이 함께 쓴다 */
export function fits(ask: Ask, answer: Answer, knows: Knows): boolean {
  switch (ask.kind) {
    case "months":
      return (
        answer.kind === "months" &&
        answer.months.length === ask.cards.length &&
        ask.cards.every((id, i) =>
          monthsSeen(cardOf(id), knows).includes(answer.months[i] as Month),
        )
      );
    case "kind":
      return (
        answer.kind === "kind" &&
        kindsSeen(cardOf(ask.card), knows).includes(answer.label)
      );
    case "lacks": {
      if (answer.kind !== "kind") return false;
      if (!knows.has("ribbon-months")) return true;
      return !HWATU_DECK.some(
        (c) => c.month === ask.month && kindLabel(c) === answer.label,
      );
    }
    case "noGwang":
      return (
        answer.kind === "month" &&
        (!knows.has("gwang-months") ||
          !monthsIn("gwang").includes(answer.month))
      );
    case "pick": {
      if (answer.kind !== "tags") return false;
      const chosen = (id: string) => answer.tags.includes(tagOf(ask.cards, id));
      if (ask.what.kind === "pair" && !knows.has("all-pairs")) {
        // 처음 찾은 짝 하나에서 멈춘다(짝이 없으면 빈 묶음)
        const full = new Set(knows);
        full.add("all-pairs");
        const first = ask.cards.find((id) =>
          pickSeen(ask.what, cardOf(id), full).includes(true),
        );
        return sameList(answer.tags, first ? [tagOf(ask.cards, first)] : []);
      }
      return ask.cards.every((id) =>
        pickSeen(ask.what, cardOf(id), knows).includes(chosen(id)),
      );
    }
    case "monthsOf":
      return (
        answer.kind === "monthList" &&
        (!knows.has(conceptOfMonths(ask.set)) ||
          sameList(answer.months, monthsIn(ask.set)))
      );
    case "bundle":
      return (
        answer.kind === "monthList" &&
        sameList(answer.months, bundleMonths(ask.hand, knows))
      );
    case "call":
      return (
        answer.kind === "yesNo" &&
        answer.yes === callSeen(ask.discard, ask.hand, knows)
      );
  }
}

/** 달 목록을 묻는 퀴즈가 기대는 개념 */
function conceptOfMonths(set: CardSet): CardConcept {
  if (set === "chodan") return "chodan-months";
  if (set === "gwang") return "gwang-months";
  throw new Error(`달 목록 개념이 없는 묶음: ${set}`);
}

/** 앎과 어긋나지 않는 보기 번호들 */
export function fittingOptions(quiz: CardQuiz, knows: Knows): number[] {
  return quiz.options.flatMap((o, i) => (fits(quiz.ask, o, knows) ? [i] : []));
}

/** 정답 번호: 모든 개념을 아는 풀이와 어긋나지 않는 보기가 꼭 하나여야 한다 */
export function answerIndex(quiz: CardQuiz): number {
  const fit = fittingOptions(quiz, FULL);
  if (fit.length !== 1)
    throw new Error(
      `정답이 하나가 아니다: ${JSON.stringify(quiz.ask)} → ${fit}`,
    );
  return fit[0] as number;
}

/* ───────────────────────── 글 속 숫자 ───────────────────────── */

/**
 * 글에 들어가는 숫자 하나와 그 근거. `shown`이 보일 값이다(시험이 카드 자료·엔진으로 다시 센다).
 * - total: 화투 카드 전체 장수 · span: 달의 범위 · perMonth: 한 달 카드 장수
 * - count: 묶음 장수 · monthsOf: 묶음 카드가 있는 달 · monthsWithout: 묶음 카드가 없는 달
 * - month: 달 이름(「3월 벚꽃」의 3월) · range: 설명 쪽이 늘어놓는 달 범위(그림의 줄과 같아야 한다)
 * - floorMax: 손패에 한 장을 쥐었을 때 바닥에 있을 수 있는 같은 달 장수의 끝(한 달 장수 − 1)
 * - bundle: 엔진이 묶음(자연뽕)으로 세는 가장 적은 같은 달 장수 · need: 엔진이 뽕 응답 창을 여는 가장 적은 같은 달 장수
 * - held: 손패 `hand`에 든 `month`월 카드 장수
 */
export type CardFact =
  | { kind: "total" | "span" | "perMonth" | "floorMax"; shown: string }
  | {
      kind: "count" | "monthsOf" | "monthsWithout";
      set: CardSet;
      shown: string;
    }
  | { kind: "month"; month: Month; shown: string }
  | { kind: "range"; from: Month; to: Month; shown: string }
  | { kind: "bundle" | "need"; shown: string }
  | { kind: "held"; hand: readonly string[]; month: Month; shown: string };

/** 근거 항목을 글에 넣는 꼴: 대상 이름 + 값 */
export function toldCard(fact: CardFact): string {
  switch (fact.kind) {
    case "total":
      return `화투 카드는 모두 **${fact.shown}**`;
    case "span":
      return `달은 **${fact.shown}**`;
    case "perMonth":
      return `달마다 **${fact.shown}**`;
    case "floorMax":
      return `바닥의 같은 달은 많아야 **${fact.shown}**`;
    case "count":
      return `${topic(SET_NAMES[fact.set])} 모두 **${fact.shown}**`;
    case "monthsOf":
      return `${subj(SET_NAMES[fact.set])} 있는 달은 **${fact.shown}**`;
    case "monthsWithout":
      return `${subj(SET_NAMES[fact.set])} 없는 달은 **${fact.shown}**`;
    case "month":
      return `**${fact.shown} ${MONTH_NAMES[fact.month]}**`;
    case "range":
      return fact.shown;
    case "bundle":
      return `같은 달 **${fact.shown}** 이상`;
    case "need":
      return `같은 달 카드를 **${fact.shown}** 이상`;
    case "held":
      return `손패의 ${fact.month}월 카드는 **${fact.shown}**`;
  }
}

/** 달 목록 글(「1·3·8월」) */
export const monthList = (months: readonly number[]) => `${months.join("·")}월`;
