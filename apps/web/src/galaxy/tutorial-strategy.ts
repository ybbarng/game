/*
 * 은하 한 바퀴 배우기 중급 「무엇을 살까」·「언제 올릴까」(docs/60-curriculum-galaxy.md 3절 차례 2).
 *
 * 정답은 손으로 쓰지 않는다. 장면을 컴퓨터 고수와 같은 기대 이용료 셈(`@game/galaxy-ai` `buyOutlook`·`raiseOutlook`,
 * 속은 고수가 정거장을 올릴 때 쓰는 `incomeOn`)에 넣어 「기대 자산」(자산 + 남은 판에 받을 이용료의 평균)이
 * 어떻게 바뀌는지로 정한다. 퀴즈 정답·보기와 시험(`tutorial-strategy.test.ts`)이 같은 판정 함수(`judge`)를 쓴다.
 * 글 속 숫자는 모두 사실(`Fact`)이 「대상 이름 + 값」으로 채운다. 시험이 사실마다 값을 따로 다시 세고, 사실 밖에 숫자가 없는지 본다.
 *
 * 장면은 넷이서 하는 기본 판(한 사람이 20차례)이다. 칸 밟힘은 엔진 규칙(더블·소행성대·혜성·공문 이동)으로 센
 * 판 전체 평균(`landingRate`)이고, 셈의 가정(우주선 자리를 보지 않음, 제철·달·앞으로 바뀔 별은 넣지 않음)은 설명 글에 밝힌다.
 */
import {
  breakEvenTurns,
  buyOutlook,
  landingRate,
  type Outlook,
  opponentTurns,
  raiseOutlook,
} from "@game/galaxy-ai";
import {
  buildCostOf,
  levelCostAt,
  NUMBERS,
  rentOf,
  type ScenarioStar,
  sellValue,
  starAssetOf,
  turnLimitOf,
} from "@game/galaxy-engine";

import { copula, obj, ro, subj, topic, wa } from "@/lib/josa";
import { lazyLesson, once } from "@/tutorial/lazy-lesson";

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

type Step = GalaxyLesson["steps"][number];
type Quiz = Extract<Step, { kind: "quiz" }>;
type Explain = Extract<Step, { kind: "explain" }>;

/** 멈추는 평균을 글에 보이는 소수 자리 수 */
const RATE_DIGITS = 3;

/**
 * 셈에 쓰는 칸 밟힘(판 전체 평균: 상대 한 사람의 한 차례에 그 칸에 멈추는 평균 횟수). 글에 보이는 값
 * (소수 셋째 자리로 반올림)으로 셈해, 배우는 사람이 해설의 숫자로 다시 셈하면 같은 값이 나온다
 */
export const strategyRate = once((): readonly number[] =>
  landingRate(TUTORIAL_BOARD).map((r) => Number(r.toFixed(RATE_DIGITS))),
);

/** 전략 단원 장면은 넷이서(나와 컴퓨터 셋) 기본 판 */
export const STRATEGY_PLAYERS = 4;
const OPPONENTS = STRATEGY_PLAYERS - 1;
const COUNT_WORD: Readonly<Record<number, string>> = {
  1: "하나",
  2: "둘",
  3: "셋",
};

/* ───────────── 사실: 글 속 숫자 ───────────── */

export type FactKind =
  /** 몇째 차례(values: 차례) */
  | "round"
  /** 남은 상대 차례(values: 상대 수, 남은 차례, 남은 상대 차례) */
  | "turns"
  /** 별 값(values: 값) */
  | "price"
  /** 사는 순간 줄어드는 자산(values: 줄어드는 자산) */
  | "buyDrop"
  /** 정거장 한 단 값(values: 값) */
  | "levelCost"
  /** 올리는 순간 줄어드는 자산(values: 낸 값, 자산에 잡히는 값) */
  | "raiseDrop"
  /** 완성 덤(target 별자리, values: 덤) */
  | "bonus"
  /** 새로 산 별의 이용료(values: 이용료, 별 값, 천분율) */
  | "rent"
  /** 행동으로 바뀌는 그 별 이용료(values: 전, 별 값, 전 천분율, 뒤, 뒤 천분율) */
  | "rentChange"
  /** 상대 한 사람이 한 차례에 그 별에 멈추는 평균(values: 평균) */
  | "rate"
  /** 별을 사서 남은 판에 더 받을 이용료(values: 기댓값) */
  | "buyIncome"
  /** 정거장을 올려 남은 판에 더 받을 이용료(values: 기댓값) */
  | "raiseIncome"
  /** 별을 사면 바뀌는 기대 자산(values: 변화) */
  | "buyNet"
  /** 정거장을 올리면 바뀌는 기대 자산(values: 변화) */
  | "raiseNet"
  /** 본전 차례(values: 차례, 줄어든 자산, 늘어난 이용료, 멈추는 평균) */
  | "breakEven"
  /** 규칙 표의 천분율(target은 규칙 이름 `RULE_NAMES`, values: 천분율) */
  | "rule"
  /** 판 전체 별 칸 밟힘의 가장 작은·큰 값과 몇 차례에 한 번(values: 최소, 최대, 차례) */
  | "rateRange"
  /** 판 길이(values: 한 사람의 차례 수) */
  | "length"
  /** 이용료 반올림 단위(values: 단위) */
  | "rounding"
  /** 판 그림의 자리 이름(values: 자리 번호, 나는 0) */
  | "seat";

/** 이용료는 이 단위로 반올림한다(엔진 `round10`) */
const ROUND_UNIT = 10;

/** 규칙 이름(사실의 target) → 글에 쓰는 이름 */
export const RULE_NAMES = {
  starAsset: "별 값의",
  single: "별 값의",
  pair: "별 값의",
  completeShare: "별 값의",
  complete: "완성한 1단이 별 값의",
  level2: "2단이 별 값의",
  level3: "3단이 별 값의",
  grand: "큰 정거장이 별 값의",
  sellBack: "한 단 값의",
  revisitBuild: "한 단 값의",
  takeover: "별 값의",
} as const;
export type RuleName = keyof typeof RULE_NAMES;

/**
 * 글 속 숫자 하나와 그 대상. `text`는 `factText`가 대상 이름과 값으로 만든 조각이고, 글은 이 조각을 그대로 잇는다.
 * 시험은 `kind`·`target`으로 값을 따로 다시 세어 `factText`로 다시 만든 조각이 같은지 본다
 */
