/*
 * 고스톱 「점수 세기」 문제(docs/60-curriculum-gostop.md 4절 ②, G3)의 판정과 글 속 숫자.
 *
 * - 문제마다 가르치는 개념(`ScoreConcept`)을 적는다. 판정 `scoreWith`는 「아는 개념 묶음」으로 먹은 패 점수를 센다.
 *   모든 개념을 알면 엔진 `scoreCaptured`(이 사이트 기본 설정, 국진 「유리하게」)와 같은 값을 내고(시험이 본다),
 *   개념 하나를 모르면 그 개념 대신 흔히 하는 셈(경계 한 장 어긋남, 쌍피를 한 장으로 등)으로 센다.
 * - 정답은 모든 개념을 아는 셈과 같은 보기 하나다(`scoreAnswer`). 시험은 같은 판정으로 개념 하나만 모르는 셈이
 *   다른 보기를 고르는지 본다.
 * - 글 속 숫자는 손으로 적지 않는다. 근거 항목(`ScoreFact`)이 「대상 이름 + 값」으로 채우고 시험이 엔진으로 다시 센다.
 */
import {
  GUKJIN,
  type ScoreBreakdown,
  scoreCaptured,
} from "@game/gostop-engine";
import {
  CHEONGDAN,
  CHODAN,
  cardOf,
  GODORI,
  HONGDAN,
  HWATU_DECK,
  hasAll,
} from "@game/hwatu";

import { PICTURED } from "@/hwatu/learn/card-quiz";
import { obj, ro, subj, topic } from "@/lib/josa";

import { DEFAULT_GUKJIN, GUKJIN_INFO } from "../settings";

/* ───────────────────────── 이름 ───────────────────────── */

/** 장수로 점수가 나는 네 갈래 */
export type Kind = "gwang" | "animal" | "ribbon" | "pi";
export const KINDS: readonly Kind[] = ["gwang", "animal", "ribbon", "pi"];
/** 정해진 카드 묶음을 다 모으면 나는 점수(약) */
export type Yak = "godori" | "hongdan" | "cheongdan" | "chodan";
export const YAKS: readonly Yak[] = [
  "godori",
  "hongdan",
  "cheongdan",
  "chodan",
];
/** 묻는 점수: 한 갈래, 또는 모두 */
export type Part = Kind | "total";

export const KIND_NAME: Record<Kind, string> = {
  gwang: "광",
  animal: "열끗",
  ribbon: "띠",
  pi: "피",
};
export const YAK_NAME: Record<Yak, string> = {
  godori: "고도리",
  hongdan: "홍단",
  cheongdan: "청단",
  chodan: "초단",
};

/** 약 카드 묶음 */
export const YAK_CARDS: Record<Yak, readonly string[]> = {
  godori: GODORI,
  hongdan: HONGDAN,
  cheongdan: CHEONGDAN,
  chodan: CHODAN,
};

/** 비광·비띠(12월) */
export const BIGWANG = "12g";
export const BITTI = "12r";

/** 옵션 화면 국진 기본값(gostop/settings.ts)과 그 이름 */
export { DEFAULT_GUKJIN };
export const DEFAULT_GUKJIN_LABEL: string =
  GUKJIN_INFO.find((g) => g.value === DEFAULT_GUKJIN)?.label ?? "";

/** 이 단원이 쓰는 점수 셈(엔진, 기본 설정) */
export const engineScore = (cards: readonly string[]): ScoreBreakdown =>
  scoreCaptured(cards, DEFAULT_GUKJIN);

/* ───────────────────────── 개념과 아는 셈 ───────────────────────── */

