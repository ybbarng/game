/*
 * 은하 한 바퀴 배우기 고급 「판 끝 셈」(docs/60-curriculum-galaxy.md 2절 고급, 3절 다음 차례).
 *
 * 정답은 손으로 쓰지 않는다. 장면은 둘이서 하는 기본 판의 마지막 차례이고 내가 그 돌림의 마지막 자리라, 내 차례를 마치면
 * 판이 끝난다(내 뒤로 아무도 굴리지 않아 이용료로 되찾을 차례가 없다). 행동 하나(별 사기·정거장 올리기·내리기·맡기기·되찾기)
 * 전후의 자산은 엔진 `assetsOf`로, 판 끝 순위는 엔진 `standingsOf`(자산, 같으면 별빛)로 정한다. 퀴즈 정답·보기와 시험
 * (`tutorial-endgame.test.ts`)이 같은 판정 함수(`judge`)를 쓰고, 문제마다 가르치는 개념(`concept`)만 모르는 풀이
 * (`CONCEPT_VARIANT`)로 셈하면 답이 달라진다. 글 속 숫자는 모두 사실(`EndFact`)이 「대상 이름 + 값」으로 채운다.
 */
import {
  assetsOf,
  completeBonusOf,
  isComplete,
  levelCostAt,
  mortgagedAssetOf,
  mortgageValue,
  NUMBERS,
  permille,
  type ScenarioStar,
  STAR_SQUARES,
  sellValue,
  standingsOf,
  starAssetOf,
  starAt,
  turnLimitOf,
  unmortgageCost,
} from "@game/galaxy-engine";

import { copula, obj, ro, subj, topic } from "@/lib/josa";
import { lazyLesson, once } from "@/tutorial/lazy-lesson";

import { money } from "./format";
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

export type EndFactKind =
  /** 몇째 차례(values: 차례) */
  | "round"
  /** 별 값(target 별 id, values: 값) */
  | "price"
  /** 값의 몇 %(target 규칙 이름, values: 값, 천분율, 결과) */
  | "share"
  /** 규칙의 천분율(target 규칙 이름, values: 천분율) */
  | "pct"
  /** 정거장 한 단 값(target 별자리 id, values: 값) */
  | "levelCost"
  /** 정거장 단(values: 단) */
  | "level"
  /** 완성 덤(target 별자리 id, values: 덤) */
  | "bonus"
  /** 맡긴 별의 자산 몫(values: 별 몫, 되찾을 값, 남는 몫) */
  | "remain"
  /** 자산(target 자리 "0"·"1", values: 자산) */
  | "assets"
  /** 별빛(target 자리 "0"·"1", values: 별빛) */
  | "cash"
  /** 자산이 바뀌는 값(values: 변화) */
  | "change"
  /** 판 끝 내 순위(values: 등수, 같은 순위 1·0) */
  | "rank";

export interface EndFact {
  kind: EndFactKind;
  /** 별 id, 별자리 id, 규칙 이름, 자리, 또는 판 전체("") */
  target: string;
  values: number[];
  text: string;
}

/** 규칙 이름(사실의 target) → 천분율. 시험은 손으로 적은 표와 견준다 */
export const RULES = {
  starAsset: NUMBERS.starAsset,
  sellBack: NUMBERS.sellBack,
  revisitBuild: NUMBERS.revisitBuild,
  mortgage: NUMBERS.mortgage,
  unmortgage: NUMBERS.unmortgage,
} as const;
export type RuleName = keyof typeof RULES;

const pct = (pm: number) => `${pm / 10}%`;
const seatName = (target: string) => (target === "0" ? "나" : "컴퓨터");

/** 자산 변화 글(보기와 해설이 같이 쓴다) */
export function changeLabel(delta: number): string {
  if (delta === 0) return "그대로예요";
  return `${money(Math.abs(delta))} ${delta > 0 ? "늘어요" : "줄어요"}`;
}