export interface Fact {
  kind: FactKind;
  /** 별 id, 별자리 약어, 규칙 이름, 또는 판 전체("") */
  target: string;
  values: number[];
  text: string;
}

/** 셈 값(소수)은 반올림한 정수로 보이고, 정수가 아니면 「약」을 붙인다 */
const about = (x: number) =>
  Number.isInteger(x) ? money(x) : `약 ${money(Math.round(x))}`;
const rateText = (x: number) => x.toFixed(RATE_DIGITS);
const pct = (permille: number) => `${permille / 10}%`;

/** 대상 이름 */
export function targetName(target: string): string {
  if (target === "") return "";
  if (target in RULE_NAMES) return RULE_NAMES[target as RuleName];
  if (TUTORIAL_BOARD.groups.some((g) => g.id === target))
    return boardGroup(target).ko;
  return boardStar(target).star.ko;
}

/** 사실의 글 조각(대상 이름 + 값). 시험도 이 함수로 다시 만든 조각과 견준다 */
export function factText(
  kind: FactKind,
  target: string,
  values: readonly number[],
): string {
  const name = targetName(target);
  const [a = 0, b = 0, c = 0] = values;
  const [d = 0, e = 0] = values.slice(3);
  /** 별 값 × 천분율이 반올림 단위로 떨어지지 않으면 반올림했다고 밝힌다 */
  const rounded = (...permilles: number[]) =>
    permilles.some((p) => (b * p) % (ROUND_UNIT * 1000) !== 0)
      ? `, ${ROUND_UNIT} 단위로 반올림`
      : "";
  switch (kind) {
    case "round":
      return `${a}차례째`;
    case "turns":
      return `남은 상대 차례는 상대 ${COUNT_WORD[a] ?? a} × 남은 차례 ${b}번 = ${c}번`;
    case "price":
      return `${name}(${money(a)})`;
    case "buyDrop":
      return `${topic(name)} 사는 순간 자산을 ${money(a)} 줄여요`;
    case "levelCost":
      return `${name} 정거장 한 단 값 ${money(a)}`;
    case "raiseDrop":
      return a === b
        ? `${name} 정거장을 한 단 올리는 데 ${obj(money(a))} 내고 자산에도 ${subj(money(b))} 그대로 잡혀 자산이 줄지 않아요`
        : `${name} 정거장을 한 단 올리는 데 ${obj(money(a))} 내고 자산에는 ${money(b)}만 잡혀 자산이 ${money(a - b)} 줄어요`;
    case "bonus":
      return `${name} 완성 덤 ${money(a)}`;
    // rent values: 이용료, 별 값, 천분율 / rentChange values: 전, 별 값, 전 천분율, 뒤, 뒤 천분율
    case "rent":
      return `${name} 이용료 ${money(a)}(${money(b)}의 ${pct(c)}${rounded(c)})`;
    case "rentChange":
      return `${name} 이용료 ${money(a)} → ${money(d)}(${money(b)}의 ${pct(c)} → ${pct(e)}${rounded(c, e)})`;
    case "rate":
      return `${name}에 멈추는 평균은 ${rateText(a)}번`;
    case "buyIncome":
      return `${obj(name)} 사서 남은 판에 더 받을 이용료는 ${about(a)}`;
    case "raiseIncome":
      return `${name} 정거장을 올려 남은 판에 더 받을 이용료는 ${about(a)}`;
    case "buyNet":
      return `${obj(name)} 사면 기대 자산이 ${about(Math.abs(a))} ${a >= 0 ? "늘어요" : "줄어요"}`;
    case "raiseNet":
      return `${name} 정거장을 올리면 기대 자산이 ${about(Math.abs(a))} ${a >= 0 ? "늘어요" : "줄어요"}`;
    // values: 본전 차례, 줄어든 자산, 늘어난 이용료, 멈추는 평균
    case "breakEven":
      return `본전 차례는 줄어든 자산 ${money(b)} ÷ (늘어난 이용료 ${money(c)} × 멈추는 평균 ${rateText(d)}번) = 약 ${Math.round(a)}번`;
    case "rule":
      return `${name} ${pct(a)}`;
    case "rateRange":
      return `한 차례에 ${rateText(a)}~${rateText(b)}번, 대략 ${c}차례에 한 번`;
    case "length":
      return `한 사람이 ${a}차례`;
    case "rounding":
      return `${a} 단위로 반올림한 값`;
    case "seat":
      return seatLabel(a, 0, null, STRATEGY_PLAYERS);
  }
}

/** 사실을 모으며 글 조각을 내는 도구 */
class Facts {
  readonly list: Fact[] = [];
  add(kind: FactKind, target: string, ...values: number[]): string {
    const text = factText(kind, target, values);
    this.list.push({ kind, target, values, text });
    return text;
  }
}

/* ───────────── 행동과 셈 ───────────── */

export type Act =
  | { type: "buy"; star: string }
  | { type: "raise"; star: string; half?: boolean }
  | { type: "none" };

/**
 * 셈을 일부러 틀리게 하는 갈래(개념을 모르면 어떻게 틀리나). 시험이 문제마다 이름 붙인 개념의 갈래로 셈하면
 * 답이 달라지는지 보고, 금액·차례 문제의 틀린 보기도 이 갈래로 낸다
 */
export type Variant =
  /** 받을 이용료를 셈하지 않는다(줄어드는 자산만 본다) */
  | "noIncome"
  /** 남은 판이 아니라 판 전체 차례로 셈한다 */
  | "fullGame"
  /** 상대 한 사람의 차례로만 셈한다(상대 수를 곱하지 않는다) */
  | "oneOpponent"
  /** 같은 별자리의 내 별을 없는 것으로 본다(잇기를 모른다) */
  | "noLink"
  /** 같은 별자리의 남의 별을 내 별처럼 본다 */
  | "oppAsMine"
  /** 완성 덤을 셈하지 않는다 */
  | "noBonus"
  /** 다시 멈춘 차례의 반값을 모른다(한 단 값을 다 낸다) */
  | "noHalf"
  /** 어느 단이든 완성 1단 → 2단만큼만 이용료가 는다고 본다 */
  | "flatStep"
  /** 이용료 대신 별 값을 곱한다 */
  | "valueAsRent"
  /** 늘어나는 몫 대신 올린 뒤 이용료 전체를 곱한다 */
  | "fullRent"
  /** 자산에 절반이 잡히는 것을 모르고 한 단 값을 다 잃는다고 본다 */
  | "fullCost"
  /** 본전 상대 차례를 차례(한 사람의 차례) 수로 착각한다 */
  | "roundsNotTurns";

