/*
 * 은하 한 바퀴 배우기 중급 「별자리 완성이 승부」(docs/60-curriculum-galaxy.md 3절 차례 3).
 *
 * 정답은 손으로 쓰지 않는다. 사들일 수 있나는 엔진 조건(`canTakeOver`)과 이용료(`rentOf`)·사들이는 값
 * (`takeoverPriceOf`)으로, 사들이면 완성하나는 엔진 `isComplete`로, 자산이 얼마나 바뀌나는 엔진 `assetsOf`로 정한다.
 * 퀴즈 정답·보기·해설과 시험(`tutorial-complete.test.ts`)이 같은 판정 함수(`takeDetail`·`amountOf`·`judge`)를 쓴다.
 * 문제마다 가르치는 개념(`concept`)이 있고, 그 개념만 모르는 풀이(`CONCEPT_VARIANT`)로 셈하면 답이 달라진다.
 * 글 속 숫자는 모두 사실(`Fact`)이 「대상 이름 + 값」으로 채운다. bench 숫자는 기록(`completion-bench.json`)에서 읽는다.
 *
 * 장면은 「무엇을 살까」·「언제 올릴까」와 같은 넷이서 하는 기본 판이고, 문제마다 내 우주선이 묻는 별에 멈춰 있다.
 */
import {
  assetsOf,
  canTakeOver,
  completeBonusOf,
  isComplete,
  NUMBERS,
  rentOf,
  type ScenarioStar,
  starAssetOf,
  takeoverPriceOf,
} from "@game/galaxy-engine";

import { copula, obj, pastCopula, ro, subj, topic, wa, was } from "@/lib/josa";
import { lazyLesson, once } from "@/tutorial/lazy-lesson";

import BENCH from "./completion-bench.json" with { type: "json" };
import { money, seatLabel } from "./format";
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
import {
  rentPermille,
  STRATEGY_PLAYERS,
  factText as strategyFactText,
  targetName,
} from "./tutorial-strategy";

type Step = GalaxyLesson["steps"][number];
type Quiz = Extract<Step, { kind: "quiz" }>;
type Explain = Extract<Step, { kind: "explain" }>;

/* ───────────── 사실: 글 속 숫자 ───────────── */

export type CompleteFactKind =
  /** 몇째 차례(values: 차례) */
  | "round"
  /** 판 그림의 자리 이름(values: 자리 번호) */
  | "seat"
  /** 별 값(values: 값) */
  | "price"
  /** 멈췄을 때 내 별빛(values: 별빛) */
  | "cash"
  /** 그 별 이용료(values: 이용료, 별 값, 천분율) */
  | "rent"
  /** 이용료를 내고 남는 내 별빛(values: 별빛) */
  | "left"
  /** 사들이는 값(values: 값, 별 값, 배수 천분율) */
  | "takePrice"
  /** 사들이는 값이 별 값보다 많은 몫(values: 몫) */
  | "extra"
  /** 별이 자산에 잡히는 값(values: 값, 별 값, 천분율) */
  | "starAsset"
  /** 완성 덤(target 별자리, values: 덤) */
  | "bonus"
  /** 사들이면 주인 자산이 느는 값(values: 값) */
  | "ownerGain"
  /** 사들이면 내 자산이 바뀌는 값(values: 값) */
  | "myChange"
  /** 사들이는 배수(target "takeover", values: 천분율) */
  | "times"
  /** 규칙 표의 천분율(target은 `RULE_NAMES`, values: 천분율) */
  | "rule"
  /** 이용료 반올림 단위(values: 단위) */
  | "rounding"
  /** bench 판 수(values: 판) */
  | "games"
  /** bench: 완성한 사람이 1등한 몫(values: 퍼센트) */
  | "benchDone"
  /** bench: 완성하지 못한 사람이 1등한 몫(values: 퍼센트) */
  | "benchNone"
  /** bench: 1등 가운데 완성한 사람 몫(values: 퍼센트) */
  | "benchShare";

/** 글 속 숫자 하나와 그 대상. 시험은 `kind`·`target`으로 값을 따로 다시 세어 같은 조각이 나오는지 본다 */
export interface CompleteFact {
  kind: CompleteFactKind;
  /** 별 id, 별자리 약어, 규칙 이름, 또는 판 전체("") */
  target: string;
  values: number[];
  text: string;
}

const times = (permille: number) => `${permille / 1000}배`;
const pctOf = (permille: number) => `${permille / 10}%`;