/** 사실의 글 조각(대상 이름 + 값). 시험도 이 함수로 다시 만든 조각과 견준다 */
export function endFactText(
  kind: EndFactKind,
  target: string,
  values: readonly number[],
): string {
  const [a = 0, b = 0, c = 0] = values;
  switch (kind) {
    case "round":
      return `${a}차례째`;
    case "price":
      return `${boardStar(target).star.ko}(${money(a)})`;
    case "share":
      return `${money(a)}의 ${pct(b)}인 ${money(c)}`;
    case "pct":
      return pct(a);
    case "levelCost":
      return `${boardGroup(target).ko} 정거장 한 단 값 ${money(a)}`;
    case "level":
      return `정거장 ${a}단`;
    case "bonus":
      return `${boardGroup(target).ko} 완성 덤 ${money(a)}`;
    case "remain":
      return `${money(a)} − ${money(b)} = ${money(c)}`;
    case "assets":
      return `${seatName(target)} ${money(a)}`;
    case "cash":
      return `${seatName(target)} ${money(a)}`;
    case "change":
      return changeLabel(a);
    case "rank":
      return a === 1
        ? b === 1
          ? `컴퓨터와 같은 ${a}등`
          : `혼자 ${a}등`
        : `${a}등`;
  }
}

class Facts {
  readonly list: EndFact[] = [];
  add(kind: EndFactKind, target: string, ...values: number[]): string {
    const text = endFactText(kind, target, values);
    this.list.push({ kind, target, values, text });
    return text;
  }
}

/* ───────────── 행동과 셈 ───────────── */

export type Act =
  | { type: "buy"; star: string }
  | { type: "raise"; star: string; half?: boolean }
  | { type: "sell"; star: string }
  | { type: "mortgage"; star: string }
  | { type: "unmortgage"; star: string };

/** 개념 하나만 모르는 풀이. 틀린 보기도 이 풀이로 낸다 */
export type Variant =
  /** 별이 자산에 별 값 그대로 잡힌다고 본다 */
  | "keepPrice"
  /** 별이 자산에 잡히지 않는다고 본다(별 값을 다 잃는다) */
  | "wholePrice"
  /** 완성 덤을 모른다 */
  | "noBonus"
  /** 올린 단이 자산에 한 단 값 그대로 잡힌다고 본다 */
  | "fullLevel"
  /** 올린 단이 자산에 잡히지 않는다고 본다 */
  | "noLevel"
  /** 다시 멈춘 차례의 반값을 모른다(한 단 값을 다 낸다) */
  | "noHalf"
  /** 맡긴 별도 자산에 별 몫 그대로 잡힌다고 본다 */
  | "keepFull"
  /** 맡긴 별은 자산에 잡히지 않는다고 본다 */
  | "noRemain"
  /** 자산이 같으면 별빛을 견주는 것을 모른다 */
  | "noTieBreak"
  /** 단원 중심 개념을 모르는 풀이: 별·올린 단·맡긴 별이 모두 낸 값 그대로 자산에 잡힌다고 본다 */
  | "atCost";

/** 행동 뒤 판 사실(엔진 행동과 같게 바꾼다. 시험이 실제 `step` 뒤 상태와 견준다) */
export function afterAct(
  facts: SceneFacts,
  act: Act,
  variant?: Variant,
): SceneFacts {
  const square = squareOfStar(act.star);
  const owners = [...facts.owners];
  const levels = [...facts.levels];
  const mortgaged = [...facts.mortgaged];
  const cash = [...facts.cash];
  const pay = (n: number) => {
    cash[0] = (cash[0] ?? 0) - n;
  };
  switch (act.type) {
    case "buy":
      owners[square] = 0;
      levels[square] = 1;
      pay(boardStar(act.star).value);
      break;
    case "raise": {
      const cost = levelCostAt(facts.board, square);
      pay(
        act.half && variant !== "noHalf"
          ? permille(cost, NUMBERS.revisitBuild)
          : cost,
      );
      levels[square] = (levels[square] ?? 1) + 1;
      break;
    }
    case "sell":
      pay(-sellValue(facts.board, square));
      levels[square] = (levels[square] ?? 2) - 1;
      break;
    case "mortgage":
      pay(-mortgageValue(facts.board, square));
      mortgaged[square] = true;
      break;
    case "unmortgage":
      pay(unmortgageCost(facts.board, square));
      mortgaged[square] = false;
      break;
  }
  return { ...facts, owners, levels, mortgaged, cash };
}

