/*
 * 은하 한 바퀴 배우기 고급 「제철·달의 길·유성우」(docs/60-curriculum-galaxy.md 2절 고급, 3절 다음 차례).
 *
 * 정답은 손으로 쓰지 않는다. 문제는 모두 「내 차례를 마친 뒤 컴퓨터의 다음 차례」에 컴퓨터가 주사위로 굴려 내 별에 멈출 때를
 * 묻는다(공문 「계절 바꾸기」로 오면 이용료가 반값이라 질문이 굴림으로 좁힌다, 시험이 그 길을 엔진으로 견준다).
 * 그때의 계절·유성우의 밤은 엔진 `seasonFor`·`meteorFor`(그 차례의 돌림 번호), 달 자리는 차례마다 한 칸(엔진 `endTurn`)으로
 * 정하고, 이용료는 엔진 `rentOf`로 센다. 그 사이에 바뀌는 것은 내 차례뿐이고, 내 차례에 어떤 길(주사위·공문·사기)로 가도 그때의
 * 계절·달·이용료가 같은지는 시험이 엔진 `stepWithDice`·`step`으로 모든 길을 따라가 본다(`tutorial-seasons.test.ts`).
 * 퀴즈 정답·보기와 시험이 같은 판정 함수(`judge`)를 쓰고, 문제마다 가르치는 개념(`concept`)만 모르는 풀이(`CONCEPT_VARIANT`)로
 * 셈하면 답이 달라진다. 글 속 숫자는 모두 사실(`SkyFact`)이 「대상 이름 + 값」으로 채운다.
 */
import {
  BOARD_SIZE,
  meteorFor,
  moonGroup,
  NUMBERS,
  ownedInGroup,
  rentOf,
  round10,
  type ScenarioStar,
  seasonFor,
  sideOf,
  starAt,
  turnLimitOf,
} from "@game/galaxy-engine";

import { copula, obj, ra, ro, subj, topic, wa } from "@/lib/josa";
import { lazyLesson, once } from "@/tutorial/lazy-lesson";

import { money, SEASON_NAMES, squareName } from "./format";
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

type Step = GalaxyLesson["steps"][number];
type Quiz = Extract<Step, { kind: "quiz" }>;
type Explain = Extract<Step, { kind: "explain" }>;

/* ───────────── 사실: 글 속 숫자 ───────────── */

export type SkyFactKind =
  /** 몇째 차례(target "now" 지금·"next" 다음 돌림·"meteor" 유성우의 밤 첫 돌림, values: 차례) */
  | "round"
  /** 한 사람의 차례 수(target 사람 수 "2"·"4", values: 차례 수) */
  | "turns"
  /** 계절이 바뀌는 차례 수(target 사람 수, values: 차례 수) */
  | "period"
  /** 한 계절의 차례(target 사람 수, values: 계절 번호, 첫 차례, 끝 차례) */
  | "span"
  /** 이용료 비율(target 규칙 이름 single·complete·level2, values: 천분율) */
  | "pct"
  /** 배수(target "seasonal"·"meteor", values: 천분율) */
  | "times"
  /** 제철이면 적어도 더 내는 값(values: 값) */
  | "plus"
  /** 별 값(target 별 id, values: 값) */
  | "price"
  /**
   * 이용료(target 별 id, values: 이용료, 단, 주인이 가진 그 별자리 별 수, 돌림, 달 칸(없으면 −1), 유성우(1·0),
   * 셈 단계(0 정거장만, 1 제철·유성우까지, 2 달까지))
   */
  | "rent"
  /** 2단으로 올려 느는 이용료(target 별 id, values: 늘어난 값, 단, 별 수, 돌림, 달 칸, 유성우) */
  | "gain"
  /** 정거장 단(target "mine" 내 별의 지금 단·"up" 한 단 올린 단, values: 단) */
  | "level"
  /** 이용료를 반올림하는 단위(values: 단위) */
  | "unit"
  /** 넷이서 하는 판의 컴퓨터 자리(target "next" 다음 차례, values: 자리 번호) */
  | "seat";

export interface SkyFact {
  kind: SkyFactKind;
  target: string;
  values: number[];
  text: string;
}

/** 규칙 이름(사실의 target) → 천분율. 시험은 손으로 적은 표와 견준다 */
export const RULES = {
  single: NUMBERS.rent.single,
  pair: NUMBERS.rent.pair,
  complete: NUMBERS.rent.complete,
  level2: NUMBERS.rent.level2,
  seasonal: NUMBERS.seasonal,
  meteor: NUMBERS.meteor,
} as const;
export type RuleName = keyof typeof RULES;