/** 사실의 글 조각(대상 이름 + 값). 시험도 이 함수로 다시 만든 조각과 견준다 */
export function completeFactText(
  kind: CompleteFactKind,
  target: string,
  values: readonly number[],
): string {
  const name = targetName(target);
  const [a = 0, b = 0, c = 0] = values;
  switch (kind) {
    case "round":
    case "price":
    case "rent":
    case "bonus":
    case "rule":
    case "rounding":
      return strategyFactText(kind, target, values);
    case "seat":
      return seatLabel(a, 0, null, STRATEGY_PLAYERS);
    case "cash":
      return `내 별빛은 ${money(a)}`;
    case "left":
      return `이용료를 내고 남는 내 별빛은 ${money(a)}`;
    case "takePrice":
      return `${name} 사들이는 값 ${money(a)}(${money(b)}의 ${times(c)})`;
    case "extra":
      return `별 값보다 ${money(a)} 더`;
    case "starAsset":
      return `${name} 별 자산 ${money(a)}(${money(b)}의 ${pctOf(c)})`;
    case "ownerGain":
      return `${obj(name)} 사들이면 주인 자산이 ${money(a)} 늘어요`;
    case "myChange":
      return `${obj(name)} 사들이면 내 자산이 ${money(Math.abs(a))} ${a >= 0 ? "늘어요" : "줄어요"}`;
    case "times":
      return `별 값의 ${times(a)}`;
    case "games":
      return `${a.toLocaleString("ko-KR")}판`;
    case "benchDone":
      return `별자리를 하나라도 완성한 사람은 ${a}%가 1등`;
    case "benchNone":
      return `하나도 완성하지 못한 사람은 ${a}%만 1등`;
    case "benchShare":
      return `1등의 ${a}%가 별자리를 완성한 사람`;
  }
}

/** 사실을 모으며 글 조각을 내는 도구 */
class Facts {
  readonly list: CompleteFact[] = [];
  add(kind: CompleteFactKind, target: string, ...values: number[]): string {
    const text = completeFactText(kind, target, values);
    this.list.push({ kind, target, values, text });
    return text;
  }
}

/* ───────────── 판정 ───────────── */

/**
 * 개념 하나만 모르는 풀이(시험이 문제마다 그 개념의 풀이로 셈하면 답이 달라지는지 본다).
 * 셈하는 문제의 틀린 보기도 이 풀이로 낸다
 */
export type Variant =
  /** 남이 가진 별은 내 것이 될 수 없다고 본다(사들이기를 모른다) */
  | "noTakeover"
  /** 사들이면 주인이 그 별자리에 가진 별을 모두 가져온다고 본다 */
  | "takesGroup"
  /** 맡긴 내 별은 별자리 별 수에 들지 않는다고 본다 */
  | "mortgagedNotMine"
  /** 주인이 완성한 별자리의 별도 사들일 수 있다고 본다 */
  | "noCompleteGuard"
  /** 맡긴 별도 사들일 수 있다고 본다 */
  | "noMortgageGuard"
  /** 사들이는 값이 별 값 그대로라고 본다 */
  | "priceAsValue"
  /** 이용료를 내기 전 별빛으로 사들이는 값과 견준다 */
  | "rentIgnored"
  /** 사들이는 값이 별 값보다 많은 몫만 낸다고 본다 */
  | "extraOnly"
  /** 사들이는 값이 별 값의 두 배라고 본다 */
  | "double"
  /** 주인이 별을 잃는 것을 셈하지 않는다 */
  | "ownerKeeps"
  /** 별이 자산에 별 값 그대로 잡힌다고 본다 */
  | "fullAsset"
  /** 완성 덤을 셈하지 않는다 */
  | "noBonus";

/** 사들일 수 없는 까닭(`never`는 사들이기를 모르는 풀이만 낸다) */
export type Blocked = "ownerComplete" | "mortgaged" | "cash" | "never";

export interface TakeDetail {
  /** 그 별의 주인 */
  owner: number;
  /** 멈춰 내는 이용료 */
  rent: number;
  /** 사들이는 값 */
  price: number;
  /** 멈췄을 때 내 별빛 */
  cash: number;
  /** 사들일 수 없으면 그 까닭 */
  blocked: Blocked | null;
  /** 사들이면 그 별자리를 완성하나 */
  complete: boolean;
}

const groupSquares = (group: number) =>
  TUTORIAL_BOARD.groups[group]?.squares ?? [];

/**
 * 내가(0번 자리) 이 별에 멈춰 이용료를 낸 뒤 사들일 수 있나, 사들이면 완성하나. 엔진 도착 처리(`match.ts`
 * 별 칸)와 같은 차례: 이용료(맡긴 별은 0) → `canTakeOver` → 이용료를 낸 뒤 별빛이 사들이는 값 이상인가
 */