/** 자산(풀이에 따라). 맞는 값은 엔진 `assetsOf` */
export function assetsWith(
  facts: SceneFacts,
  seat: number,
  variant?: Variant,
): number {
  if (variant === undefined || variant === "noHalf" || variant === "noTieBreak")
    return assetsOf(facts, seat);
  const atCost = variant === "atCost";
  let total = facts.cash[seat] ?? 0;
  for (const sq of STAR_SQUARES) {
    if (facts.owners[sq] !== seat) continue;
    const value = starAt(facts.board, sq)?.value ?? 0;
    const star =
      variant === "keepPrice" || atCost
        ? value
        : variant === "wholePrice"
          ? 0
          : starAssetOf(facts.board, sq);
    total += facts.mortgaged[sq]
      ? variant === "keepFull" || atCost
        ? star
        : variant === "noRemain"
          ? 0
          : mortgagedAssetOf(facts.board, sq)
      : star;
    const levelShare =
      variant === "fullLevel" || atCost
        ? levelCostAt(facts.board, sq)
        : variant === "noLevel"
          ? 0
          : sellValue(facts.board, sq);
    total += Math.max(0, (facts.levels[sq] ?? 1) - 1) * levelShare;
  }
  if (variant !== "noBonus")
    facts.board.groups.forEach((_, g) => {
      if (isComplete(facts, seat, g)) total += completeBonusOf(facts.board, g);
    });
  return total;
}

/** 행동으로 바뀌는 내 자산(풀이에 따라) */
export function changeOf(
  scene: BoardScene,
  act: Act,
  variant?: Variant,
): number {
  const before = sceneFacts(scene);
  const after = afterAct(before, act, variant);
  return assetsWith(after, 0, variant) - assetsWith(before, 0, variant);
}

/** 판 끝 내 순위: 0 혼자 1등, 1 같은 1등, 2 2등. 맞는 값은 엔진 `standingsOf`(자산, 같으면 별빛) */
export function rankOf(scene: BoardScene, act: Act, variant?: Variant): number {
  const after = afterAct(sceneFacts(scene), act, variant);
  if (variant === undefined || variant === "noHalf") {
    const rows = standingsOf(after);
    const me = rows.find((r) => r.seat === 0);
    const tied = rows.filter((r) => r.rank === me?.rank).length > 1;
    return me?.rank === 1 ? (tied ? 1 : 0) : 2;
  }
  const mine = assetsWith(after, 0, variant);
  const theirs = assetsWith(after, 1, variant);
  const cashTie =
    variant === "noTieBreak" ? 0 : (after.cash[0] ?? 0) - (after.cash[1] ?? 0);
  const diff = mine !== theirs ? mine - theirs : cashTie;
  return diff > 0 ? 0 : diff === 0 ? 1 : 2;
}

/** 순위 보기(판정 값 0·1·2)의 등수와 같은 순위인지 */
export const RANK_PLACES: readonly [number, number][] = [
  [1, 0],
  [1, 1],
  [2, 0],
];
export const RANK_OPTIONS = RANK_PLACES.map(
  ([place, tied]) => `${copula(endFactText("rank", "", [place, tied]))}`,
);

/* ───────────── 문제 ───────────── */