const ZERO: Outlook = { assets: 0, income: 0, net: 0, perTurn: 0 };

const groupIndexOf = (star: string) => boardStar(star).group;
const groupIdOf = (star: string) =>
  TUTORIAL_BOARD.groups[groupIndexOf(star)]?.id ?? "";
const groupStars = (star: string) =>
  TUTORIAL_BOARD.groups[groupIndexOf(star)]?.squares ?? [];

/** 갈래에 맞게 고친 장면(잇기·남의 별) */
function sceneFor(scene: BoardScene, act: Act, variant?: Variant): BoardScene {
  if (act.type !== "buy") return scene;
  const group = groupStars(act.star);
  const stars = scene.stars ?? [];
  if (variant === "noLink")
    return {
      ...scene,
      stars: stars.filter((s) => !(group.includes(s.square) && s.owner === 0)),
    };
  if (variant === "oppAsMine")
    return {
      ...scene,
      stars: stars.map((s) =>
        group.includes(s.square) ? { ...s, owner: 0 } : s,
      ),
    };
  return scene;
}

/** 이 장면의 남은 상대 차례(엔진 `opponentTurns`: 남은 차례(이번 포함) × 상대 수) */
export function turnsOf(scene: BoardScene): number {
  return opponentTurns(
    {
      rules: sceneRules(scene),
      round: scene.round ?? 1,
      out: sceneFacts(scene).out,
    },
    0,
  );
}

/** 올릴 때 내는 값(다시 멈춘 차례면 엔진 `buildCostOf`가 반값을 낸다) */
export function raiseCost(facts: SceneFacts, star: string, half: boolean) {
  return buildCostOf(
    {
      board: facts.board,
      turn: {
        seat: 0,
        doubles: 0,
        rolls: 0,
        next: "roll",
        again: false,
        revisit: half ? groupIndexOf(star) : null,
      },
    },
    0,
    squareOfStar(star),
  );
}

/** 행동 하나의 기대 자산 셈(갈래가 있으면 그 갈래로 틀리게) */
export function outlookOf(
  scene: BoardScene,
  act: Act,
  variant?: Variant,
  /** 칸 밟힘을 바꿔 셈한다(시험이 설명 글의 범위 끝값으로 셈해 볼 때) */
  landing: readonly number[] = strategyRate(),
): Outlook {
  if (act.type === "none") return ZERO;
  const players = sceneRules(scene).players;
  let turns = turnsOf(scene);
  if (variant === "fullGame")
    turns = (turnLimitOf(sceneRules(scene)) ?? 0) * (players - 1);
  if (variant === "oneOpponent") turns /= players - 1;
  const rate = variant === "noIncome" ? landing.map(() => 0) : landing;
  const facts = sceneFacts(sceneFor(scene, act, variant));
  const square = squareOfStar(act.star);
  if (act.type === "buy") {
    const o = buyOutlook(facts, 0, square, rate, turns);
    if (variant === "noBonus") {
      const loss = starAssetOf(facts.board, square) - boardStar(act.star).value;
      return { ...o, assets: loss, net: loss + o.income };
    }
    if (variant === "valueAsRent") {
      const income = boardStar(act.star).value * (rate[square] ?? 0) * turns;
      return { ...o, income, net: o.assets + income, perTurn: income / turns };
    }
    return o;
  }
  const cost = raiseCost(facts, act.star, !!act.half && variant !== "noHalf");
  const o = raiseOutlook(facts, 0, square, cost, rate, turns);
  if (variant === "flatStep") {
    const flat = { ...facts, levels: [...facts.levels] };
    for (const sq of groupStars(act.star)) flat.levels[sq] = 1;
    const base = raiseOutlook(flat, 0, square, cost, rate, turns);
    return { ...o, income: base.income, net: o.assets + base.income };
  }
  if (variant === "fullRent") {
    const levels = [...facts.levels];
    levels[square] = (levels[square] ?? 1) + 1;
    const income =
      rentOf({ ...facts, levels }, square) * (rate[square] ?? 0) * turns;
    return { ...o, income, net: o.assets + income, perTurn: income / turns };
  }
  if (variant === "fullCost")
    return { ...o, assets: -cost, net: o.income - cost };
  return o;
}

/**
 * 줄어드는 자산과 늘어나는 것(받을 이용료 + 완성 덤)이 얼마나 갈리나: 둘 가운데 큰 값에 견준 차이.
 * 시험이 0.2(20%) 넘는 장면만 쓰는지 본다(docs/60 0절)
 */
export function clearness(o: Outlook): number {
  const loss = Math.max(0, -o.assets);
  const gain = o.income + Math.max(0, o.assets);
  const top = Math.max(loss, gain);
  return top === 0 ? 0 : Math.abs(gain - loss) / top;
}

/* ───────────── 문제 ───────────── */

/** 이름 붙인 개념(문제가 가르치는 것). 시험은 개념마다 정한 갈래(`CONCEPT_VARIANT`)로 셈하면 답이 달라지는지 본다 */
export type Concept =
  /** 받을 이용료가 줄어드는 자산보다 크다 */
  | "income"
  /** 남은 차례가 적으면 되찾지 못한다 */
  | "remaining"
  /** 잇는 별은 가진 별의 이용료도 올린다 */
  | "link"
  /** 남의 별과는 이어지지 않는다 */
  | "notLinked"
  /** 완성 덤 */
  | "bonus"
  /** 반값으로 올리면 자산이 줄지 않는다 */
  | "half"
  /** 올린 단은 자산에 한 단 값의 절반이 잡힌다 */
  | "kept"
  /** 위 단계일수록 이용료가 많이 는다 */
  | "steps"
  /** 상대 수를 곱한다 */
  | "opponents";