const pct = (pm: number) => `${pm / 10}%`;
const ko = (id: string) => boardStar(id).star.ko;
const groupKo = (g: number) => TUTORIAL_BOARD.groups[g]?.ko ?? "";

/** 사실의 글 조각(대상 이름 + 값). 시험도 이 함수로 다시 만든 조각과 견준다 */
export function skyFactText(
  kind: SkyFactKind,
  target: string,
  values: readonly number[],
): string {
  const [a = 0, b = 0, c = 0] = values;
  switch (kind) {
    case "round":
      return `${a}차례째`;
    case "turns":
      return `${a}차례`;
    case "period":
      return `${a}차례마다`;
    case "span":
      return `${topic(SEASON_NAMES[a] ?? "")} ${b}~${c}차례째`;
    case "pct":
      return pct(a);
    case "times":
      return `${a / 1000}배`;
    case "plus":
    case "rent":
    case "gain":
      return money(a);
    case "price":
      return `${ko(target)}(${money(a)})`;
    case "level":
      return `${a}단`;
    case "unit":
      return `${a} 단위`;
    case "seat":
      return `컴퓨터 ${a}`;
  }
}

/** 이용료는 이 단위로 반올림한다(엔진 `round10`) */
export const ROUND_UNIT = 10;
const COUNT_WORD: Readonly<Record<number, string>> = {
  1: "한",
  2: "두",
  3: "세",
  4: "네",
};

class Facts {
  readonly list: SkyFact[] = [];
  add(kind: SkyFactKind, target: string, ...values: number[]): string {
    const text = skyFactText(kind, target, values);
    this.list.push({ kind, target, values, text });
    return text;
  }
}

/* ───────────── 그때의 판과 이용료 ───────────── */

/** 개념 하나만 모르는 풀이. 틀린 보기도 이 풀이로 낸다 */
export type Variant =
  /** 제철을 별이 놓인 변으로 정한다고 본다 */
  | "bySide"
  /** 사람 수와 상관없이 둘이서 하는 판처럼 9차례마다 계절이 바뀐다고 본다 */
  | "nineRounds"
  /** 달이 돌림마다 한 칸 간다고 본다(차례마다가 아니라) */
  | "moonPerRound"
  /** 다음 돌림에도 지금 계절이 이어진다고 본다 */
  | "seasonStays"
  /** 유성우의 밤이 마지막 한 차례뿐이라고 본다 */
  | "meteorLastOne"
  /** 유성우의 밤에도 제철 1.5배를 함께 곱한다고 본다 */
  | "meteorWithSeason"
  /** 단원 중심 개념을 모르는 풀이: 컴퓨터가 멈출 때도 지금 판(계절·달·유성우) 그대로라고 본다 */
  | "now";

/** 다음 차례(컴퓨터 차례)의 돌림 번호: 내가 돌림의 마지막 자리면 다음 돌림, 아니면 같은 돌림 */
export function nextRoundOf(scene: BoardScene): number {
  return (scene.round ?? 1) + (scene.last ? 1 : 0);
}

/** 내 차례를 마친 뒤 다음 차례의 판 사실(풀이에 따라). 맞는 값은 엔진 `seasonFor`·`meteorFor`와 차례마다 한 칸 가는 달 */
export function momentFacts(scene: BoardScene, variant?: Variant): SceneFacts {
  const now = sceneFacts(scene);
  if (variant === "now") return now;
  const rules = sceneRules(scene);
  const round = nextRoundOf(scene);
  const crossed = round !== (scene.round ?? 1);
  const season =
    variant === "seasonStays"
      ? now.season
      : variant === "nineRounds"
        ? seasonFor({ ...rules, players: 2 }, round)
        : seasonFor(rules, round);
  const meteor =
    variant === "meteorLastOne"
      ? rules.meteor && round === turnLimitOf(rules)
      : meteorFor(rules, round);
  const step = variant === "moonPerRound" ? (crossed ? 1 : 0) : 1;
  const moon = now.moon === null ? null : (now.moon + step) % BOARD_SIZE;
  return { ...now, season, meteor, moon };
}