export type Concept =
  /** 별은 자산에 별 값의 80%만 잡혀, 사는 순간 20%가 준다 */
  | "starShare"
  /** 셋째 별로 완성하면 완성 덤이 더해진다 */
  | "bonus"
  /** 올린 단은 자산에 한 단 값의 50%만 잡힌다 */
  | "levelShare"
  /** 다시 멈춘 차례의 반값으로 올리면 자산이 줄지 않는다 */
  | "revisitHalf"
  /** 맡긴 별은 자산에 별 값의 25%만 잡힌다 */
  | "mortgageShare"
  /** 내린 단은 자산에 잡혔던 값만큼 돌려받는다 */
  | "sellBack"
  /** 자산이 같으면 별빛이 많은 쪽이 앞선다 */
  | "tieBreak";

export const CONCEPT_VARIANT: Readonly<Record<Concept, Variant>> = {
  starShare: "keepPrice",
  bonus: "noBonus",
  levelShare: "fullLevel",
  revisitHalf: "noHalf",
  mortgageShare: "keepFull",
  sellBack: "noLevel",
  tieBreak: "noTieBreak",
};

export type Ask =
  /** 행동으로 내 자산이 어떻게 바뀌나 */
  | { kind: "change"; act: Act; wrong: Variant[] }
  /** 행동 뒤 판이 끝나면 나는 몇 등인가 */
  | { kind: "rank"; act: Act };

export interface EndProblem {
  id: string;
  concept: Concept;
  ask: Ask;
  scene: BoardScene;
  quiz: Quiz;
  facts: EndFact[];
}

/** 보기 값(자산 변화는 작은 것부터, 순위는 보기 번호)과 정답 차례. 퀴즈와 시험이 같이 쓴다 */
export function judge(
  scene: BoardScene,
  ask: Ask,
  variant?: Variant,
): { answer: number; values: number[] } {
  if (ask.kind === "rank")
    return {
      answer: rankOf(scene, ask.act, variant),
      values: RANK_OPTIONS.map((_, i) => i),
    };
  const values = [
    ...new Set([
      changeOf(scene, ask.act),
      ...ask.wrong.map((w) => changeOf(scene, ask.act, w)),
    ]),
  ].sort((a, b) => a - b);
  return { answer: values.indexOf(changeOf(scene, ask.act, variant)), values };
}

/* ───────────── 해설 ───────────── */

const ko = (id: string) => boardStar(id).star.ko;
const groupIdOf = (id: string) =>
  TUTORIAL_BOARD.groups[boardStar(id).group]?.id ?? "";