/**
 * 문제가 가르치는 개념과, 모르면 하는 셈
 * 광
 * - gwang-min: 광은 석 장부터 점수가 난다(모르면: 광 한 장에 1점씩, 두 장이면 2점)
 * - bigwang: 비광이 섞인 광 석 장은 2점(모르면: 3점)
 * - gwang-four: 광 넉 장은 비광이 섞여도 4점(모르면: 비광 때문에 한 점 덜어 3점)
 * - gwang-five: 광 다섯 장은 15점(모르면: 장수대로 5점)
 * 열끗·띠·피
 * - five-start: 열끗·띠는 다섯 장째에 1점(모르면: 한 장 어긋나 넉 장째에 1점)
 * - ten-start: 피는 열 장째에 1점(모르면: 한 장 어긋나 아홉 장째에 1점)
 * - plus-one: 그 뒤 한 장 더할 때마다 1점씩 오른다(모르면: 장수가 늘어도 1점)
 * - ssangpi: 쌍피 한 장은 피 두 장(모르면: 한 장으로 센다)
 * 약
 * - godori: 고도리 새 셋을 모으면 5점(모르면: 약 점수를 더하지 않는다)
 * - godori-birds: 고도리 새는 2·4·8월뿐(모르면: 새가 그려진 카드 셋이면 고도리로 센다)
 * - dan: 홍단·청단·초단 석 장을 모으면 3점(모르면: 단 점수를 더하지 않는다)
 * - bitti: 비띠는 어느 단에도 들지 않는다(모르면: 글씨 없는 붉은 끈이라 초단으로 센다)
 * - overlap: 약을 이룬 카드도 장수에 든다(모르면: 약을 이룬 카드를 장수에서 뺀다)
 * 국진
 * - gukjin: 기본 설정 「국진은 유리하게」는 열끗·쌍피 가운데 점수가 더 나는 쪽(모르면: 늘 열끗)
 * - gukjin-once: 국진은 한쪽으로만 센다(모르면: 열끗과 쌍피에 함께 넣는다)
 */
export type ScoreConcept =
  | "gwang-min"
  | "bigwang"
  | "gwang-four"
  | "gwang-five"
  | "five-start"
  | "ten-start"
  | "plus-one"
  | "ssangpi"
  | "godori"
  | "godori-birds"
  | "dan"
  | "bitti"
  | "overlap"
  | "gukjin"
  | "gukjin-once";

export const SCORE_CONCEPTS: readonly ScoreConcept[] = [
  "gwang-min",
  "bigwang",
  "gwang-four",
  "gwang-five",
  "five-start",
  "ten-start",
  "plus-one",
  "ssangpi",
  "godori",
  "godori-birds",
  "dan",
  "bitti",
  "overlap",
  "gukjin",
  "gukjin-once",
];

export type Knows = ReadonlySet<ScoreConcept>;
export const FULL: Knows = new Set(SCORE_CONCEPTS);
export const knowingWithout = (...missing: ScoreConcept[]): Knows =>
  new Set(SCORE_CONCEPTS.filter((c) => !missing.includes(c)));

/** 아는 셈으로 낸 점수(갈래마다와 모두) */
export interface Tally {
  gwang: number;
  animal: number;
  ribbon: number;
  pi: number;
  godori: number;
  hongdan: number;
  cheongdan: number;
  chodan: number;
  total: number;
}

/** 새가 그려진 카드(학·꾀꼬리·두견새·기러기·봉황·제비, 카드 그림 자료) */
const BIRD_PICTURED = HWATU_DECK.filter(
  (c) => PICTURED[c.id]?.bird === true,
).map((c) => c.id);

/** 열끗·띠·피: `start`장째에 1점, 그 뒤 한 장마다 +1 */
function lineScore(
  n: number,
  start: number,
  knowsStart: boolean,
  knowsPlus: boolean,
): number {
  const from = knowsStart ? start : start - 1;
  if (n < from) return 0;
  return knowsPlus ? n - from + 1 : 1;
}

function gwangScore(ids: readonly string[], knows: Knows): number {
  const n = ids.length;
  const bi = ids.includes(BIGWANG);
  if (n >= 5) return knows.has("gwang-five") ? 15 : n;
  if (n === 4)
    return bi && knows.has("bigwang") && !knows.has("gwang-four") ? 3 : 4;
  if (n === 3) return bi && knows.has("bigwang") ? 2 : 3;
  return knows.has("gwang-min") ? 0 : n;
}