export const CONCEPT_VARIANT: Readonly<Record<Concept, Variant>> = {
  income: "noIncome",
  remaining: "fullGame",
  link: "noLink",
  notLinked: "oppAsMine",
  bonus: "noBonus",
  half: "noHalf",
  kept: "fullCost",
  steps: "flatStep",
  opponents: "oneOpponent",
};

export type Ask =
  /** 「기대 자산이 늘어요 / 줄어요」 */
  | { kind: "sign"; act: Act }
  /** 행동 몇 가지 가운데 기대 자산이 가장 많이 느는 것 */
  | { kind: "pick"; acts: Act[] }
  /** 남은 판에 더 받을 이용료(틀린 보기는 갈래로) */
  | { kind: "income"; act: Act; wrong: Variant[] }
  /** 본전 차례(틀린 보기는 갈래로) */
  | { kind: "breakEven"; act: Act; wrong: Variant[] };

export interface StrategyProblem {
  id: string;
  lesson: "what" | "when";
  concept: Concept;
  scene: BoardScene;
  ask: Ask;
  quiz: Quiz;
  /** 질문·보기·해설의 숫자 */
  facts: Fact[];
  /** 질문이 「…에 멈췄어요」라고 한 별(내 우주선이 거기 있다) */
  at?: string;
}

export const SIGN_OPTIONS = ["늘어요", "줄어요"];

/** 보기 값과 정답 차례. 퀴즈 정답과 시험이 같이 쓴다(갈래를 주면 그 갈래로 틀리게 셈한 답) */
export function judge(
  scene: BoardScene,
  ask: Ask,
  variant?: Variant,
  landing: readonly number[] = strategyRate(),
): { answer: number; values: number[] } {
  switch (ask.kind) {
    case "sign": {
      const net = outlookOf(scene, ask.act, variant, landing).net;
      return { answer: net >= 0 ? 0 : 1, values: [net] };
    }
    case "pick": {
      const nets = ask.acts.map(
        (a) => outlookOf(scene, a, variant, landing).net,
      );
      return { answer: nets.indexOf(Math.max(...nets)), values: nets };
    }
    case "income":
    case "breakEven": {
      const amount = (v?: Variant) => {
        const o = outlookOf(scene, ask.act, v, landing);
        const raw = ask.kind === "income" ? o.income : breakEvenTurns(o);
        return Math.round(v === "roundsNotTurns" ? raw / OPPONENTS : raw);
      };
      const right = amount(variant);
      const values = [right, ...ask.wrong.map((w) => amount(w))].sort(
        (a, b) => a - b,
      );
      return { answer: values.indexOf(right), values };
    }
  }
}

/* ───────────── 해설 글 ───────────── */

const ko = (id: string) => boardStar(id).star.ko;

/** 행동 뒤 판 사실(제철·달 없이, 셈과 같게) */
function afterFacts(facts: SceneFacts, act: Act): SceneFacts {
  const plain = { ...facts, season: null, meteor: false, moon: null };
  if (act.type === "none") return plain;
  const square = squareOfStar(act.star);
  const owners = [...plain.owners];
  const levels = [...plain.levels];
  if (act.type === "buy") {
    owners[square] = 0;
    levels[square] = 1;
  } else levels[square] = (levels[square] ?? 1) + 1;
  return { ...plain, owners, levels };
}

/** 줄어드는 자산(과 완성 덤) 문장 */
function dropText(f: Facts, scene: BoardScene, act: Act): string {
  if (act.type === "none") return "";
  const facts = sceneFacts(scene);
  const square = squareOfStar(act.star);
  if (act.type === "buy") {
    const drop = boardStar(act.star).value - starAssetOf(facts.board, square);
    const o = outlookOf(scene, act);
    const bonus = o.assets + drop;
    const lines = [`${f.add("buyDrop", act.star, drop)}.`];
    if (bonus > 0)
      lines.push(
        `그 대신 별자리를 완성해 ${subj(f.add("bonus", groupIdOf(act.star), bonus))} 자산에 더해져요.`,
      );
    return lines.join(" ");
  }
  const paid = raiseCost(facts, act.star, !!act.half);
  const kept = sellValue(facts.board, square);
  const revisit = act.half
    ? `${targetName(groupIdOf(act.star))} 별에 다시 멈춘 차례라 반값으로 올려요. `
    : "";
  return `${revisit}${f.add("raiseDrop", act.star, paid, kept)}.`;
}

/** 이 별 이용료의 천분율(정거장 단, 1단이면 주인이 그 별자리 별을 몇 개 가졌나) */
export function rentPermille(facts: SceneFacts, square: number): number {
  const level = facts.levels[square] ?? 1;
  const r = NUMBERS.rent;
  if (level >= 4) return r.grand;
  if (level === 3) return r.level3;
  if (level === 2) return r.level2;
  const group = TUTORIAL_BOARD.groups.find((g) => g.squares.includes(square));
  const owner = facts.owners[square];
  const owned =
    group?.squares.filter((sq) => facts.owners[sq] === owner).length ?? 0;
  if (owned === group?.squares.length) return r.complete;
  return owned >= 2 ? r.pair : r.single;
}

interface Change {
  id: string;
  square: number;
  from: number;
  to: number;
}

/** 행동으로 달라지는 내 별 이용료 */
function changesOf(scene: BoardScene, act: Act): Change[] {
  const facts = sceneFacts(scene);
  const before = afterFacts(facts, { type: "none" });
  const after = afterFacts(facts, act);
  const out: Change[] = [];
  for (const sq of TUTORIAL_BOARD.squares) {
    const star = sq.star;
    if (!star || after.owners[sq.index] !== 0 || after.mortgaged[sq.index])
      continue;
    const from = before.owners[sq.index] === 0 ? rentOf(before, sq.index) : 0;
    const to = rentOf(after, sq.index);
    if (from !== to) out.push({ id: star.star.id, square: sq.index, from, to });
  }
  return out;
}

/** 달라지는 이용료 사실(새로 산 별은 이용료, 가진 별은 전 → 뒤) */
function changeText(f: Facts, scene: BoardScene, act: Act, c: Change) {
  const facts = sceneFacts(scene);
  const value = boardStar(c.id).value;
  const to = rentPermille(afterFacts(facts, act), c.square);
  return c.from === 0
    ? f.add("rent", c.id, c.to, value, to)
    : f.add(
        "rentChange",
        c.id,
        c.from,
        value,
        rentPermille(facts, c.square),
        c.to,
        to,
      );
}