export function takeDetail(
  scene: BoardScene,
  star: string,
  variant?: Variant,
): TakeDetail {
  const facts = sceneFacts(scene);
  const sq = squareOfStar(star);
  const group = boardStar(star).group;
  const owner = facts.owners[sq] ?? -1;
  const mortgaged =
    variant === "noMortgageGuard"
      ? facts.mortgaged.map((m, i) => (i === sq ? false : m))
      : facts.mortgaged;
  const view: SceneFacts = { ...facts, mortgaged };
  const rent = rentOf(view, sq);
  const price =
    variant === "priceAsValue"
      ? boardStar(star).value
      : takeoverPriceOf(facts.board, sq);
  const cash = facts.cash[0] ?? 0;
  // 완성한 주인을 막는 줄을 모르는 풀이: 주인의 같은 별자리 다른 별을 없는 것처럼 엔진 조건에 넣는다
  const guardOwners =
    variant === "noCompleteGuard"
      ? view.owners.map((o, i) =>
          i !== sq && groupSquares(group).includes(i) && o === owner ? -1 : o,
        )
      : view.owners;
  const allowed = canTakeOver(
    { rules: sceneRules(scene), ...view, owners: guardOwners },
    0,
    sq,
  );
  const enough = (variant === "rentIgnored" ? cash : cash - rent) >= price;
  const blocked: Blocked | null =
    variant === "noTakeover"
      ? "never"
      : !allowed
        ? view.mortgaged[sq]
          ? "mortgaged"
          : "ownerComplete"
        : enough
          ? null
          : "cash";
  const after = facts.owners.map((o, i) =>
    i === sq || (variant === "takesGroup" && o === owner && o !== 0) ? 0 : o,
  );
  const counted =
    variant === "mortgagedNotMine"
      ? after.map((o, i) => (o === 0 && facts.mortgaged[i] ? -1 : o))
      : after;
  return {
    owner,
    rent,
    price,
    cash,
    blocked,
    complete: isComplete({ board: facts.board, owners: counted }, 0, group),
  };
}

/** 「사들이면 완성할까요?」 보기 */
export const TAKE_OPTIONS = ["완성해요", "완성하지 못해요", "사들일 수 없어요"];

/** 보기 차례: 0 완성해요, 1 완성하지 못해요, 2 사들일 수 없어요 */
export const takeAnswer = (d: TakeDetail) =>
  d.blocked ? 2 : d.complete ? 0 : 1;

export type AmountKind =
  /** 사들이는 값 */
  | "price"
  /** 사들이면 주인 자산이 느는 값 */
  | "ownerGain"
  /** 사들이면 내 자산이 바뀌는 값 */
  | "myChange";

/** 이용료를 낸 뒤(사들이기 직전) 판 사실 */
function afterRent(scene: BoardScene, star: string): SceneFacts {
  const facts = sceneFacts(scene);
  const d = takeDetail(scene, star);
  const cash = [...facts.cash];
  cash[0] = (cash[0] ?? 0) - d.rent;
  cash[d.owner] = (cash[d.owner] ?? 0) + d.rent;
  return { ...facts, cash };
}

/** 사들인 뒤 판 사실 */
function afterTake(scene: BoardScene, star: string): SceneFacts {
  const before = afterRent(scene, star);
  const d = takeDetail(scene, star);
  const sq = squareOfStar(star);
  const cash = [...before.cash];
  cash[0] = (cash[0] ?? 0) - d.price;
  cash[d.owner] = (cash[d.owner] ?? 0) + d.price;
  const owners = before.owners.map((o, i) => (i === sq ? 0 : o));
  return { ...before, cash, owners };
}

/** 셈하는 문제의 값(풀이를 주면 그 풀이로 틀리게). 맞는 값은 엔진 `takeoverPriceOf`·`assetsOf`로 센다 */
export function amountOf(
  scene: BoardScene,
  star: string,
  kind: AmountKind,
  variant?: Variant,
): number {
  const sq = squareOfStar(star);
  const value = boardStar(star).value;
  const d = takeDetail(scene, star);
  const asset = starAssetOf(TUTORIAL_BOARD, sq);
  if (kind === "price") {
    if (variant === "priceAsValue") return value;
    if (variant === "extraOnly") return d.price - value;
    if (variant === "double") return value * 2;
    return d.price;
  }
  const seat = kind === "ownerGain" ? d.owner : 0;
  const right =
    assetsOf(afterTake(scene, star), seat) -
    assetsOf(afterRent(scene, star), seat);
  const bonus = completeBonusOf(TUTORIAL_BOARD, boardStar(star).group);
  const sign = kind === "ownerGain" ? 1 : -1;
  if (variant === "priceAsValue") return right - sign * (d.price - value);
  if (variant === "fullAsset") return right + sign * (asset - value);
  if (variant === "ownerKeeps" && kind === "ownerGain") return right + asset;
  if (variant === "noBonus" && kind === "myChange" && d.complete)
    return right - bonus;
  return right;
}