/** 약을 이룬 카드(아는 셈으로) */
function yakCards(ids: readonly string[], knows: Knows): Record<Yak, string[]> {
  const out: Record<Yak, string[]> = {
    godori: [],
    hongdan: [],
    cheongdan: [],
    chodan: [],
  };
  if (knows.has("godori")) {
    if (knows.has("godori-birds")) {
      if (hasAll(ids, GODORI)) out.godori = [...GODORI];
    } else {
      const birds = ids.filter((id) => BIRD_PICTURED.includes(id));
      if (birds.length >= 3) out.godori = birds;
    }
  }
  if (knows.has("dan")) {
    if (hasAll(ids, HONGDAN)) out.hongdan = [...HONGDAN];
    if (hasAll(ids, CHEONGDAN)) out.cheongdan = [...CHEONGDAN];
    const cho = knows.has("bitti") ? [...CHODAN] : [...CHODAN, BITTI];
    const got = ids.filter((id) => cho.includes(id));
    if (got.length >= 3) out.chodan = got;
  }
  return out;
}

/**
 * 아는 개념만으로 센 먹은 패 점수. 모든 개념을 알면 엔진 `scoreCaptured`(국진 「유리하게」)와 같다
 */
export function scoreWith(ids: readonly string[], knows: Knows): Tally {
  const cards = ids.map(cardOf);
  const gwangs = cards.filter((c) => c.kind === "gwang").map((c) => c.id);
  const animals = cards.filter((c) => c.kind === "animal" && c.id !== GUKJIN);
  const ssang = knows.has("ssangpi") ? 2 : 1;
  const pis = cards
    .filter((c) => c.kind === "pi")
    .reduce((n, c) => n + (c.piValue === 2 ? ssang : 1), 0);
  const yaks = yakCards(ids, knows);
  const yakScore: Record<Yak, number> = {
    godori: yaks.godori.length > 0 ? 5 : 0,
    hongdan: yaks.hongdan.length > 0 ? 3 : 0,
    cheongdan: yaks.cheongdan.length > 0 ? 3 : 0,
    chodan: yaks.chodan.length > 0 ? 3 : 0,
  };
  // 약을 이룬 카드를 장수에서 빼는 셈(overlap을 모를 때)
  const inYak = new Set(YAKS.flatMap((y) => yaks[y]));
  const counted = (id: string) => knows.has("overlap") || !inYak.has(id);
  const animalN = animals.filter((c) => counted(c.id)).length;
  const ribbonN = cards.filter(
    (c) => c.kind === "ribbon" && counted(c.id),
  ).length;

  const tally = (a: number, p: number): Tally => {
    const out: Tally = {
      gwang: gwangScore(gwangs, knows),
      animal: lineScore(a, 5, knows.has("five-start"), knows.has("plus-one")),
      ribbon: lineScore(
        ribbonN,
        5,
        knows.has("five-start"),
        knows.has("plus-one"),
      ),
      pi: lineScore(p, 10, knows.has("ten-start"), knows.has("plus-one")),
      ...yakScore,
      total: 0,
    };
    out.total =
      out.gwang +
      out.animal +
      out.ribbon +
      out.pi +
      out.godori +
      out.hongdan +
      out.cheongdan +
      out.chodan;
    return out;
  };

  if (!ids.includes(GUKJIN) || !knows.has("gukjin")) {
    const cup = ids.includes(GUKJIN) ? 1 : 0;
    return tally(animalN + cup, pis);
  }
  if (!knows.has("gukjin-once")) return tally(animalN + 1, pis + ssang);
  const asAnimal = tally(animalN + 1, pis);
  const asPi = tally(animalN, pis + ssang);
  return asPi.total > asAnimal.total ? asPi : asAnimal;
}

export const pickPart = (tally: Tally, part: Part): number => tally[part];

/* ───────────────────────── 문제 ───────────────────────── */

/** 먹은 패 `cards`의 `part` 점수를 묻는다 */
export interface ScoreAsk {
  cards: readonly string[];
  part: Part;
}

export interface ScoreQuiz {
  concept: ScoreConcept;
  ask: ScoreAsk;
  /** 보기(점수) */
  options: readonly number[];
  /** 풀이 글이 어느 갈래·약을 짚는지(경계를 짚는 개념) */
  on?: Kind | Yak;
}