/** 행동의 자산 셈 걸음(판정이 쓰는 엔진 값과 같은지는 시험이 본다) */
function workOf(f: Facts, scene: BoardScene, act: Act): string {
  const facts = sceneFacts(scene);
  const square = squareOfStar(act.star);
  const value = boardStar(act.star).value;
  const cost = levelCostAt(facts.board, square);
  const starShare = () =>
    f.add(
      "share",
      "starAsset",
      value,
      NUMBERS.starAsset,
      starAssetOf(facts.board, square),
    );
  const levelShare = () =>
    f.add(
      "share",
      "sellBack",
      cost,
      NUMBERS.sellBack,
      sellValue(facts.board, square),
    );
  switch (act.type) {
    case "buy": {
      const group = groupIdOf(act.star);
      const after = afterAct(facts, act);
      const g = starAt(facts.board, square)?.group ?? 0;
      const completes = isComplete(after, 0, g) && !isComplete(facts, 0, g);
      const lines = [
        `사면 별 값만큼 별빛이 줄고, 별은 자산에 ${starShare()}만 잡혀요.`,
      ];
      if (completes)
        lines.push(
          `그런데 셋째 별로 별자리를 완성해 ${subj(f.add("bonus", group, completeBonusOf(facts.board, g)))} 자산에 더해져요.`,
        );
      return lines.join(" ");
    }
    case "raise": {
      if (act.half) {
        const paid = permille(cost, NUMBERS.revisitBuild);
        return [
          `내가 완성한 별자리의 별에 다시 멈춘 차례라 한 단을 ${f.add("share", "revisitBuild", cost, NUMBERS.revisitBuild, paid)}에 올려요.`,
          `올린 단은 자산에 ${obj(levelShare())} 더해, 낸 값과 같아요.`,
        ].join(" ");
      }
      return `올리면 한 단 값만큼 별빛이 줄고, 올린 단은 자산에 ${levelShare()}만 잡혀요.`;
    }
    case "sell":
      return `내리면 ${obj(levelShare())} 별빛으로 돌려받고, 그 단은 자산에서 빠져요. 올린 단은 자산에도 ${ro(levelShare())} 잡혀 있었으니 돌려받는 값과 같아요.`;
    case "mortgage":
      return [
        `맡기면 ${obj(f.add("share", "mortgage", value, NUMBERS.mortgage, mortgageValue(facts.board, square)))} 별빛으로 받아요.`,
        `맡긴 별은 자산에 별 몫에서 되찾을 때 낼 값을 뺀 ${f.add("remain", "", starAssetOf(facts.board, square), unmortgageCost(facts.board, square), mortgagedAssetOf(facts.board, square))}만 잡혀요.`,
      ].join(" ");
    case "unmortgage":
      return [
        `맡긴 동안 ${topic(ko(act.star))} 자산에 별 몫에서 되찾을 값을 뺀 ${f.add("remain", "", starAssetOf(facts.board, square), unmortgageCost(facts.board, square), mortgagedAssetOf(facts.board, square))}만 잡혀 있었어요.`,
        `되찾으면 ${obj(f.add("share", "unmortgage", value, NUMBERS.unmortgage, unmortgageCost(facts.board, square)))} 내고, 자산에는 별 몫 ${subj(starShare())} 다시 다 잡혀요. 늘어난 몫이 낸 값과 같아요.`,
      ].join(" ");
  }
}

/* ───────────── 문제 목록 ───────────── */

interface Spec {
  id: string;
  concept: Concept;
  ask: Ask;
  /** 내 우주선 자리(적지 않으면 관측지) */
  at?: string;
  cash: [number, number];
  stars: ScenarioStar[];
  question: (f: Facts, facts: SceneFacts) => string;
}

/** 판 끝 셈 장면의 판: 둘이서 하는 기본 판 */
const LAST_ROUND = turnLimitOf(sceneRules({ kind: "board" })) ?? 0;
/** 우주선을 별 밖에 두는 자리(관측지) */
const OBSERVATORY_SQUARE = 16;

const mine = (level: number, ...ids: string[]): ScenarioStar[] =>
  ids.map((id) => ({ square: squareOfStar(id), owner: 0, level }));
const lent = (owner: number, ...ids: string[]): ScenarioStar[] =>
  ids.map((id) => ({ square: squareOfStar(id), owner, mortgaged: true }));

/** 질문 첫머리: 마지막 차례, 내가 마지막 자리 */
const lead = (f: Facts) =>
  `둘이서 하는 기본 판의 마지막 차례(${f.add("round", "", LAST_ROUND)})이고, 이 차례는 내가 가장 늦게 해서 내 차례를 마치면 판이 끝나요.`;
const of = (facts: SceneFacts, seat: number) => assetsOf(facts, seat);
/** 「자산은 나 …, 컴퓨터 …예요.」 */
const assetsLine = (f: Facts, facts: SceneFacts) =>
  `자산은 ${f.add("assets", "0", of(facts, 0))}, ${copula(f.add("assets", "1", of(facts, 1)))}.`;