/** 이 칸의 이용료(풀이에 따라). 맞는 값은 엔진 `rentOf` */
export function rentWith(
  facts: SceneFacts,
  square: number,
  variant?: Variant,
): number {
  const star = starAt(facts.board, square);
  if (!star) return 0;
  if (variant === "bySide") {
    const home = facts.board.groups[star.group]?.home ?? -1;
    const season =
      facts.season !== null && sideOf(square) === facts.season ? home : null;
    return rentOf({ ...facts, season }, square);
  }
  if (variant === "meteorWithSeason" && facts.meteor) {
    const seasonal = rentOf({ ...facts, meteor: false, moon: null }, square);
    const doubled = round10(seasonal, NUMBERS.meteor);
    return moonGroup(facts) === star.group
      ? Math.max(10, round10(doubled, NUMBERS.moonRent))
      : doubled;
  }
  return rentOf(facts, square);
}

/** 이 별의 정거장을 한 단 올린 판 */
export function raised(facts: SceneFacts, square: number): SceneFacts {
  const levels = [...facts.levels];
  levels[square] = (levels[square] ?? 1) + 1;
  return { ...facts, levels };
}

/** 2단으로 올리면 그때 느는 이용료(풀이에 따라) */
export function gainOf(
  scene: BoardScene,
  star: string,
  variant?: Variant,
): number {
  const m = momentFacts(scene, variant);
  const sq = squareOfStar(star);
  return rentWith(raised(m, sq), sq, variant) - rentWith(m, sq, variant);
}

/* ───────────── 문제 ───────────── */

export type Concept =
  /** 제철은 별이 놓인 변이 아니라 별자리로 정한다 */
  | "home"
  /** 계절은 판 길이(사람 수에 따라 다름)를 넷으로 나눈 구간마다 바뀐다 */
  | "period"
  /** 달은 누구든 차례를 마칠 때마다 한 칸 간다 */
  | "moonStep"
  /** 다음 구간의 첫 돌림부터 다음 계절 별자리가 제철이다 */
  | "nextSeason"
  /** 유성우의 밤은 마지막 두 차례다 */
  | "meteorLastTwo"
  /** 유성우의 밤에는 제철을 셈하지 않고 모두 2배다 */
  | "meteorReplaces";

export const CONCEPT_VARIANT: Readonly<Record<Concept, Variant>> = {
  home: "bySide",
  period: "nineRounds",
  moonStep: "moonPerRound",
  nextSeason: "seasonStays",
  meteorLastTwo: "meteorLastOne",
  meteorReplaces: "meteorWithSeason",
};

export type Ask =
  /** 다음 차례에 제철인 별자리(보기: 가을·겨울·봄·여름 별자리) */
  | { kind: "season" }
  /** 다음 차례에 컴퓨터가 이 별에 멈추면 내는 이용료 */
  | { kind: "rent"; star: string; wrong: Variant[] }
  /** 둘 가운데 하나를 2단으로 올리면 다음 차례에 이용료가 더 느는 별(보기: 첫 별, 둘째 별, 똑같이) */
  | { kind: "pick"; stars: [string, string] };

export interface SkyProblem {
  id: string;
  concept: Concept;
  ask: Ask;
  scene: BoardScene;
  quiz: Quiz;
  facts: SkyFact[];
}

/** 계절 번호 → 그 계절 별자리 이름(보기) */
export function seasonPairLabel(season: number): string {
  return TUTORIAL_BOARD.groups
    .filter((g) => g.home === season)
    .map((g) => g.ko)
    .join("·");
}
export const SEASON_OPTIONS = [0, 1, 2, 3].map(seasonPairLabel);
/**
 * 계절 번호 → 「페가수스자리와 안드로메다자리」(설명 문장). 문단 안 긴 가운뎃점 나열은 「·」 뒤에서 줄이 바뀌어,
 * 문장에서는 「와·과」로 잇는다
 */
export function seasonPairWords(season: number): string {
  const [a = "", b = ""] = TUTORIAL_BOARD.groups
    .filter((g) => g.home === season)
    .map((g) => g.ko);
  return `${wa(a)} ${b}`;
}
export const SAME_LABEL = "똑같이 늘어요";

/** 보기 값과 정답 차례. 퀴즈와 시험이 같이 쓴다 */
export function judge(
  scene: BoardScene,
  ask: Ask,
  variant?: Variant,
): { answer: number; values: number[] } {
  switch (ask.kind) {
    case "season":
      return {
        answer: momentFacts(scene, variant).season ?? -1,
        values: [0, 1, 2, 3],
      };
    case "rent": {
      const sq = squareOfStar(ask.star);
      const of = (v?: Variant) => rentWith(momentFacts(scene, v), sq, v);
      const values = [...new Set([of(), ...ask.wrong.map(of)])].sort(
        (a, b) => a - b,
      );
      return { answer: values.indexOf(of(variant)), values };
    }
    case "pick": {
      const [a, b] = ask.stars.map((s) => gainOf(scene, s, variant)) as [
        number,
        number,
      ];
      return { answer: a > b ? 0 : b > a ? 1 : 2, values: [0, 1, 2] };
    }
  }
}