/** 판정: 그 앎으로 센 점수가 보기와 같은가. 단원 정답과 시험이 함께 쓴다 */
export const scoreFits = (
  ask: ScoreAsk,
  option: number,
  knows: Knows,
): boolean => pickPart(scoreWith(ask.cards, knows), ask.part) === option;

export function fittingScores(quiz: ScoreQuiz, knows: Knows): number[] {
  return quiz.options.flatMap((o, i) =>
    scoreFits(quiz.ask, o, knows) ? [i] : [],
  );
}

/** 정답 번호: 모든 개념을 아는 셈과 같은 보기가 꼭 하나여야 한다 */
export function scoreAnswer(quiz: ScoreQuiz): number {
  const fit = fittingScores(quiz, FULL);
  if (fit.length !== 1)
    throw new Error(
      `정답이 하나가 아니다: ${JSON.stringify(quiz.ask)} → ${fit}`,
    );
  return fit[0] as number;
}

/* ───────────────────────── 글 속 숫자 ───────────────────────── */

/**
 * 글에 들어가는 숫자 하나와 그 근거. `shown`이 보일 값이다(시험이 엔진으로 다시 센다).
 * 규칙(설명 쪽)
 * - start: 갈래 `part`가 몇 장부터 점수가 나나
 * - rule: 먹은 패 `sample`의 `part` 장수(`count`)와 점수(`shown`). 비광이 섞이면 「비광이 섞인」을 붙인다
 * - step: 점수가 난 뒤 `part` 한 장 더할 때마다 오르는 점수
 * - ssang: 쌍피 한 장을 피 몇 장으로 세나
 * - yak: 약 `yak` 점수
 * - months: 묶음 카드가 있는 달
 * 풀이(문제의 먹은 패 `cards`, 엔진이 센 값)
 * - tally: `part` 장수(`count`)와 점수(`shown`) · yakDone: 이룬 약 점수 · total: 모두 더한 점수
 * - gukjinAs: 국진을 `as`로 셀 때 모두 더한 점수 · gukjinPick: 엔진이 국진을 무엇으로 셌나
 * - piParts: 피 장수를 보통 피·쌍피(피 몇 장)·국진(쌍피로 셀 때)으로 나눈 셈 · missing: 약 `yak` 카드 가운데 없는 달
 */
export type MonthSet = Yak | "bitti" | "gukjin" | "bigwang" | "otherBirds";
export type ScoreFact =
  | { kind: "start"; part: Kind; shown: string }
  | {
      kind: "rule";
      part: Kind;
      sample: readonly string[];
      count: string;
      shown: string;
    }
  | { kind: "step"; part: Kind; shown: string }
  | { kind: "ssang"; shown: string }
  | { kind: "yak"; yak: Yak; shown: string }
  | { kind: "months"; set: MonthSet; shown: string }
  | {
      kind: "tally";
      cards: readonly string[];
      part: Kind;
      count: string;
      shown: string;
    }
  | { kind: "yakDone"; cards: readonly string[]; yak: Yak; shown: string }
  | { kind: "total"; cards: readonly string[]; shown: string }
  | {
      kind: "gukjinAs";
      cards: readonly string[];
      as: "animal" | "pi";
      shown: string;
    }
  | { kind: "gukjinPick"; cards: readonly string[]; shown: string }
  | {
      kind: "piParts";
      cards: readonly string[];
      plain: string;
      ssang?: { count: string; as: string };
      cup?: string;
      shown: string;
    }
  | { kind: "missing"; cards: readonly string[]; yak: Yak; shown: string };

const MONTH_SET_NAME: Record<MonthSet, string> = {
  ...YAK_NAME,
  bitti: "비띠",
  gukjin: "국진",
  bigwang: "비광",
  otherBirds: "새가 그려진 다른",
};

/** 고도리가 아닌, 새가 그려진 카드(학·봉황·제비) */
export const OTHER_BIRDS = BIRD_PICTURED.filter(
  (id) => !(GODORI as readonly string[]).includes(id),
);