/** 이용료와 멈추는 평균 두 문장 */
function rentLines(f: Facts, scene: BoardScene, act: Act): string[] {
  if (act.type === "none") return [];
  const changed = changesOf(scene, act);
  return [
    `${act.type === "buy" ? "사면" : "올리면"} 달라지는 이용료는 ${copula(changed.map((c) => changeText(f, scene, act, c)).join(", "))}.`,
    `상대 한 사람이 한 차례에 ${copula(changed.map((c) => f.add("rate", c.id, strategyRate()[c.square] ?? 0)).join(", "))}.`,
  ];
}

/**
 * 셈을 펼친 해설: 줄어드는 자산 → 달라지는 이용료 → 멈추는 평균 → 남은 상대 차례 → 받을 이용료 → 기대 자산.
 * `turns`가 없으면(견주는 문제) 남은 상대 차례 문장은 앞에서 한 번만 쓴다
 */
function explainAct(
  f: Facts,
  scene: BoardScene,
  act: Act,
  turns: string | null,
): string {
  if (act.type === "none") return "";
  const o = outlookOf(scene, act);
  const incomeKind = act.type === "buy" ? "buyIncome" : "raiseIncome";
  const netKind = act.type === "buy" ? "buyNet" : "raiseNet";
  const several = changesOf(scene, act).length > 1;
  return [
    dropText(f, scene, act),
    ...rentLines(f, scene, act),
    ...(turns ? [`${copula(turns)}.`] : []),
    `${several ? "별마다 늘어난 이용료에 멈추는 평균을 곱해 더하고" : "늘어난 이용료에 멈추는 평균을 곱하고"} 남은 상대 차례를 곱하면, ${copula(f.add(incomeKind, act.star, o.income))}.`,
    `그래서 ${f.add(netKind, act.star, o.net)}.`,
  ].join(" ");
}

/** 행동 이름(보기) */
function actLabel(act: Act): string {
  if (act.type === "none") return "아무것도 하지 않는다";
  if (act.type === "buy") return `${obj(ko(act.star))} 산다`;
  return `${ko(act.star)} 정거장을 올린다`;
}

interface Spec {
  id: string;
  lesson: "what" | "when";
  concept: Concept;
  round: number;
  stars?: ScenarioStar[];
  ask: Ask;
  /** 「…에 멈췄어요」라고 묻는 별(내 우주선을 거기 둔다). 적지 않으면 사는 별 하나를 묻는 문제는 그 별 */
  at?: string;
  /** 질문 글(사실을 받아 숫자를 쓴다) */
  question: (f: Facts, scene: BoardScene) => string;
}

/** 내 우주선이 멈춘 별(없으면 판 처음 자리) */
function stoppedAt(spec: Spec): string | undefined {
  if (spec.at) return spec.at;
  if (spec.ask.kind === "pick") return undefined;
  return spec.ask.act.type === "buy" ? spec.ask.act.star : undefined;
}

function problem(spec: Spec): StrategyProblem {
  const acts = spec.ask.kind === "pick" ? spec.ask.acts : [spec.ask.act];
  const at = stoppedAt(spec);
  const scene: BoardScene = {
    kind: "board",
    players: STRATEGY_PLAYERS,
    round: spec.round,
    cash: [800, 800, 800, 800],
    ...(at ? { positions: [squareOfStar(at), 0, 0, 0] } : {}),
    stars: spec.stars ?? [],
    marked: acts.flatMap((a) =>
      a.type === "none" ? [] : [squareOfStar(a.star)],
    ),
  };
  const f = new Facts();
  const question = spec.question(f, scene);
  const all = turnsOf(scene);
  const turns = f.add("turns", "", OPPONENTS, all / OPPONENTS, all);
  const { answer, values } = judge(scene, spec.ask);
  let options: string[];
  let explain: string;
  switch (spec.ask.kind) {
    case "sign":
    case "income":
      options = spec.ask.kind === "sign" ? SIGN_OPTIONS : values.map(money);
      explain = explainAct(f, scene, spec.ask.act, turns);
      break;
    case "pick":
      options = spec.ask.acts.map(actLabel);
      explain = [
        `${copula(turns)}.`,
        ...spec.ask.acts.map((a) => explainAct(f, scene, a, null)),
        "아무것도 하지 않으면 기대 자산은 그대로예요.",
      ]
        .filter((x) => x !== "")
        .join(" ");
      break;
    case "breakEven": {
      // 본전 차례는 남은 판과 상관없다: 줄어드는 자산 → 늘어난 이용료·멈추는 평균 → 나눗셈
      const act = spec.ask.act;
      options = values.map((v) => `약 ${v}번`);
      const o = outlookOf(scene, act);
      const [c] = changesOf(scene, act);
      if (act.type === "none" || !c) throw new Error("본전 차례는 올리기만");
      explain = [
        dropText(f, scene, act),
        ...rentLines(f, scene, act),
        `${copula(f.add("breakEven", "", breakEvenTurns(o), -o.assets, c.to - c.from, strategyRate()[c.square] ?? 0))}.`,
      ].join(" ");
      break;
    }
  }
  return {
    id: spec.id,
    lesson: spec.lesson,
    concept: spec.concept,
    scene,
    ask: spec.ask,
    facts: f.list,
    ...(at ? { at } : {}),
    quiz: {
      kind: "quiz",
      question,
      scene,
      options,
      answer,
      // 금액·횟수 보기는 판정 값을 작은 것부터 둔 것이라 화면에서 차례를 깨지 않는다
      ordered: spec.ask.kind === "income" || spec.ask.kind === "breakEven",
      explain,
    },
  };
}

/* ───────────── 문제 목록 ───────────── */

const mineOf = (...ids: string[]): ScenarioStar[] =>
  ids.map((id) => ({ square: squareOfStar(id), owner: 0 }));
const botOf = (...ids: string[]): ScenarioStar[] =>
  ids.map((id) => ({ square: squareOfStar(id), owner: 1 }));
const levelOf = (level: number, ...ids: string[]): ScenarioStar[] =>
  ids.map((id) => ({ square: squareOfStar(id), owner: 0, level }));