/* ───────────── 해설 ───────────── */

/** 그 별의 이용료 셈 단계(엔진 `rentOf`에 판 사실을 하나씩 더해 센다) */
function stages(facts: SceneFacts, square: number): [number, number, number] {
  return [
    rentOf({ ...facts, season: null, meteor: false, moon: null }, square),
    rentOf({ ...facts, moon: null }, square),
    rentOf(facts, square),
  ];
}

/** 이용료 사실의 셈 맥락(단, 별 수, 돌림, 달 칸, 유성우) */
function context(facts: SceneFacts, square: number, round: number): number[] {
  const star = starAt(facts.board, square);
  const owner = facts.owners[square] ?? -1;
  return [
    facts.levels[square] ?? 1,
    star ? ownedInGroup(facts, owner, star.group) : 0,
    round,
    facts.moon ?? -1,
    facts.meteor ? 1 : 0,
  ];
}

/** 정거장 비율 글: 「1단이고 큰개자리 별을 하나 가져 별 값의 20%」 */
function rateText(f: Facts, facts: SceneFacts, square: number): string {
  const star = starAt(facts.board, square);
  const level = facts.levels[square] ?? 1;
  const g = star?.group ?? 0;
  if (level >= 2)
    return `${ra(f.add("level", "up", level))} 별 값의 ${f.add("pct", "level2", RULES.level2)}`;
  const owned = ownedInGroup(facts, facts.owners[square] ?? -1, g);
  const size = facts.board.groups[g]?.squares.length ?? 0;
  const one = f.add("level", "mine", level);
  return owned >= size
    ? `${one}이고 ${obj(groupKo(g))} 완성해 별 값의 ${f.add("pct", "complete", RULES.complete)}`
    : `${one}이고 ${groupKo(g)} 별을 하나 가져 별 값의 ${f.add("pct", "single", RULES.single)}`;
}

/** 그때 계절·유성우 한 문장: 「10차례째는 겨울이라 큰개자리가 제철이에요.」 */
function seasonLine(
  f: Facts,
  facts: SceneFacts,
  roundText: string,
  groups: readonly number[],
  brief = false,
): string {
  if (facts.meteor && brief) return `${topic(roundText)} 유성우의 밤이에요.`;
  if (facts.meteor)
    return `${topic(roundText)} 유성우의 밤이라 제철을 셈하지 않고, 정거장만 본 이용료의 ${obj(f.add("times", "meteor", RULES.meteor))} 내요.`;
  const season = facts.season ?? 0;
  const name = SEASON_NAMES[season] ?? "";
  const hot = groups.filter((g) => facts.board.groups[g]?.home === season);
  const cold = groups.filter((g) => facts.board.groups[g]?.home !== season);
  const parts: string[] = [];
  if (hot.length > 0) parts.push(`${subj(hot.map(groupKo).join("·"))} 제철이`);
  if (cold.length > 0)
    parts.push(`${topic(cold.map(groupKo).join("·"))} 제철이 아니`);
  return `${topic(roundText)} ${ra(name)} ${parts.join("고, ")}에요.`;
}

/** 이용료 셈 해설(그때 판 사실로). 마지막 값이 엔진 `rentOf`와 같은지는 시험이 본다 */
function rentWork(
  f: Facts,
  facts: SceneFacts,
  id: string,
  round: number,
): string {
  const sq = squareOfStar(id);
  const star = starAt(facts.board, sq);
  const g = star?.group ?? 0;
  const ctx = context(facts, sq, round);
  const [plain, seasonal, final] = stages(facts, sq);
  const lines = [
    `${topic(ko(id))} ${ra(rateText(f, facts, sq))} 정거장만 보면 ${copula(f.add("rent", id, plain, ...ctx, 0))}.`,
  ];
  const inSeason =
    !facts.meteor &&
    facts.season !== null &&
    facts.board.groups[g]?.home === facts.season;
  if (facts.meteor)
    lines.push(
      `유성우의 밤이라 ${obj(f.add("times", "meteor", RULES.meteor))} 해 ${copula(f.add("rent", id, seasonal, ...ctx, 1))}.`,
    );
  else if (inSeason) {
    const rate =
      (facts.levels[sq] ?? 1) >= 2
        ? "level2"
        : ownedInGroup(facts, facts.owners[sq] ?? -1, g) >= 3
          ? "complete"
          : "single";
    const exact = round10(star?.value ?? 0, RULES[rate], RULES.seasonal);
    if (exact === seasonal)
      lines.push(
        `제철이라 별 값에 ${wa(f.add("pct", rate, RULES[rate]))} ${obj(f.add("times", "seasonal", RULES.seasonal))} 함께 곱해 반올림하면 ${copula(f.add("rent", id, seasonal, ...ctx, 1))}.`,
      );
    else
      lines.push(
        `제철이면 적어도 ${obj(f.add("plus", "", NUMBERS.seasonalMin))} 더 내서 ${copula(f.add("rent", id, seasonal, ...ctx, 1))}.`,
      );
  }
  if (final !== seasonal) {
    const moonStar = starAt(facts.board, facts.moon ?? -1)?.star.ko ?? "";
    lines.push(
      `달이 ${moonStar} 위에 있어 ${groupKo(g)} 이용료는 절반을 ${ro(f.add("unit", "", ROUND_UNIT))} 반올림한 ${copula(f.add("rent", id, final, ...ctx, 2))}.`,
    );
  }
  return lines.join(" ");
}