/** 「사자자리에서 가장 밝은 별은 레굴루스예요.」(보통 별보다 값이 큰 별) */
function brightestLine(group: string): string {
  const g = boardGroup(group);
  const stars = g.squares.flatMap((sq) => {
    const star = TUTORIAL_BOARD.squares[sq]?.star;
    return star && star.value > g.base ? [star.star.ko] : [];
  });
  return `${g.ko}에서 가장 밝은 별은 ${copula(stars.join("·"))}.`;
}
const price = (f: Facts, id: string) => f.add("price", id, boardStar(id).value);

const SPECS: Spec[] = [
  {
    id: "lone",
    concept: "starShare",
    ask: {
      kind: "change",
      act: { type: "buy", star: "Sirius" },
      wrong: ["keepPrice", "wholePrice"],
    },
    at: "Sirius",
    cash: [800, 800],
    stars: [],
    question: (f) =>
      `${lead(f)} 아무도 별을 갖지 않은 큰개자리의 ${price(f, "Sirius")}에 멈췄어요. 사면 내 자산은 어떻게 될까요?`,
  },
  {
    id: "complete",
    concept: "bonus",
    ask: { kind: "rank", act: { type: "buy", star: "Regulus" } },
    at: "Regulus",
    cash: [600, 810],
    stars: mine(1, "Algieba", "Denebola"),
    question: (f, facts) =>
      `${lead(f)} 내가 사자자리의 ${price(f, "Algieba")}·${obj(price(f, "Denebola"))} 가졌고, 셋째 별 ${price(f, "Regulus")}에 멈췄어요. ${brightestLine("Leo")} ${assetsLine(f, facts)} 사면 판이 끝날 때 나는 몇 등일까요?`,
  },
  {
    id: "raise",
    concept: "levelShare",
    ask: {
      kind: "change",
      act: { type: "raise", star: "Algieba" },
      wrong: ["fullLevel"],
    },
    cash: [800, 800],
    stars: mine(1, "Algieba", "Denebola", "Regulus"),
    question: (f, facts) =>
      `${lead(f)} 내가 사자자리를 완성했고 별 셋 모두 ${copula(f.add("level", "", 1))}. ${copula(f.add("levelCost", "Leo", levelCostAt(facts.board, squareOfStar("Algieba"))))}. ${ko("Algieba")} 정거장을 한 단 올리면 내 자산은 어떻게 될까요?`,
  },
  {
    id: "revisit",
    concept: "revisitHalf",
    ask: {
      kind: "change",
      act: { type: "raise", star: "Algieba", half: true },
      wrong: ["noHalf"],
    },
    at: "Denebola",
    cash: [800, 800],
    stars: mine(1, "Algieba", "Denebola", "Regulus"),
    question: (f, facts) =>
      `${lead(f)} 내가 완성한 사자자리의 ${ko("Denebola")}에 이번 차례에 다시 멈췄어요. 별 셋 모두 ${f.add("level", "", 1)}이고, ${copula(f.add("levelCost", "Leo", levelCostAt(facts.board, squareOfStar("Algieba"))))}. 이 차례에 ${ko("Algieba")} 정거장을 한 단 올리면 내 자산은 어떻게 될까요?`,
  },
  {
    id: "mortgage",
    concept: "mortgageShare",
    ask: {
      kind: "change",
      act: { type: "mortgage", star: "Sirius" },
      // 개념 짝 오답(keepFull)만 둔다. noRemain까지 두면 정답이 두 오답 사이(가운데)라, 이 단원 차례 있는 보기의 「가운데
      // 값」 지름길이 3분의 2를 넘는다
      wrong: ["keepFull"],
    },
    cash: [800, 800],
    stars: mine(1, "Sirius"),
    question: (f) =>
      `${lead(f)} 별빛이 모자라지 않은데, 내 ${obj(price(f, "Sirius"))} 우주국에 맡기면 내 자산은 어떻게 될까요?`,
  },
  {
    id: "sell",
    concept: "sellBack",
    ask: {
      kind: "change",
      act: { type: "sell", star: "Algieba" },
      wrong: ["noLevel"],
    },
    cash: [800, 800],
    stars: mine(2, "Algieba", "Denebola", "Regulus"),
    question: (f, facts) =>
      `${lead(f)} 내가 사자자리를 완성했고 별 셋 모두 ${copula(f.add("level", "", 2))}. ${copula(f.add("levelCost", "Leo", levelCostAt(facts.board, squareOfStar("Algieba"))))}. ${ko("Algieba")} 정거장을 한 단 내리면 내 자산은 어떻게 될까요?`,
  },
  {
    id: "tie",
    concept: "tieBreak",
    ask: { kind: "rank", act: { type: "unmortgage", star: "Wezen" } },
    cash: [500, 500],
    stars: [...lent(0, "Wezen"), ...lent(1, "Adhara")],
    question: (f, facts) =>
      `${lead(f)} 나는 ${obj(price(f, "Wezen"))}, 컴퓨터는 ${obj(price(f, "Adhara"))} 우주국에 맡겼어요. ${assetsLine(f, facts)} 별빛도 ${f.add("cash", "0", facts.cash[0] ?? 0)}, ${ro(f.add("cash", "1", facts.cash[1] ?? 0))} 같아요. 내가 웨젠을 되찾으면 판이 끝날 때 나는 몇 등일까요?`,
  },
];