/** 광 석·넉 장일 때 비광이 있는지 붙이는 말(다섯 장은 늘 비광이 들어 있어 붙이지 않는다) */
function gwangPrefix(cards: readonly string[]): string {
  const n = cards.filter((id) => cardOf(id).kind === "gwang").length;
  if (n !== 3 && n !== 4) return "";
  return cards.includes(BIGWANG) ? "비광이 섞인 " : "비광 없는 ";
}
export const AS_NAME = { animal: "열끗", pi: "쌍피" } as const;

/** 근거 항목을 글에 넣는 꼴: 대상 이름 + 값 */
export function toldScore(fact: ScoreFact): string {
  switch (fact.kind) {
    case "start":
      // 「점수가 난다」는 고·스톱을 묻는 점수에 닿는다는 뜻으로 따로 가르쳐 「점수가 생겨요」로 쓴다
      return `${topic(KIND_NAME[fact.part])} **${fact.shown}**부터 점수가 생겨요`;
    case "rule": {
      const pre = fact.part === "gwang" ? gwangPrefix(fact.sample) : "";
      return `${pre}${KIND_NAME[fact.part]} **${fact.count}**이면 **${fact.shown}**`;
    }
    case "step":
      return `한 장 늘 때마다 **${fact.shown}**`;
    case "ssang":
      return `쌍피 한 장은 피 **${fact.shown}**`;
    case "yak":
      return `${YAK_NAME[fact.yak]} **${fact.shown}**`;
    case "months":
      return `${MONTH_SET_NAME[fact.set]} 카드는 **${fact.shown}**`;
    case "tally": {
      const pre = fact.part === "gwang" ? gwangPrefix(fact.cards) : "";
      return `${pre}${KIND_NAME[fact.part]} ${topic(`**${fact.count}**`)} **${fact.shown}**`;
    }
    case "piParts": {
      const pieces = [
        `보통 피 **${fact.plain}**`,
        ...(fact.ssang
          ? [`쌍피 **${fact.ssang.count}**(피 **${fact.ssang.as}**)`]
          : []),
        ...(fact.cup ? [`쌍피로 센 국진(피 **${fact.cup}**)`] : []),
      ];
      return `피는 ${obj(pieces.join(", "))} 더해 **${fact.shown}**`;
    }
    case "missing":
      return `${YAK_NAME[fact.yak]} 카드 가운데 ${subj(`**${fact.shown}**`)} 없어`;
    case "yakDone":
      return `${YAK_NAME[fact.yak]} **${fact.shown}**`;
    case "total":
      return `모두 **${fact.shown}**`;
    case "gukjinAs":
      return `국진을 ${ro(AS_NAME[fact.as])} 세면 모두 **${fact.shown}**`;
    case "gukjinPick":
      return `국진은 **${fact.shown}**`;
  }
}

/** 달 목록 글(「2·4·8월」) */
export const monthList = (ids: readonly string[]) =>
  `${[...new Set(ids.map((id) => cardOf(id).month))].sort((a, b) => a - b).join("·")}월`;

const points = (n: number) => `${n}점`;
const cardsOfKind = (part: Kind) =>
  HWATU_DECK.filter(
    (c) => c.kind === part && c.id !== GUKJIN && c.piValue !== 2,
  ).map((c) => c.id);

/**
 * 국진을 쌍피(피 두 장)로 셀 때의 점수. 엔진은 이 셈만 따로 내보이지 않아(`scoreCaptured`는 고른 쪽만 돌려준다),
 * 국진 대신 먹지 않은 보통 피 두 장을 넣어 「열끗만」으로 센다. 보통 피 22장 가운데 21장 넘게 먹은 장면은
 * 넣을 피가 모자라 셈이 틀리므로 멈춘다
 */
export function scoreAsPi(cards: readonly string[]): ScoreBreakdown {
  const plain = cardsOfKind("pi").filter((id) => !cards.includes(id));
  if (plain.length < 2)
    throw new Error(`국진을 쌍피로 셀 보통 피가 모자란다: ${cards.join(" ")}`);
  const swapped = [
    ...cards.filter((id) => id !== GUKJIN),
    ...plain.slice(0, 2),
  ];
  return scoreCaptured(swapped, "animal");
}