/* ───────────── 문제 목록 ───────────── */

interface Spec {
  id: string;
  concept: Concept;
  ask: Ask;
  players?: 4;
  round: number;
  /** 내가 돌림의 마지막 자리인가(내 차례를 마치면 다음 돌림) */
  last: boolean;
  meteor?: boolean;
  /** 내 우주선, 컴퓨터 우주선 자리 */
  positions: number[];
  stars: ScenarioStar[];
  question: (f: Facts, scene: BoardScene) => string;
}

const BOT_START = 24;
const mineAll = (level: number, ...groups: string[]): ScenarioStar[] =>
  groups.flatMap((id) =>
    boardGroup(id).squares.map((square) => ({ square, owner: 0, level })),
  );
const price = (f: Facts, id: string) => f.add("price", id, boardStar(id).value);

/** 질문 첫머리: 몇이서 하는 판 몇째 차례, 내가 마지막 자리면 다음 돌림 */
function lead(f: Facts, spec: Spec): string {
  const who = spec.players === 4 ? "넷이서" : "둘이서";
  const board = spec.meteor
    ? `유성우의 밤을 켠 ${who} 하는 기본 판`
    : `${who} 하는 기본 판`;
  const now = f.add("round", "now", spec.round);
  if (!spec.last) return `${board} ${now}, 내 차례예요.`;
  // 넷이서 하는 판은 내 다음 자리가 다음 돌림 첫 차례다
  const first =
    spec.players === 4 ? subj(f.add("seat", "next", 1)) : "컴퓨터가";
  return `${board} ${now}이고, 이 돌림은 내가 가장 늦게 해요. 내 차례를 마치면 다음 돌림인 ${subj(f.add("round", "next", spec.round + 1))} 시작돼 ${first} 먼저 해요.`;
}

/** 그 차례의 계절 이름(엔진 `seasonFor`로) */
const seasonNow = (scene: BoardScene) =>
  SEASON_NAMES[sceneFacts(scene).season ?? 0] ?? "";
const seasonNext = (scene: BoardScene) =>
  SEASON_NAMES[momentFacts(scene).season ?? 0] ?? "";
/** 지금 달이 있는 칸 이름과 그다음 칸의 별 */
const moonHere = (scene: BoardScene) =>
  squareName(TUTORIAL_BOARD, sceneFacts(scene).moon ?? 0);
/** 「다음 차례에 달은 ○○에 있어요.」(달 자리를 묻지 않는 문제가 그림 말고 글로도 알린다) */
const moonLine = (scene: BoardScene) => {
  const sq = momentFacts(scene).moon ?? 0;
  const star = starAt(TUTORIAL_BOARD, sq);
  const place = star
    ? `${groupKo(star.group)}의 ${star.star.ko} 위`
    : squareName(TUTORIAL_BOARD, sq);
  return `컴퓨터가 멈출 다음 차례에 달은 ${place}에 있어요.`;
};
const moonNextStar = (scene: BoardScene) => {
  const sq = momentFacts(scene).moon ?? 0;
  const star = starAt(TUTORIAL_BOARD, sq);
  return `${groupKo(star?.group ?? 0)}의 ${copula(star?.star.ko ?? "")}`;
};