/* ───────────── 문제 ───────────── */

/** 이름 붙인 개념(문제가 가르치는 것) */
export type Concept =
  /** 남의 별도 사들여 내 것으로 만들 수 있다 */
  | "takeover"
  /** 사들이면 그 별 하나만 온다 */
  | "oneStar"
  /** 맡긴 내 별도 별자리 별 수에 든다 */
  | "mortgagedCounts"
  /** 주인이 완성한 별자리의 별은 사들일 수 없다 */
  | "ownerComplete"
  /** 맡긴 별은 사들일 수 없다 */
  | "mortgagedTarget"
  /** 사들이는 값은 별 값의 1.5배 */
  | "price"
  /** 이용료를 먼저 내고 남은 별빛으로 사들인다 */
  | "rentFirst"
  /** 별은 자산에 별 값의 80%로 잡힌다 */
  | "starAsset"
  /** 완성하면 완성 덤이 자산에 더해진다 */
  | "bonus";

export const CONCEPT_VARIANT: Readonly<Record<Concept, Variant>> = {
  takeover: "noTakeover",
  oneStar: "takesGroup",
  mortgagedCounts: "mortgagedNotMine",
  ownerComplete: "noCompleteGuard",
  mortgagedTarget: "noMortgageGuard",
  price: "priceAsValue",
  rentFirst: "rentIgnored",
  starAsset: "fullAsset",
  bonus: "noBonus",
};

export type Ask =
  /** 「사들이면 완성할까요?」(완성해요·완성하지 못해요·사들일 수 없어요) */
  | { kind: "take"; star: string }
  /** 셈하는 문제(틀린 보기는 풀이로) */
  | { kind: "amount"; star: string; amount: AmountKind; wrong: Variant[] };

/** 보기 값과 정답 차례. 퀴즈 정답과 시험이 같이 쓴다(풀이를 주면 그 풀이로 셈한 답) */
export function judge(
  scene: BoardScene,
  ask: Ask,
  variant?: Variant,
): { answer: number; values: number[] } {
  if (ask.kind === "take") {
    const answer = takeAnswer(takeDetail(scene, ask.star, variant));
    return { answer, values: [answer] };
  }
  const right = amountOf(scene, ask.star, ask.amount, variant);
  const values = [
    amountOf(scene, ask.star, ask.amount),
    ...ask.wrong.map((w) => amountOf(scene, ask.star, ask.amount, w)),
  ].sort((a, b) => a - b);
  return { answer: values.indexOf(right), values };
}

export interface CompleteProblem {
  id: string;
  concept: Concept;
  scene: BoardScene;
  ask: Ask;
  quiz: Quiz;
  facts: CompleteFact[];
  /** 질문이 「…에 멈췄어요」라고 한 별(내 우주선이 거기 있다) */
  at: string;
}

const ko = (id: string) => boardStar(id).star.ko;
const groupKo = (id: string) => boardGroup(id).ko;
const groupIdOf = (star: string) =>
  TUTORIAL_BOARD.groups[boardStar(star).group]?.id ?? "";

/** 내 자산 변화 보기 */
const changeLabel = (v: number) =>
  `${money(Math.abs(v))} ${v >= 0 ? "늘어요" : "줄어요"}`;

/** 사들이는 값 조각 */
const takePriceOf = (f: Facts, star: string) =>
  f.add(
    "takePrice",
    star,
    takeoverPriceOf(TUTORIAL_BOARD, squareOfStar(star)),
    boardStar(star).value,
    NUMBERS.takeover,
  );

/** 이용료 조각 */
const rentText = (f: Facts, scene: BoardScene, star: string) => {
  const facts = sceneFacts(scene);
  const sq = squareOfStar(star);
  return f.add(
    "rent",
    star,
    rentOf(facts, sq),
    boardStar(star).value,
    rentPermille(facts, sq),
  );
};

/** 별 자산 조각 */
const starAssetText = (f: Facts, star: string) =>
  f.add(
    "starAsset",
    star,
    starAssetOf(TUTORIAL_BOARD, squareOfStar(star)),
    boardStar(star).value,
    NUMBERS.starAsset,
  );