/** 근거 항목 만들기(값은 엔진으로 센다) */
export const scoreFact = {
  /** `part` 카드(비광·쌍피·국진 빼고)를 한 장씩 더해 처음 점수가 나는 장수 */
  start: (part: Kind): ScoreFact => {
    const all = cardsOfKind(part).filter((id) => id !== BIGWANG);
    const n = all.findIndex(
      (_, i) => engineScore(all.slice(0, i + 1))[part] > 0,
    );
    return { kind: "start", part, shown: `${n + 1}장` };
  },
  rule: (part: Kind, sample: readonly string[]): ScoreFact => {
    const b = engineScore(sample);
    return {
      kind: "rule",
      part,
      sample,
      count: `${b.counts[part]}장`,
      shown: points(b[part]),
    };
  },
  /** 점수가 처음 난 장수에서 한 장 더할 때 오르는 점수 */
  step: (part: Kind): ScoreFact => {
    const all = cardsOfKind(part).filter((id) => id !== BIGWANG);
    const n = all.findIndex(
      (_, i) => engineScore(all.slice(0, i + 1))[part] > 0,
    );
    const gain =
      engineScore(all.slice(0, n + 2))[part] -
      engineScore(all.slice(0, n + 1))[part];
    return { kind: "step", part, shown: points(gain) };
  },
  ssang: (): ScoreFact => ({
    kind: "ssang",
    shown: `${engineScore(["11d"]).counts.pi}장`,
  }),
  yak: (yak: Yak): ScoreFact => ({
    kind: "yak",
    yak,
    shown: points(engineScore(YAK_CARDS[yak])[yak]),
  }),
  months: (set: MonthSet): ScoreFact => ({
    kind: "months",
    set,
    shown: monthList(
      set === "bitti"
        ? [BITTI]
        : set === "gukjin"
          ? [GUKJIN]
          : set === "bigwang"
            ? [BIGWANG]
            : set === "otherBirds"
              ? OTHER_BIRDS
              : YAK_CARDS[set],
    ),
  }),
  /** 피 장수 나누기(엔진이 국진을 쌍피로 셌으면 국진도) */
  piParts: (cards: readonly string[]): ScoreFact => {
    const b = engineScore(cards);
    const pis = cards.map(cardOf).filter((c) => c.kind === "pi");
    const ssang = pis.filter((c) => c.piValue === 2);
    const plainCount = pis.length - ssang.length;
    const ssangAs = engineScore(ssang.map((c) => c.id)).counts.pi;
    return {
      kind: "piParts",
      cards,
      plain: `${plainCount}장`,
      ...(ssang.length > 0
        ? { ssang: { count: `${ssang.length}장`, as: `${ssangAs}장` } }
        : {}),
      ...(b.gukjinAsPi
        ? { cup: `${b.counts.pi - plainCount - ssangAs}장` }
        : {}),
      shown: `${b.counts.pi}장`,
    };
  },
  missing: (cards: readonly string[], yak: Yak): ScoreFact => ({
    kind: "missing",
    cards,
    yak,
    shown: monthList(YAK_CARDS[yak].filter((id) => !cards.includes(id))),
  }),
  tally: (cards: readonly string[], part: Kind): ScoreFact => {
    const b = engineScore(cards);
    return {
      kind: "tally",
      cards,
      part,
      count: `${b.counts[part]}장`,
      shown: points(b[part]),
    };
  },
  yakDone: (cards: readonly string[], yak: Yak): ScoreFact => ({
    kind: "yakDone",
    cards,
    yak,
    shown: points(engineScore(cards)[yak]),
  }),
  total: (cards: readonly string[]): ScoreFact => ({
    kind: "total",
    cards,
    shown: points(engineScore(cards).total),
  }),
  gukjinAs: (cards: readonly string[], as: "animal" | "pi"): ScoreFact => ({
    kind: "gukjinAs",
    cards,
    as,
    shown: points(
      (as === "pi" ? scoreAsPi(cards) : scoreCaptured(cards, "animal")).total,
    ),
  }),
  gukjinPick: (cards: readonly string[]): ScoreFact => ({
    kind: "gukjinPick",
    cards,
    shown: engineScore(cards).gukjinAsPi ? AS_NAME.pi : AS_NAME.animal,
  }),
};