const SPECS: Spec[] = [
  {
    id: "home",
    concept: "home",
    ask: { kind: "rent", star: "Wezen", wrong: ["bySide"] },
    round: 9,
    last: true,
    positions: [16, BOT_START],
    stars: mineAll(1, "CMa"),
    question: (f, scene) =>
      `다음 돌림부터 ${seasonNext(scene)} 별자리가 제철이에요. 나는 ${obj(boardGroup("CMa").ko)} 완성했고 정거장은 모두 ${copula(f.add("level", "mine", 1))}. 그 가운데 가장 어두운 별인 큰개자리의 ${topic(price(f, "Wezen"))} ${SEASON_NAMES[sideOf(squareOfStar("Wezen")) ?? 0]} 별자리 별들이 놓인 변에 있어요. ${moonLine(scene)} 다음 돌림에 컴퓨터가 주사위로 굴려 웨젠에 멈추면 내는 이용료는?`,
  },
  {
    id: "period",
    concept: "period",
    ask: { kind: "season" },
    players: 4,
    round: 5,
    last: true,
    positions: [16, BOT_START, BOT_START, BOT_START],
    stars: [],
    question: () => "다음 돌림 첫 차례에 제철인 별자리는?",
  },
  {
    id: "moon",
    concept: "moonStep",
    ask: { kind: "rent", star: "Regulus", wrong: ["moonPerRound"] },
    round: 17,
    last: false,
    positions: [16, BOT_START],
    stars: mineAll(1, "Leo"),
    question: (f, scene) =>
      `지금은 ${seasonNow(scene)}이고, 달은 ${moonHere(scene)}에 있어요. ${moonHere(scene)} 바로 다음 칸은 ${moonNextStar(scene)}. 나는 사자자리를 완성했고 정거장은 모두 ${copula(f.add("level", "mine", 1))}. 내 차례를 마친 뒤 이 돌림에 컴퓨터가 주사위로 굴려 사자자리의 ${price(f, "Regulus")}에 멈추면 내는 이용료는?`,
  },
  {
    id: "next-season",
    concept: "nextSeason",
    ask: { kind: "pick", stars: ["Arcturus", "Betelgeuse"] },
    round: 18,
    last: true,
    positions: [16, BOT_START],
    stars: mineAll(1, "Boo", "Ori"),
    question: (f, scene) =>
      `나는 목동자리와 오리온자리를 완성했고 정거장은 모두 ${copula(f.add("level", "mine", 1))}. ${moonLine(scene)} 이번 차례에 목동자리의 ${wa(price(f, "Arcturus"))} 오리온자리의 ${price(f, "Betelgeuse")} 가운데 하나만 ${ro(f.add("level", "up", 2))} 올린다면, 다음 돌림에 컴퓨터가 주사위로 굴려 그 별에 멈출 때 이용료가 더 많이 느는 쪽은?`,
  },
  {
    id: "meteor-last",
    concept: "meteorLastTwo",
    ask: { kind: "rent", star: "Betelgeuse", wrong: ["meteorLastOne"] },
    round: 34,
    last: true,
    meteor: true,
    positions: [16, BOT_START],
    stars: mineAll(1, "Ori"),
    question: (f, scene) =>
      `나는 오리온자리를 완성했고 정거장은 모두 ${copula(f.add("level", "mine", 1))}. ${moonLine(scene)} 다음 돌림에 컴퓨터가 주사위로 굴려 오리온자리의 ${price(f, "Betelgeuse")}에 멈추면 내는 이용료는?`,
  },
  {
    id: "meteor-season",
    concept: "meteorReplaces",
    ask: { kind: "pick", stars: ["Vega", "Muphrid"] },
    round: 34,
    last: true,
    meteor: true,
    positions: [16, BOT_START],
    stars: mineAll(1, "Lyr", "Boo"),
    question: (f, scene) =>
      `다음 돌림은 ${copula(seasonNext(scene))}. 나는 거문고자리와 목동자리를 완성했고 정거장은 모두 ${copula(f.add("level", "mine", 1))}. ${moonLine(scene)} 이번 차례에 거문고자리의 ${wa(price(f, "Vega"))} 목동자리의 ${price(f, "Muphrid")} 가운데 하나만 ${ro(f.add("level", "up", 2))} 올린다면, 다음 돌림에 컴퓨터가 주사위로 굴려 그 별에 멈출 때 이용료가 더 많이 느는 쪽은?`,
  },
];

function sceneOf(spec: Spec): BoardScene {
  return {
    kind: "board",
    sky: true,
    round: spec.round,
    positions: spec.positions,
    stars: spec.stars,
    ...(spec.last ? { last: true } : {}),
    ...(spec.meteor ? { meteor: true } : {}),
    ...(spec.players ? { players: spec.players } : {}),
    ...(spec.ask.kind === "rent"
      ? { marked: [squareOfStar(spec.ask.star)] }
      : spec.ask.kind === "pick"
        ? { marked: spec.ask.stars.map(squareOfStar) }
        : {}),
  };
}