/** 해설: 판정(`takeDetail`)이 확인한 것만 말한다 */
function takeExplain(f: Facts, scene: BoardScene, star: string): string {
  const d = takeDetail(scene, star);
  const facts = sceneFacts(scene);
  const group = boardStar(star).group;
  const gid = groupIdOf(star);
  const ownerName = f.add("seat", "", d.owner);
  if (d.blocked === "mortgaged")
    return `${topic(ko(star))} ${subj(ownerName)} 우주국에 맡긴 별이라 이용료가 없고, 사들일 수도 없어요.`;
  if (d.blocked === "ownerComplete")
    return `${subj(ownerName)} ${obj(groupKo(gid))} 완성했으니 그 별자리 별은 사들일 수 없어요. 이용료만 내요.`;
  const lines = [
    `${copula(f.add("left", "", d.cash - d.rent))}.`,
    `${copula(takePriceOf(f, star))}.`,
  ];
  if (d.blocked === "cash") {
    lines.push("남는 별빛이 사들이는 값보다 적어 사들일 수 없어요.");
    return lines.join(" ");
  }
  lines.push("남는 별빛이 사들이는 값 이상이라 사들일 수 있어요.");
  const others = groupSquares(group).filter((sq) => sq !== squareOfStar(star));
  const notMine = others.filter((sq) => facts.owners[sq] !== 0);
  const myMortgaged = others.filter(
    (sq) => facts.owners[sq] === 0 && facts.mortgaged[sq],
  );
  const name = (sq: number) => TUTORIAL_BOARD.squares[sq]?.star?.star.ko ?? "";
  if (d.complete) {
    if (myMortgaged.length > 0)
      lines.push(
        `맡긴 ${myMortgaged.map(name).join("·")}도 별자리 별 수에 들어요.`,
      );
    lines.push(`사들이면 ${groupKo(gid)} 별 셋이 모두 내 것이라 완성해요.`);
  } else
    lines.push(
      `사들여도 ${ko(star)} 하나만 내 것이 되고, ${topic(notMine.map(name).join("·"))} 그대로 ${subj(f.add("seat", "", facts.owners[notMine[0] ?? 0] ?? 0))} 가진 별이라 완성하지 못해요.`,
    );
  return lines.join(" ");
}

/** 셈하는 문제 해설 */
function amountExplain(
  f: Facts,
  scene: BoardScene,
  star: string,
  kind: AmountKind,
): string {
  const d = takeDetail(scene, star);
  if (kind === "price")
    return `${copula(takePriceOf(f, star))}. 주인은 ${f.add("extra", "", d.price - boardStar(star).value)} 받아요.`;
  if (kind === "ownerGain")
    return [
      `주인은 ${obj(takePriceOf(f, star))} 받아 별빛이 그만큼 늘고, ${subj(starAssetText(f, star))} 자산에서 빠져요.`,
      `그래서 ${f.add("ownerGain", star, amountOf(scene, star, "ownerGain"))}.`,
      "별을 잃어도 지금 자산은 오히려 늘어요.",
    ].join(" ");
  const gid = groupIdOf(star);
  return [
    `나는 ${obj(takePriceOf(f, star))} 내서 별빛이 그만큼 줄고, ${subj(starAssetText(f, star))} 자산에 더해져요.`,
    `${groupKo(gid)} 별 셋이 모두 내 것이 되어 ${subj(f.add("bonus", gid, completeBonusOf(TUTORIAL_BOARD, boardStar(star).group)))} 더해져요.`,
    `그래서 ${f.add("myChange", star, amountOf(scene, star, "myChange"))}.`,
  ].join(" ");
}

interface Spec {
  id: string;
  concept: Concept;
  round: number;
  /** 내 별빛(멈췄을 때) */
  cash: number;
  stars: ScenarioStar[];
  ask: Ask;
  /** 질문 글(사실을 받아 숫자를 쓴다) */
  question: (f: Facts, scene: BoardScene) => string;
}

function problem(spec: Spec): CompleteProblem {
  const at = spec.ask.star;
  const scene: BoardScene = {
    kind: "board",
    players: STRATEGY_PLAYERS,
    round: spec.round,
    cash: [spec.cash, 800, 800, 800],
    positions: [squareOfStar(at), 0, 0, 0],
    stars: spec.stars,
    marked: [squareOfStar(at)],
  };
  const f = new Facts();
  const question = spec.question(f, scene);
  const { answer, values } = judge(scene, spec.ask);
  const ask = spec.ask;
  const options =
    ask.kind === "take"
      ? TAKE_OPTIONS
      : values.map((v) =>
          ask.amount === "myChange" ? changeLabel(v) : money(v),
        );
  const explain =
    ask.kind === "take"
      ? takeExplain(f, scene, ask.star)
      : amountExplain(f, scene, ask.star, ask.amount);
  return {
    id: spec.id,
    concept: spec.concept,
    scene,
    ask,
    at,
    facts: f.list,
    quiz: {
      kind: "quiz",
      question,
      scene,
      options,
      answer,
      // 금액 보기는 판정 값을 작은 것부터 둔 것이라 화면에서 차례를 깨지 않는다
      ordered: ask.kind !== "take",
      explain,
    },
  };
}

/* ───────────── 문제 목록 ───────────── */