const buy = (star: string): Act => ({ type: "buy", star });
const raise = (star: string, half = false): Act => ({
  type: "raise",
  star,
  ...(half ? { half } : {}),
});
const NONE: Act = { type: "none" };
const price = (f: Facts, id: string) => f.add("price", id, boardStar(id).value);
const groupKo = (id: string) => boardGroup(id).ko;
/** 질문 첫머리: 몇째 차례 */
const roundLead = (f: Facts, round: number) =>
  `넷이서 하는 기본 판의 ${copula(f.add("round", "", round))}.`;

const LEO = ["Algieba", "Denebola", "Regulus"];

const SPECS: Spec[] = [
  /* 무엇을 살까 */
  {
    id: "lone-income",
    lesson: "what",
    concept: "opponents",
    round: 6,
    ask: {
      kind: "income",
      act: buy("Regulus"),
      wrong: ["oneOpponent", "fullGame", "valueAsRent"],
    },
    question: (f, scene) =>
      `${roundLead(f, 6)} 아무도 별을 갖지 않은 ${groupKo("Leo")}의 ${price(f, "Regulus")}에 멈췄어요. ${rentLines(f, scene, buy("Regulus")).join(" ")} 사면 남은 판에 ${ko("Regulus")}에서 받을 이용료는 평균 얼마일까요?`,
  },
  {
    id: "lone-early",
    lesson: "what",
    concept: "income",
    round: 4,
    ask: { kind: "sign", act: buy("Sirius") },
    question: (f) =>
      `${roundLead(f, 4)} 아무도 별을 갖지 않은 ${groupKo("CMa")}의 ${price(f, "Sirius")}에 멈췄어요. 사면 기대 자산은?`,
  },
  {
    id: "lone-late",
    lesson: "what",
    concept: "remaining",
    round: 14,
    ask: { kind: "sign", act: buy("Regulus") },
    question: (f) =>
      `${roundLead(f, 14)} 아무도 별을 갖지 않은 ${groupKo("Leo")}의 ${price(f, "Regulus")}에 멈췄어요. 사면 기대 자산은?`,
  },
  {
    id: "link",
    lesson: "what",
    concept: "link",
    round: 14,
    stars: mineOf("Algieba"),
    ask: { kind: "sign", act: buy("Regulus") },
    question: (f) =>
      `${roundLead(f, 14)} 내가 ${groupKo("Leo")}의 ${obj(ko("Algieba"))} 가졌고, 같은 별자리의 ${price(f, "Regulus")}에 멈췄어요. 사면 기대 자산은?`,
  },
  {
    id: "not-linked",
    lesson: "what",
    concept: "notLinked",
    round: 14,
    stars: botOf("Algieba"),
    ask: { kind: "sign", act: buy("Regulus") },
    question: (f) =>
      `${roundLead(f, 14)} ${subj(f.add("seat", "", 1))} ${groupKo("Leo")}의 ${obj(ko("Algieba"))} 가졌고, 나는 같은 별자리의 ${price(f, "Regulus")}에 멈췄어요. 사면 기대 자산은?`,
  },
  {
    id: "link-late",
    lesson: "what",
    concept: "remaining",
    round: 18,
    stars: mineOf("Algieba"),
    ask: { kind: "sign", act: buy("Regulus") },
    question: (f) =>
      `${roundLead(f, 18)} 내가 ${groupKo("Leo")}의 ${obj(ko("Algieba"))} 가졌고, 같은 별자리의 ${price(f, "Regulus")}에 멈췄어요. 사면 기대 자산은?`,
  },
  {
    id: "complete-last",
    lesson: "what",
    concept: "bonus",
    round: 20,
    stars: mineOf("Algieba", "Denebola"),
    ask: { kind: "sign", act: buy("Regulus") },
    question: (f) =>
      `${roundLead(f, 20)} 마지막 차례예요. 내가 ${groupKo("Leo")}의 ${wa(ko("Algieba"))} ${obj(ko("Denebola"))} 가졌고, 셋째 별 ${price(f, "Regulus")}에 멈췄어요. 사면 기대 자산은?`,
  },
  {
    id: "pick-link",
    lesson: "what",
    concept: "link",
    round: 14,
    stars: mineOf("Markab"),
    ask: { kind: "pick", acts: [buy("Sirius"), buy("Algenib"), NONE] },
    question: (f) =>
      `${roundLead(f, 14)} 내가 ${groupKo("Peg")}의 ${obj(ko("Markab"))} 가졌어요. 아무도 갖지 않은 ${price(f, "Sirius")}에 멈춘 경우와 ${groupKo("Peg")}의 ${price(f, "Algenib")}에 멈춘 경우를 견줘요. 기대 자산이 가장 많이 느는 것은?`,
  },
  {
    id: "pick-complete",
    lesson: "what",
    concept: "bonus",
    round: 20,
    stars: mineOf("Markab", "Scheat"),
    ask: { kind: "pick", acts: [buy("Sirius"), buy("Algenib"), NONE] },
    question: (f) =>
      `${roundLead(f, 20)} 마지막 차례예요. 내가 ${groupKo("Peg")}의 ${wa(ko("Markab"))} ${obj(ko("Scheat"))} 가졌어요. 아무도 갖지 않은 ${price(f, "Sirius")}에 멈춘 경우와 ${groupKo("Peg")}의 셋째 별 ${price(f, "Algenib")}에 멈춘 경우를 견줘요. 기대 자산이 가장 많이 느는 것은?`,
  },
  {
    id: "pick-none",
    lesson: "what",
    concept: "remaining",
    round: 14,
    ask: { kind: "pick", acts: [buy("Markab"), buy("Sirius"), NONE] },
    question: (f) =>
      `${roundLead(f, 14)} 아무도 별을 갖지 않은 별자리의 ${price(f, "Markab")}에 멈춘 경우와 ${price(f, "Sirius")}에 멈춘 경우를 견줘요. 기대 자산이 가장 많이 느는 것은?`,
  },
  /* 언제 올릴까 */
  {
    id: "break-even",
    lesson: "when",
    concept: "kept",
    round: 6,
    stars: levelOf(1, ...LEO),
    ask: {
      kind: "breakEven",
      act: raise("Algieba"),
      wrong: ["fullCost", "fullRent", "roundsNotTurns"],
    },
    question: (f, scene) =>
      `${roundLead(f, 6)} 내가 ${obj(groupKo("Leo"))} 완성했어요. ${copula(f.add("levelCost", "Algieba", levelCostAt(TUTORIAL_BOARD, squareOfStar("Algieba"))))}. ${rentLines(f, scene, raise("Algieba")).join(" ")} ${ko("Algieba")} 정거장을 2단으로 올리면 줄어든 자산을 되찾는 데 상대 차례가 몇 번 들까요?`,
  },
  {
    id: "raise-income",
    lesson: "when",
    concept: "opponents",
    round: 10,
    stars: levelOf(1, ...LEO),
    ask: {
      kind: "income",
      act: raise("Algieba"),
      wrong: ["oneOpponent", "fullRent"],
    },
    question: (f, scene) =>
      `${roundLead(f, 10)} 내가 ${obj(groupKo("Leo"))} 완성했어요. ${rentLines(f, scene, raise("Algieba")).join(" ")} ${ko("Algieba")} 정거장을 2단으로 올리면 남은 판에 더 받을 이용료는 평균 얼마일까요?`,
  },
  {
    id: "raise-early",
    lesson: "when",
    concept: "income",
    round: 12,
    stars: levelOf(1, ...LEO),
    ask: { kind: "sign", act: raise("Algieba") },
    question: (f) =>
      `${roundLead(f, 12)} 내가 ${obj(groupKo("Leo"))} 완성했어요. ${ko("Algieba")} 정거장을 2단으로 올리면 기대 자산은?`,
  },
  {
    id: "raise-late",
    lesson: "when",
    concept: "remaining",
    round: 18,
    stars: levelOf(1, ...LEO),
    ask: { kind: "sign", act: raise("Algieba") },
    question: (f) =>
      `${roundLead(f, 18)} 내가 ${obj(groupKo("Leo"))} 완성했어요. ${ko("Algieba")} 정거장을 2단으로 올리면 기대 자산은?`,
  },
  {
    id: "raise-half",
    lesson: "when",
    concept: "half",
    round: 18,
    stars: levelOf(1, ...LEO),
    ask: { kind: "sign", act: raise("Algieba", true) },
    at: "Denebola",
    question: (f) =>
      `${roundLead(f, 18)} 내가 완성한 ${groupKo("Leo")}의 ${ko("Denebola")}에 다시 멈췄어요. 이 차례에 ${ko("Algieba")} 정거장을 2단으로 올리면 기대 자산은?`,
  },
  {
    id: "pick-steps",
    lesson: "when",
    concept: "steps",
    round: 16,
    stars: [...levelOf(1, "Sheliak", "Sulafat", "Vega"), ...levelOf(3, ...LEO)],
    ask: { kind: "pick", acts: [raise("Sheliak"), raise("Algieba"), NONE] },
    question: (f) =>
      `${roundLead(f, 16)} 내가 ${wa(`${groupKo("Lyr")}(모두 1단)`)} ${obj(`${groupKo("Leo")}(모두 3단)`)} 완성했어요. ${ko("Sheliak")} 정거장을 2단으로, ${ko("Algieba")} 정거장을 큰 정거장으로 올릴 수 있어요. 하나만 한다면 기대 자산이 가장 많이 느는 것은?`,
  },
  {
    id: "grand-late",
    lesson: "when",
    concept: "remaining",
    round: 19,
    stars: levelOf(3, ...LEO),
    ask: { kind: "sign", act: raise("Algieba") },
    question: (f) =>
      `${roundLead(f, 19)} 내가 완성한 ${groupKo("Leo")} 정거장이 모두 3단이에요. ${ko("Algieba")} 정거장을 큰 정거장으로 올리면 기대 자산은?`,
  },
  {
    id: "grand-mid",
    lesson: "when",
    concept: "steps",
    round: 17,
    stars: levelOf(3, ...LEO),
    ask: { kind: "sign", act: raise("Algieba") },
    question: (f) =>
      `${roundLead(f, 17)} 내가 완성한 ${groupKo("Leo")} 정거장이 모두 3단이에요. ${ko("Algieba")} 정거장을 큰 정거장으로 올리면 기대 자산은?`,
  },
];