function problem(spec: Spec): EndProblem {
  const at = spec.at ? squareOfStar(spec.at) : OBSERVATORY_SQUARE;
  const scene: BoardScene = {
    kind: "board",
    round: LAST_ROUND,
    last: true,
    positions: [at, 0],
    cash: [...spec.cash],
    stars: spec.stars,
    marked: [squareOfStar(spec.ask.act.star)],
  };
  const f = new Facts();
  const question = spec.question(f, sceneFacts(scene));
  const { answer, values } = judge(scene, spec.ask);
  const act = spec.ask.act;
  const lines = [workOf(f, scene, act)];
  if (spec.ask.kind === "change")
    lines.push(`그래서 자산이 ${f.add("change", "", changeOf(scene, act))}.`);
  else {
    const after = afterAct(sceneFacts(scene), act);
    const change = changeOf(scene, act);
    lines.push(
      `그래서 자산이 ${f.add("change", "", change)}. 자산은 ${f.add("assets", "0", of(after, 0))}, ${copula(f.add("assets", "1", of(after, 1)))}.`,
    );
    if (of(after, 0) === of(after, 1))
      lines.push(
        `자산이 같으면 별빛이 많은 쪽이 앞서요. 별빛은 ${f.add("cash", "0", after.cash[0] ?? 0)}, ${copula(f.add("cash", "1", after.cash[1] ?? 0))}.`,
      );
    const [place, tied] = RANK_PLACES[answer] ?? [1, 0];
    lines.push(`판이 끝나면 나는 ${copula(f.add("rank", "", place, tied))}.`);
  }
  return {
    id: spec.id,
    concept: spec.concept,
    ask: spec.ask,
    scene,
    facts: f.list,
    quiz: {
      kind: "quiz",
      question,
      scene,
      options:
        spec.ask.kind === "rank" ? [...RANK_OPTIONS] : values.map(changeLabel),
      // 변화 보기는 판정 값을 작은 것부터 둔 것이라 화면에서 차례를 깨지 않는다
      ordered: spec.ask.kind !== "rank",
      answer,
      explain: lines.join(" "),
    },
  };
}

export const endProblems = once((): readonly EndProblem[] =>
  SPECS.map(problem),
);

/* ───────────── 설명 ───────────── */

export interface EndExplain {
  step: Explain;
  facts: EndFact[];
}