const mineOf = (...ids: string[]): ScenarioStar[] =>
  ids.map((id) => ({ square: squareOfStar(id), owner: 0 }));
const botOf = (...ids: string[]): ScenarioStar[] =>
  ids.map((id) => ({ square: squareOfStar(id), owner: 1 }));
const mortgagedOf = (owner: number, id: string): ScenarioStar => ({
  square: squareOfStar(id),
  owner,
  mortgaged: true,
});
const price = (f: Facts, id: string) => f.add("price", id, boardStar(id).value);
/** 질문 첫머리: 몇째 차례 */
const lead = (f: Facts, round: number) =>
  `넷이서 하는 기본 판의 ${copula(f.add("round", "", round))}.`;
/** 컴퓨터 1 */
const bot1 = (f: Facts) => f.add("seat", "", 1);
/** 이용료와 내 별빛 두 문장 */
const money2 = (f: Facts, scene: BoardScene, star: string) =>
  `${copula(rentText(f, scene, star))}. ${copula(f.add("cash", "", sceneFacts(scene).cash[0] ?? 0))}.`;
const takeQuestion = (star: string, rent = true) =>
  `${rent ? "이용료를 낸 뒤 " : ""}${obj(ko(star))} 사들이면 ${obj(groupKo(groupIdOf(star)))} 완성할까요?`;
const take = (star: string): Ask => ({ kind: "take", star });