function explainOf(f: Facts, spec: Spec, scene: BoardScene): string {
  const m = momentFacts(scene);
  const round = nextRoundOf(scene);
  const roundText = f.add("round", spec.last ? "next" : "now", round);
  const ask = spec.ask;
  if (ask.kind === "season") {
    const rules = sceneRules(scene);
    const limit = turnLimitOf(rules) ?? 0;
    const players = String(rules.players);
    const period = limit / 4;
    const season = m.season ?? 0;
    return `${spec.players === 4 ? "넷이서" : "둘이서"} 하는 기본 판은 한 사람이 ${obj(f.add("turns", players, limit))} 해서 ${f.add("period", players, period)} 계절이 바뀌어요. ${copula(f.add("span", players, season, season * period + 1, (season + 1) * period))}. 그래서 ${topic(roundText)} ${subj(seasonPairLabel(season))} 제철이에요.`;
  }
  if (ask.kind === "rent") {
    const g = boardStar(ask.star).group;
    const lines: string[] = [];
    if (!spec.last)
      lines.push(
        `달은 누구든 차례를 마칠 때마다 한 칸 가서, 내 차례를 마치면 ${starAt(TUTORIAL_BOARD, m.moon ?? 0)?.star.ko ?? ""} 위로 가요.`,
      );
    lines.push(seasonLine(f, m, roundText, [g], true));
    lines.push(rentWork(f, m, ask.star, round));
    return lines.join(" ");
  }
  const groups = ask.stars.map((s) => boardStar(s).group);
  const lines = [seasonLine(f, m, roundText, groups)];
  for (const id of ask.stars) {
    const sq = squareOfStar(id);
    const up = raised(m, sq);
    lines.push(
      `${topic(ko(id))} ${f.add("level", "mine", m.levels[sq] ?? 1)}이면 ${f.add("rent", id, rentOf(m, sq), ...context(m, sq, round), 2)}, ${f.add("level", "up", up.levels[sq] ?? 2)}이면 ${subj(f.add("rent", id, rentOf(up, sq), ...context(up, sq, round), 2))} 돼 ${f.add("gain", id, gainOf(scene, id), ...context(m, sq, round))} 늘어요.`,
    );
  }
  const { answer } = judge(scene, ask);
  lines.push(
    answer === 2
      ? "그래서 어느 쪽을 올려도 똑같이 늘어요."
      : `그래서 ${obj(ko(ask.stars[answer] ?? ""))} 올리는 쪽이 더 늘어요.`,
  );
  return lines.join(" ");
}

function problem(spec: Spec): SkyProblem {
  const scene = sceneOf(spec);
  const f = new Facts();
  const question = `${lead(f, spec)} ${spec.question(f, scene)}`;
  const { answer, values } = judge(scene, spec.ask);
  const explain = explainOf(f, spec, scene);
  const ask = spec.ask;
  const options =
    ask.kind === "season"
      ? [...SEASON_OPTIONS]
      : ask.kind === "rent"
        ? values.map(money)
        : [...ask.stars.map(ko), SAME_LABEL];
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
      // 이용료 보기는 판정 값을 작은 것부터 둔 것이라 화면에서 차례를 깨지 않는다
      ordered: ask.kind === "rent",
      explain,
    },
  };
}

export const skyProblems = once((): readonly SkyProblem[] =>
  SPECS.map(problem),
);

/* ───────────── 설명 ───────────── */

export interface SkyExplain {
  step: Explain;
  facts: SkyFact[];
}