export const strategyProblems = once((): readonly StrategyProblem[] =>
  SPECS.map(problem),
);

/* ───────────── 설명 ───────────── */

/** 설명 단계와 그 숫자(시험이 본다) */
export interface StrategyExplain {
  lesson: "what" | "when";
  step: Explain;
  facts: Fact[];
}

function rateRange(f: Facts): string {
  const stars = TUTORIAL_BOARD.squares.flatMap((s) =>
    s.star ? [strategyRate()[s.index] ?? 0] : [],
  );
  const min = Math.min(...stars);
  const max = Math.max(...stars);
  const mean = stars.reduce((a, b) => a + b, 0) / stars.length;
  return f.add("rateRange", "", min, max, Math.round(1 / mean));
}

const rule = (f: Facts, name: RuleName, permille: number) =>
  f.add("rule", name, permille);

/** 멈추는 평균(두 단원이 같은 글을 쓴다: 단원은 아무 차례로 시작할 수 있다) */
const rateSentence = (f: Facts) =>
  `**멈추는 평균**은 상대 한 사람이 한 차례에 그 별에 멈추는 평균 횟수예요. 별 칸마다 조금씩 달라 ${copula(rateRange(f))}. 더블, 소행성대, 혜성, 공문으로 옮겨 가는 것까지 이 게임 규칙대로 센 값이고, 셈에는 소수 셋째 자리까지 반올림한 값을 써요.`;

/** 판 길이와 남은 상대 차례 */
const turnsSentence = (f: Facts) =>
  `**남은 상대 차례**는 상대 수 × 남은 차례(이번 차례 포함)예요. 이 단원의 판은 넷이서 하는 기본 판(${f.add("length", "", turnLimitOf(sceneRules({ kind: "board", players: STRATEGY_PLAYERS })) ?? 0)})이고 문제마다 내가 맨 먼저 하는 자리라, 이번 차례에도 상대 셋이 내 뒤에 한 번씩 해요.`;

/** 셈에서 빼는 것 */
const leftOutSentence = (f: Facts) =>
  `이 셈은 판 전체의 평균이라 지금 우주선이 어디 있는지는 보지 않아요. 제철 하늘과 달의 길로 그때그때 오르내리는 이용료, 남이 내 별을 ${rule(f, "takeover", NUMBERS.takeover)}에 사들이는 것, 관측 의뢰, 앞으로 별을 더 사거나 정거장을 올리는 것도 넣지 않아요.`;