const SPECS: Spec[] = [
  {
    id: "price",
    concept: "price",
    round: 6,
    cash: 800,
    stars: botOf("Arcturus"),
    ask: {
      kind: "amount",
      star: "Arcturus",
      amount: "price",
      wrong: ["priceAsValue", "extraOnly", "double"],
    },
    question: (f) =>
      `${lead(f, 6)} 내가 ${subj(bot1(f))} 가진 ${groupKo("Boo")}의 ${price(f, "Arcturus")}에 멈췄어요. 이용료를 낸 뒤 ${obj(ko("Arcturus"))} 사들이는 값은 얼마일까요?`,
  },
  {
    id: "take-third",
    concept: "takeover",
    round: 8,
    cash: 600,
    stars: [...mineOf("Algieba", "Denebola"), ...botOf("Regulus")],
    ask: take("Regulus"),
    question: (f, scene) =>
      `${lead(f, 8)} 내가 ${groupKo("Leo")}의 ${wa(ko("Algieba"))} ${obj(ko("Denebola"))} 가졌고, ${subj(bot1(f))} 가진 셋째 별 ${price(f, "Regulus")}에 멈췄어요. ${money2(f, scene, "Regulus")} ${takeQuestion("Regulus")}`,
  },
  {
    id: "take-one-star",
    concept: "oneStar",
    round: 8,
    cash: 600,
    stars: [...mineOf("Algieba"), ...botOf("Denebola", "Regulus")],
    ask: take("Regulus"),
    question: (f, scene) =>
      `${lead(f, 8)} 내가 ${groupKo("Leo")}의 ${obj(ko("Algieba"))} 가졌고, ${subj(bot1(f))} ${wa(ko("Denebola"))} ${obj(ko("Regulus"))} 가졌어요. 나는 ${price(f, "Regulus")}에 멈췄어요. ${money2(f, scene, "Regulus")} ${takeQuestion("Regulus")}`,
  },
  {
    id: "take-mortgaged-mine",
    concept: "mortgagedCounts",
    round: 10,
    cash: 600,
    stars: [mortgagedOf(0, "Sheliak"), ...mineOf("Sulafat"), ...botOf("Vega")],
    ask: take("Vega"),
    question: (f, scene) =>
      `${lead(f, 10)} 내가 ${groupKo("Lyr")}의 ${wa(ko("Sheliak"))} ${obj(ko("Sulafat"))} 가졌고, ${topic(ko("Sheliak"))} 우주국에 맡겼어요. ${subj(bot1(f))} 가진 셋째 별 ${price(f, "Vega")}에 멈췄어요. ${money2(f, scene, "Vega")} ${takeQuestion("Vega")}`,
  },
  {
    id: "owner-complete",
    concept: "ownerComplete",
    round: 10,
    cash: 600,
    stars: botOf("Izar", "Muphrid", "Arcturus"),
    ask: take("Muphrid"),
    question: (f, scene) =>
      `${lead(f, 10)} ${subj(bot1(f))} ${groupKo("Boo")} 별 셋을 모두 가졌어요. 나는 그 가운데 ${price(f, "Muphrid")}에 멈췄어요. ${money2(f, scene, "Muphrid")} ${takeQuestion("Muphrid")}`,
  },
  {
    id: "owner-mortgaged",
    concept: "mortgagedTarget",
    round: 12,
    cash: 600,
    stars: [...mineOf("Alshain", "Tarazed"), mortgagedOf(1, "Altair")],
    ask: take("Altair"),
    question: (f, scene) =>
      `${lead(f, 12)} 내가 ${groupKo("Aql")}의 ${wa(ko("Alshain"))} ${obj(ko("Tarazed"))} 가졌고, ${subj(bot1(f))} 가진 셋째 별 ${price(f, "Altair")}에 멈췄어요. ${topic(bot1(f))} ${obj(ko("Altair"))} 우주국에 맡겼어요. ${copula(f.add("cash", "", sceneFacts(scene).cash[0] ?? 0))}. ${takeQuestion("Altair", false)}`,
  },
  {
    id: "take-other-owner",
    concept: "takeover",
    round: 8,
    cash: 600,
    stars: [
      ...mineOf("Alpheratz"),
      { square: squareOfStar("Almach"), owner: 2 },
      ...botOf("Mirach"),
    ],
    ask: take("Mirach"),
    question: (f, scene) =>
      `${lead(f, 8)} 내가 ${groupKo("And")}의 ${obj(ko("Alpheratz"))} 가졌고, ${subj(f.add("seat", "", 2))} ${obj(ko("Almach"))} 가졌어요. 나는 ${subj(bot1(f))} 가진 ${price(f, "Mirach")}에 멈췄어요. ${money2(f, scene, "Mirach")} ${takeQuestion("Mirach")}`,
  },
  {
    id: "rent-first",
    concept: "rentFirst",
    round: 8,
    cash: 330,
    stars: [...mineOf("Bellatrix"), ...botOf("Betelgeuse", "Rigel")],
    ask: take("Rigel"),
    question: (f, scene) =>
      `${lead(f, 8)} 내가 ${groupKo("Ori")}의 ${obj(ko("Bellatrix"))} 가졌고, ${subj(bot1(f))} ${wa(ko("Betelgeuse"))} ${obj(ko("Rigel"))} 가졌어요. 나는 ${price(f, "Rigel")}에 멈췄어요. ${money2(f, scene, "Rigel")} ${takeQuestion("Rigel")}`,
  },
  {
    id: "owner-gain",
    concept: "starAsset",
    round: 6,
    cash: 800,
    stars: botOf("Arcturus"),
    ask: {
      kind: "amount",
      star: "Arcturus",
      amount: "ownerGain",
      wrong: ["ownerKeeps", "fullAsset", "priceAsValue"],
    },
    question: (f) =>
      `${lead(f, 6)} 내가 ${subj(bot1(f))} 가진 ${groupKo("Boo")}의 ${price(f, "Arcturus")}에 멈췄어요. 이용료를 낸 뒤 내가 ${obj(ko("Arcturus"))} 사들여요. 이용료는 빼고, 사들이기로 ${bot1(f)}의 자산은 얼마나 늘까요?`,
  },
  {
    id: "my-change",
    concept: "bonus",
    round: 10,
    cash: 600,
    stars: [...mineOf("Betelgeuse", "Rigel"), ...botOf("Bellatrix")],
    ask: {
      kind: "amount",
      star: "Bellatrix",
      amount: "myChange",
      wrong: ["noBonus", "priceAsValue"],
    },
    question: (f) =>
      `${lead(f, 10)} 내가 ${groupKo("Ori")}의 ${wa(ko("Betelgeuse"))} ${obj(ko("Rigel"))} 가졌고, ${subj(bot1(f))} 가진 셋째 별 ${price(f, "Bellatrix")}에 멈췄어요. ${copula(f.add("bonus", "Ori", completeBonusOf(TUTORIAL_BOARD, boardStar("Rigel").group)))}. 이용료를 낸 뒤 ${obj(ko("Bellatrix"))} 사들여요. 이용료는 빼고, 사들이기로 내 자산은 얼마나 바뀔까요?`,
  },
];

export const completeProblems = once((): readonly CompleteProblem[] =>
  SPECS.map(problem),
);

/* ───────────── 설명 ───────────── */

/** bench 기록에서 읽은 퍼센트(정수로 반올림) */
export function benchPercents(record: {
  games: number;
  completedSeats: number;
  completedWins: number;
  otherSeats: number;
  otherWins: number;
}) {
  return {
    done: Math.round((100 * record.completedWins) / record.completedSeats),
    none: Math.round((100 * record.otherWins) / record.otherSeats),
    share: Math.round((100 * record.completedWins) / record.games),
  };
}

export interface CompleteExplain {
  step: Explain;
  facts: CompleteFact[];
}