function explains(): SkyExplain[] {
  const a = new Facts();
  const t2 = NUMBERS.turns.standard[2];
  const t4 = NUMBERS.turns.standard[4];
  const pairs = [0, 1, 2, 3]
    .map((s) => `${topic(SEASON_NAMES[s] ?? "")} ${seasonPairWords(s)}`)
    .join(", ");
  const season = {
    kind: "explain" as const,
    title: "계절이 바뀌는 차례",
    body: [
      `**별빛**(✦)은 이 게임의 돈이에요. 별을 산 사람은 그 별에 **정거장** 첫 단을 세우고, 남의 별에 멈춘 사람은 별 주인에게 정거장 **이용료**를 내요. 같은 별자리 별을 모두 가지면 **별자리 완성**이고, 그때부터 정거장을 한 단씩 올릴 수 있어요. 첫 단을 ${a.add("level", "first", 1)}, 한 단 올린 것을 ${ra(a.add("level", "second", 2))}고 불러요.`,
      `이용료는 별 값의 몇 %예요. ${topic(a.add("level", "first", 1))} 주인이 그 별자리 별을 하나 가지면 ${a.add("pct", "single", RULES.single)}, 둘이면 ${a.add("pct", "pair", RULES.pair)}, 셋을 모두 가져 완성하면 ${copula(a.add("pct", "complete", RULES.complete))}. ${topic(a.add("level", "second", 2))} ${copula(a.add("pct", "level2", RULES.level2))}. 별 값에 곱해 ${ro(a.add("unit", "", ROUND_UNIT))} 반올림해요.`,
      `모두가 한 번씩 하는 것을 한 돌림이라 하고, 몇째 돌림인지를 「몇차례째」로 세요. 기본 판은 둘이면 한 사람이 ${a.add("turns", "2", t2)}, 넷이면 ${obj(a.add("turns", "4", t4))} 해요.`,
      `판을 만들 때 켜는 규칙 「제철 하늘」을 켠 판은 판 길이를 네 구간으로 나눠, 가을 → 겨울 → 봄 → 여름 차례로 그 계절 별자리 둘이 **제철**이에요. 둘이면 ${a.add("period", "2", t2 / 4)}, 넷이면 ${a.add("period", "4", t4 / 4)} 계절이 바뀌어요. ${copula(pairs)}.`,
      "판은 네 변으로 되어 있고, 계절마다 그 계절 별자리 별이 한 변에 놓여요. 다만 별자리에서 가장 어두운 별은 맞은편 변에 놓여요. 제철은 별이 놓인 변이 아니라 별자리로 정해서, 맞은편 변에 놓인 별도 제 별자리가 제철이면 제철이에요.",
      `제철인 별자리의 이용료는 별 값에 그 %와 ${obj(a.add("times", "seasonal", RULES.seasonal))} 함께 곱해 한 번만 반올림해요. 이렇게 셈한 값이 제철이 아닐 때보다 ${a.add("plus", "", NUMBERS.seasonalMin)} 넘게 많지 않으면, 제철이 아닐 때 값에 ${obj(a.add("plus", "", NUMBERS.seasonalMin))} 더해 내요.`,
    ],
  };
  const b = new Facts();
  const limit = t2;
  const moon = {
    kind: "explain" as const,
    title: "달의 길과 유성우의 밤",
    body: [
      `**달의 길**을 켠 판은 달이 판 위를 돌아요. 달은 누구든 차례를 마칠 때마다 한 칸씩 가요. 그래서 둘이면 한 돌림에 ${COUNT_WORD[2]} 칸, 넷이면 ${COUNT_WORD[4]} 칸 가요. 달이 있는 별의 별자리는 이용료가 절반이에요. 제철까지 셈한 값의 절반을 ${ro(b.add("unit", "", ROUND_UNIT))} 반올림해요.`,
      `**유성우의 밤**은 판을 만들 때 켤 수 있는 규칙이에요. 켜면 모두가 마지막 ${COUNT_WORD[NUMBERS.meteorRounds]} 차례를 하는 동안 제철을 셈하지 않고, 정거장만 본 이용료(제철과 달을 빼고 셈해 반올림한 값)의 ${obj(b.add("times", "meteor", RULES.meteor))} 내요. 달이 있는 별자리는 그 값의 절반이에요. 둘이서 하는 기본 판이면 ${b.add("round", "meteor", limit - NUMBERS.meteorRounds + 1)}부터예요.`,
      "그래서 정거장을 올리거나 별을 고를 때는 지금 판이 아니라 남이 그 별에 멈출 차례의 계절과 달, 유성우로 셈해요. 내가 그 돌림에 가장 늦게 하면 내 차례를 마친 뒤 다음 돌림이 시작돼, 남이 멈출 때는 계절이 바뀌어 있을 수 있어요.",
      "아래 문제는 모두 제철 하늘과 달의 길을 켠 기본 판이에요.",
    ],
  };
  return [
    { step: season, facts: a.list },
    { step: moon, facts: b.list },
  ];
}

export const skyExplains = once((): readonly SkyExplain[] => explains());

/** 고급 「제철·달의 길·유성우」 */
export const SEASONS_LESSON = lazyLesson<GalaxyLesson>(
  {
    id: "seasons",
    title: "제철·달의 길·유성우",
    summary: "남이 멈출 차례의 계절과 달로 올릴 별을 고른다",
  },
  () => [
    ...skyExplains().map((e) => e.step),
    ...skyProblems().map((p) => p.quiz),
  ],
);