function whatExplains(): StrategyExplain[] {
  const a = new Facts();
  const value = {
    kind: "explain" as const,
    title: "기대 자산",
    body: [
      `별을 사면 별 값만큼 별빛이 나가는데, 별은 자산에 ${rule(a, "starAsset", NUMBERS.starAsset)}만 잡혀요. 그래서 사는 순간 자산이 줄어요.`,
      "대신 남은 판에 그 별로 이용료를 받아요. 지금 자산에 남은 판에 받을 이용료의 평균을 더한 값을 **기대 자산**이라고 불러요. 별을 사서 기대 자산이 늘면 이득, 줄면 손해예요.",
      rateSentence(a),
      turnsSentence(a),
      "받을 이용료의 평균은 이용료 × 멈추는 평균 × 남은 상대 차례예요. 상대가 많을수록 빨리 되찾고, 남은 차례가 많을수록 더 많이 되찾아요.",
      leftOutSentence(a),
    ],
  };
  const b = new Facts();
  const kinds = {
    kind: "explain" as const,
    title: "외톨이 별·잇는 별·완성하는 별",
    body: [
      `**외톨이 별**은 아무도 별을 갖지 않은 별자리의 별이에요. 사면 1단 이용료(${obj(rule(b, "single", NUMBERS.rent.single))} ${b.add("rounding", "", ROUND_UNIT)})만 받아서, 남은 차례가 많을 때만 줄어든 자산을 되찾아요.`,
      `**잇는 별**은 내가 별 하나를 가진 별자리의 둘째 별이에요. 사면 새 별과 가진 별 모두 1단 이용료가 ${rule(b, "single", NUMBERS.rent.single)}에서 ${ro(rule(b, "pair", NUMBERS.rent.pair))} 올라, 외톨이 별보다 늦게 사도 되찾아요.`,
      `**완성하는 별**은 내가 둘을 가진 별자리의 셋째 별이에요. 사면 별 셋 모두 1단 이용료가 ${copula(rule(b, "completeShare", NUMBERS.rent.complete))}. 사는 순간 완성 덤(가장 밝은 별의 덤을 뺀 그 별자리 별 값)도 자산에 더해져요.`,
      "같은 별자리라도 남이 가진 별과는 이어지지 않아요. 남이 둘을 가진 별자리의 셋째 별처럼 남의 완성을 막는 별도 이 셈으로는 외톨이 별과 같아요. 막아서 얻는 것은 이 셈에 들지 않아요.",
    ],
  };
  return [
    { lesson: "what", step: value, facts: a.list },
    { lesson: "what", step: kinds, facts: b.list },
  ];
}

function whenExplains(): StrategyExplain[] {
  const a = new Facts();
  const drop = {
    kind: "explain" as const,
    title: "올리면 자산이 줄어요",
    body: [
      "정거장 한 단 값은 그 별자리 별 값(가장 밝은 별의 덤은 빼고)의 절반이에요. 완성한 별자리의 정거장을 한 단 올리면 이 값을 내요.",
      `올린 단은 자산에 ${rule(a, "sellBack", NUMBERS.sellBack)}만 잡혀요. 그래서 올리는 순간 자산이 줄어요.`,
      `완성한 별자리의 내 별에 다시 멈춘 차례에는 그 별자리 정거장 한 단을 ${rule(a, "revisitBuild", NUMBERS.revisitBuild)}에 올려요. 멈춘 별이 아닌 같은 별자리 별이어도 돼요. 낸 값과 자산에 잡히는 값이 같아 자산이 줄지 않아요.`,
      `이용료는 ${rule(a, "complete", NUMBERS.rent.complete)}, ${rule(a, "level2", NUMBERS.rent.level2)}, ${rule(a, "level3", NUMBERS.rent.level3)}, ${copula(rule(a, "grand", NUMBERS.rent.grand))}. 한 단 올릴 때 늘어나는 이용료가 위 단계일수록 커요.`,
    ],
  };
  const b = new Facts();
  const breakEven = {
    kind: "explain" as const,
    title: "본전 차례",
    body: [
      "**기대 자산**은 자산에 남은 판에 받을 이용료의 평균을 더한 값이에요. 올려서 기대 자산이 늘면 이득, 줄면 손해예요.",
      rateSentence(b),
      turnsSentence(b),
      "올려서 더 받을 이용료의 평균은 늘어난 이용료 × 멈추는 평균 × 남은 상대 차례예요.",
      leftOutSentence(b),
      "**본전 차례**는 올리느라 줄어든 자산을 늘어난 이용료로 되찾는 데 드는 상대 차례 수예요. 줄어든 자산 ÷ (늘어난 이용료 × 멈추는 평균)으로 셈해요.",
      "남은 상대 차례가 본전 차례보다 많으면 올려서 기대 자산이 늘고, 적으면 줄어요. 위 단계일수록 늘어나는 이용료가 커서 본전 차례가 짧아요.",
    ],
  };
  return [
    { lesson: "when", step: drop, facts: a.list },
    { lesson: "when", step: breakEven, facts: b.list },
  ];
}

export const strategyExplains = once((): readonly StrategyExplain[] => [
  ...whatExplains(),
  ...whenExplains(),
]);

const stepsOf = (lesson: "what" | "when"): Step[] => [
  ...strategyExplains()
    .filter((e) => e.lesson === lesson)
    .map((e) => e.step),
  ...strategyProblems()
    .filter((p) => p.lesson === lesson)
    .map((p) => p.quiz),
];

/** 중급 「무엇을 살까」 */
export const WHAT_TO_BUY_LESSON = lazyLesson<GalaxyLesson>(
  {
    id: "what",
    title: "무엇을 살까",
    summary: "남은 판에 사서 이득인 별과 손해인 별을 가른다",
  },
  () => stepsOf("what"),
);

/** 중급 「언제 올릴까」 */
export const WHEN_TO_RAISE_LESSON = lazyLesson<GalaxyLesson>(
  {
    id: "when",
    title: "언제 올릴까",
    summary: "남은 차례로 정거장 올리기의 득실을 가른다",
  },
  () => stepsOf("when"),
);