function explains(): CompleteExplain[] {
  const a = new Facts();
  const bench = benchPercents(BENCH);
  const win = {
    kind: "explain" as const,
    title: "이긴 사람은 대개 완성했어요",
    body: [
      `**별빛**(✦)은 이 게임의 돈이에요. 별을 사면 그 별에 **정거장** 1단이 서고, 남이 내 별에 멈추면 이용료를 받아요. 1단 이용료는 ${copula(a.add("rule", "single", NUMBERS.rent.single))}. 같은 별자리 별을 둘 가진 주인의 별은 ${copula(a.add("rule", "pair", NUMBERS.rent.pair))}. 이용료는 ${copula(a.add("rounding", "", 10))}.`,
      `같은 별자리 별 셋을 모두 가지면 **별자리 완성**이에요. 완성하면 그 별자리 1단 이용료가 ${ro(a.add("rule", "completeShare", NUMBERS.rent.complete))} 오르고, 정거장을 2단 이상으로 올릴 수 있어요.`,
      "**자산**은 별빛에 가진 별과 올린 정거장을 더한 값이고, 순위는 자산으로 매겨요. 별자리를 완성하는 순간 **완성 덤**도 자산에 더해져요. 완성 덤은 그 별자리에서 가장 비싼 별을 뺀 보통 별 하나의 값이에요.",
      `컴퓨터 중수 넷이 둔 기본 판 ${a.add("games", "", BENCH.games)}에서, 판이 끝날 때 ${was(a.add("benchDone", "", bench.done))}고 ${pastCopula(a.add("benchNone", "", bench.none))}. ${copula(a.add("benchShare", "", bench.share))}.`,
      "컴퓨터끼리 둔 판이라 사람끼리 하는 판과는 다를 수 있어요. 완성해서 이긴 것인지, 앞서 있어서 완성할 여유가 생긴 것인지도 이 숫자로는 가를 수 없어요. 그래도 이긴 사람은 대개 별자리를 완성했어요.",
      "셋째 별을 얻는 길은 셋이에요. 주인 없는 별에 멈추면 사고, 누가 사지 않고 넘긴 별은 **봉투 입찰**(모두가 값을 몰래 한 번 적어 내고 가장 높은 값을 낸 사람이 사는 것)로 사요. 남이 가진 별은 이용료를 낸 뒤 주인에게서 사 올 수 있는데, 이것을 **사들이기**라고 해요.",
    ],
  };
  const b = new Facts();
  const take = {
    kind: "explain" as const,
    title: "사들이기",
    body: [
      `**사들이기**는 남의 별에 멈춰 이용료를 낸 뒤, 그 별을 ${b.add("times", "takeover", NUMBERS.takeover)}에 주인에게서 사는 거예요. 주인은 거절할 수 없어요.`,
      "이용료를 내고 남는 별빛이 사들이는 값보다 적으면 사들일 수 없어요. 이용료를 낼 별빛이 모자랐던 차례에도 사들일 수 없어요.",
      "사들이면 그 별 하나만 내 것이 돼요. 주인이 같은 별자리에 가진 다른 별은 그대로 주인 것이에요.",
      `별 하나는 자산에 ${ro(b.add("rule", "starAsset", NUMBERS.starAsset))} 잡혀요. 사들이는 사람은 낸 값만큼 별빛이 줄고 그 별이 자산에 더해져요. 주인은 받은 값만큼 별빛이 늘고 그 별이 자산에서 빠져요.`,
    ],
  };
  const c = new Facts();
  const blocked = {
    kind: "explain" as const,
    title: "사들일 수 없는 별",
    body: [
      "주인이 완성한 별자리의 별은 사들일 수 없어요. 정거장은 완성한 별자리에만 2단 이상으로 올라가니, 정거장이 2단 이상인 별도 사들일 수 없어요.",
      "**맡긴 별**은 별빛이 모자랄 때 **우주국**(게임 속 관리 기관)에 맡기고 별빛을 받은 별이에요. 맡긴 별은 이용료를 받지 않고, 사들일 수도 없어요.",
      "맡긴 별도 같은 별자리 별 수에는 들어요. 내 별 하나를 맡겼어도 그 별자리 별 셋을 모두 가지면 완성이에요.",
    ],
  };
  return [
    { step: win, facts: a.list },
    { step: take, facts: b.list },
    { step: blocked, facts: c.list },
  ];
}

export const completeExplains = once((): readonly CompleteExplain[] =>
  explains(),
);

/** 중급 「별자리 완성이 승부」 */
export const COMPLETE_LESSON = lazyLesson<GalaxyLesson>(
  {
    id: "complete",
    title: "별자리 완성이 승부",
    summary: "남의 별을 사 와서 별자리를 완성할 수 있는지 가른다",
  },
  () => [
    ...completeExplains().map((e) => e.step),
    ...completeProblems().map((p) => p.quiz),
  ],
);