function explains(): EndExplain[] {
  const a = new Facts();
  const value = {
    kind: "explain" as const,
    title: "판 끝 순위는 자산으로",
    body: [
      "**별빛**(✦)은 이 게임의 돈이에요. 별을 산 사람은 그 별에 **정거장** 첫 단을 세우고, 남의 별에 멈춘 사람은 별 주인에게 정거장 **이용료**를 내요. 같은 별자리 별을 모두 가지면 **별자리 완성**이고, 그때부터 정거장을 한 단씩 올릴 수 있어요. 한 단 올리는 값을 **한 단 값**이라고 해요.",
      `**자산**은 별빛에 가진 별 값의 ${a.add("pct", "starAsset", RULES.starAsset)}(**별 몫**), 올린 정거장 한 단마다 한 단 값의 ${a.add("pct", "sellBack", RULES.sellBack)}, 완성한 별자리마다 **완성 덤**을 더한 값이에요. 완성 덤은 그 별자리에서 가장 밝은 별이 아닌 보통 별 하나의 값이에요.`,
      `판의 출발 칸은 **우주국**(게임 속 관리 기관)이에요. 별빛이 모자랄 때 별을 우주국에 **맡기면** 별 값의 ${obj(a.add("pct", "mortgage", RULES.mortgage))} 받고, 되찾을 때 별 값의 ${obj(a.add("pct", "unmortgage", RULES.unmortgage))} 내요. 맡긴 별은 자산에 별 몫에서 되찾을 값을 뺀 만큼만 잡혀요.`,
      "판이 끝나면 자산이 많은 사람이 앞서요. 자산이 같으면 별빛이 많은 사람이 앞서고, 둘 다 같으면 같은 순위예요.",
    ],
  };
  const b = new Facts();
  const last = {
    kind: "explain" as const,
    title: "마지막 차례에 하면 손해인 일",
    body: [
      "이 단원의 문제는 둘이서 하는 기본 판의 마지막 차례이고, 그 차례는 내가 가장 늦게 해요. 내 차례를 마치면 판이 끝나 아무도 내 별에 멈추지 않아요. 그래서 별을 사거나 정거장을 올려도 이용료로 되찾을 수 없고, 자산 셈만으로 득실이 정해져요.",
      `별을 사면 별 값을 다 내는데 자산에는 ${b.add("pct", "starAsset", RULES.starAsset)}만 잡혀 손해예요. 다만 셋째 별로 별자리를 완성하면 완성 덤이 더해져 늘 수도 있어요.`,
      `정거장을 올리면 한 단 값을 다 내는데 자산에는 ${b.add("pct", "sellBack", RULES.sellBack)}만 잡혀 손해예요. 내가 완성한 별자리의 별에 다시 멈춘 차례에는 그 별자리 정거장 한 단을 한 단 값의 ${ro(b.add("pct", "revisitBuild", RULES.revisitBuild))} 올려요. 거꾸로 올린 단을 하나 내리면 한 단 값의 ${obj(b.add("pct", "sellBack", RULES.sellBack))} 돌려받아요. 첫 단은 별과 함께 있어 내리지 못해요.`,
      "별을 맡기면 받는 별빛보다 자산에서 빠지는 별 몫이 커서 손해예요. 정거장을 내리거나 맡긴 별을 되찾는 것은 주고받는 값을 셈해 봐요.",
      "판이 끝날 때 펼치는 관측 의뢰(판 처음에 몰래 받은 과제)는 이 셈에 넣지 않아요.",
    ],
  };
  return [
    { step: value, facts: a.list },
    { step: last, facts: b.list },
  ];
}

export const endExplains = once((): readonly EndExplain[] => explains());

/** 고급 「판 끝 셈」 */
export const ENDGAME_LESSON = lazyLesson<GalaxyLesson>(
  {
    id: "endgame",
    title: "판 끝 셈",
    summary: "마지막 차례에 자산을 줄이는 일을 가려낸다",
  },
  () => [
    ...endExplains().map((e) => e.step),
    ...endProblems().map((p) => p.quiz),
  ],
);
