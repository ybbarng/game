/*
 * 은하 한 바퀴 배우기 초급 「지원금과 별빛 쌓임」(docs/60-curriculum-galaxy.md 2절 초급, 3절 다음 차례).
 *
 * 정답은 손으로 쓰지 않는다. 지원금은 엔진 `salaryOf`로, 공문 「관측지 초청」의 절반은 엔진 공문 처리와 같은 셈
 * (지원금 ÷ 20을 내리고 × 10)으로 정한다. 퀴즈 정답·보기와 시험(`tutorial-salary.test.ts`)이 같은 판정 함수(`judge`)를 쓴다.
 * 문제마다 가르치는 개념(`concept`)이 있고, 그 개념만 모르는 풀이(`CONCEPT_VARIANT`)로 셈하면 답이 달라진다.
 * 글 속 숫자는 모두 사실(`SalaryFact`)이 「대상 이름 + 값」으로 채운다.
 */
import { NUMBERS, permille, salaryOf } from "@game/galaxy-engine";

import { copula, obj, ra, ro, subj, topic } from "@/lib/josa";
import { lazyLesson, once } from "@/tutorial/lazy-lesson";

import { money } from "./format";
import type { GalaxyLesson } from "./tutorial";
import { type BoardScene, boardStar, squareOfStar } from "./tutorial-scene";

type Step = GalaxyLesson["steps"][number];
type Quiz = Extract<Step, { kind: "quiz" }>;
type Explain = Extract<Step, { kind: "explain" }>;

/** 지원금을 내리는 단위(엔진 `salaryOf`의 10 단위 내림) */
export const SALARY_UNIT = 10;

/* ───────────── 사실: 글 속 숫자 ───────────── */

export type SalaryFactKind =
  /** 가진 별빛(values: 별빛) */
  | "cash"
  /** 지원금 기본 값(values: 값) */
  | "base"
  /** 줄지 않는 별빛 한도(values: 값) */
  | "free"
  /** 넘는 몫에서 덜 받는 몫(values: 천분율) */
  | "taper"
  /** 내리는 단위(values: 단위) */
  | "unit"
  /** 가장 적은 지원금(values: 값) */
  | "min"
  /** 넘는 몫(values: 별빛, 한도, 넘는 몫) */
  | "over"
  /** 덜 받는 값(values: 넘는 몫, 천분율, 덜 받는 값) */
  | "cut"
  /** 뺀 값(values: 기본 값, 덜 받는 값, 뺀 값) */
  | "raw"
  /** 빼면 가장 적은 값보다 적다(values: 기본 값, 덜 받는 값, 가장 적은 값) */
  | "short"
  /** 받는 지원금(values: 값) */
  | "salary"
  /** 지원금의 절반을 단위로 내린 값(values: 지원금, 절반, 단위) */
  | "half"
  /** 별 값(target 별 id, values: 값) */
  | "price"
  /** 별을 사면 다음 지원금을 더 받는 값(values: 값) */
  | "more"
  /** 별을 산 뒤 별빛(values: 별빛, 별 값, 남는 별빛) */
  | "spent"
  /** 두 길의 지원금 차이(values: 차이) */
  | "gap";

export interface SalaryFact {
  kind: SalaryFactKind;
  /** 별 id 또는 판 전체("") */
  target: string;
  values: number[];
  text: string;
}

const pct = (pm: number) => `${pm / 10}%`;

/** 사실의 글 조각(대상 이름 + 값). 시험도 이 함수로 다시 만든 조각과 견준다 */
export function salaryFactText(
  kind: SalaryFactKind,
  target: string,
  values: readonly number[],
): string {
  const [a = 0, b = 0, c = 0] = values;
  switch (kind) {
    case "cash":
      return `별빛 ${money(a)}`;
    case "base":
      return `지원금 ${money(a)}`;
    case "free":
    case "min":
      return money(a);
    case "taper":
      return pct(a);
    case "unit":
      return `${a} 단위`;
    case "over":
      return `${money(a)} − ${money(b)} = ${money(c)}`;
    case "cut":
      return `${money(a)}의 ${topic(pct(b))} ${money(c)}`;
    case "raw":
      return `${money(a)} − ${money(b)} = ${money(c)}`;
    case "short":
      return `${money(a)}에서 ${obj(money(b))} 빼면 ${money(c)}보다 적어요`;
    case "salary":
      return `지원금은 ${money(a)}`;
    case "half":
      return `${money(a)}의 절반을 ${c} 단위로 내린 ${money(b)}`;
    case "price":
      return `${boardStar(target).star.ko}(${money(a)})`;
    case "more":
      return `다음 지원금을 ${money(a)} 더`;
    case "spent":
      return `별빛은 ${money(a)} − ${money(b)} = ${money(c)}`;
    case "gap":
      return `${money(a)} 더`;
  }
}

class Facts {
  readonly list: SalaryFact[] = [];
  add(kind: SalaryFactKind, target: string, ...values: number[]): string {
    const text = salaryFactText(kind, target, values);
    this.list.push({ kind, target, values, text });
    return text;
  }
}

/* ───────────── 판정 ───────────── */

/** 개념 하나만 모르는 풀이. 틀린 보기도 이 풀이로 낸다 */
export type Variant =
  /** 별빛이 많아도 지원금이 줄지 않는다고 본다 */
  | "noTaper"
  /** 한도 없이 가진 별빛 전부의 20%를 뺀다고 본다 */
  | "taperAll"
  /** 10 단위로 내리지 않고 가까운 쪽으로 반올림한다고 본다 */
  | "nearest"
  /** 가장 적은 지원금이 없다고 본다(0보다 적게는 안 받는다) */
  | "noMin"
  /** 「관측지 초청」으로 지나도 다 받는다고 본다 */
  | "inviteFull"
  /** 공문으로 옮겨 가며 지나면 언제나 절반이라고 본다 */
  | "cardsHalf"
  /** 공문으로 옮겨 가며 지나면 지원금이 없다고 본다 */
  | "cardsNone"
  /** 「궤도 이탈」로 지나도 다 받는다고 본다 */
  | "orbitPays"
  /** 「궤도 이탈」로 지나면 절반을 받는다고 본다 */
  | "orbitHalf"
  /** 별빛이 많을수록 지원금을 더 받는다고 본다 */
  | "moreForRich";

/** 우주국을 지나는 길: 주사위(혜성 굴림도 같다), 공문 11 궤도 이탈, 13 관측지 초청, 14 계절 바꾸기 */
export type Pass = "dice" | 11 | 13 | 14;

export type Ask =
  /** 우주국을 지날 때 받는 지원금 */
  | { kind: "pass"; pass: Pass; cash: number }
  /** 별을 사면 다음 지원금이 사지 않을 때보다 얼마나 바뀌나 */
  | { kind: "stash"; cash: number; star: string }
  /** 공문 칸에서 「계절 바꾸기」를 펴면 「궤도 이탈」을 펼 때보다 지원금을 얼마나 더 받나(둘 다 우주국을 지난다) */
  | { kind: "versus"; cash: number };

/** 지원금(풀이를 주면 그 풀이로). 맞는 값은 엔진 `salaryOf` */
export function salaryUnder(cash: number, variant?: Variant): number {
  if (variant === undefined || variant === "moreForRich") return salaryOf(cash);
  if (variant === "noTaper") return NUMBERS.salary;
  const over =
    variant === "taperAll" ? cash : Math.max(0, cash - NUMBERS.salaryFree);
  const raw = NUMBERS.salary - permille(over, NUMBERS.salaryTaper);
  const unit =
    variant === "nearest"
      ? Math.round(raw / SALARY_UNIT) * SALARY_UNIT
      : Math.floor(raw / SALARY_UNIT) * SALARY_UNIT;
  return Math.max(variant === "noMin" ? 0 : NUMBERS.salaryMin, unit);
}

/** 「관측지 초청」의 절반(엔진 공문 13 처리와 같은 셈: 지원금 ÷ 20을 내리고 × 10) */
export const halfOf = (salary: number) =>
  Math.floor(salary / (2 * SALARY_UNIT)) * SALARY_UNIT;

/** 판정: 보기 값(풀이를 주면 그 풀이로 셈한 값) */
export function amountOf(ask: Ask, variant?: Variant): number {
  if (ask.kind === "versus")
    return (
      amountOf({ kind: "pass", pass: 14, cash: ask.cash }, variant) -
      amountOf({ kind: "pass", pass: 11, cash: ask.cash }, variant)
    );
  if (ask.kind === "stash") {
    const before = salaryUnder(ask.cash, variant);
    const after = salaryUnder(ask.cash - boardStar(ask.star).value, variant);
    return variant === "moreForRich" ? before - after : after - before;
  }
  const full = salaryUnder(ask.cash, variant);
  switch (ask.pass) {
    case "dice":
      return full;
    case 13:
      return variant === "inviteFull" ? full : halfOf(full);
    case 14:
      return variant === "cardsHalf"
        ? halfOf(full)
        : variant === "cardsNone"
          ? 0
          : full;
    case 11:
      return variant === "orbitPays"
        ? full
        : variant === "cardsHalf" || variant === "orbitHalf"
          ? halfOf(full)
          : 0;
  }
}

/** 보기 값(작은 것부터)과 정답 차례. 퀴즈와 시험이 같이 쓴다 */
export function judge(
  ask: Ask,
  wrong: readonly Variant[],
  variant?: Variant,
): { answer: number; values: number[] } {
  const values = [
    ...new Set([amountOf(ask), ...wrong.map((w) => amountOf(ask, w))]),
  ].sort((a, b) => a - b);
  return { answer: values.indexOf(amountOf(ask, variant)), values };
}

/* ───────────── 문제 ───────────── */

export type Concept =
  /** 별빛이 한도 아래면 다 받는다 */
  | "free"
  /** 한도를 넘는 몫의 20%만큼 덜 받는다 */
  | "taper"
  /** 10 단위로 내린다 */
  | "floor"
  /** 가장 적어도 20은 받는다 */
  | "min"
  /** 「관측지 초청」으로 지나면 절반 */
  | "inviteHalf"
  /** 다른 공문 이동으로 지나면 다 받는다 */
  | "cardFull"
  /** 「궤도 이탈」은 지원금이 없다 */
  | "orbitNone"
  /** 별빛을 쥐고 있으면 지원금이 준다(쓰면 는다) */
  | "stash";

export const CONCEPT_VARIANT: Readonly<Record<Concept, Variant>> = {
  free: "taperAll",
  taper: "noTaper",
  floor: "nearest",
  min: "noMin",
  inviteHalf: "inviteFull",
  cardFull: "cardsHalf",
  orbitNone: "orbitPays",
  stash: "noTaper",
};

export interface SalaryProblem {
  id: string;
  concept: Concept;
  ask: Ask;
  wrong: Variant[];
  scene: BoardScene;
  quiz: Quiz;
  facts: SalaryFact[];
}

/** 별빛으로 지원금을 셈하는 걸음(판정이 쓰는 `salaryOf`와 같은 값인지는 시험이 본다) */
function work(f: Facts, cash: number): string {
  const salary = salaryOf(cash);
  if (cash <= NUMBERS.salaryFree)
    return `${subj(f.add("cash", "", cash))} ${f.add("free", "", NUMBERS.salaryFree)}보다 많지 않아 ${obj(f.add("base", "", NUMBERS.salary))} 다 받아요.`;
  const over = cash - NUMBERS.salaryFree;
  const cut = permille(over, NUMBERS.salaryTaper);
  const raw = NUMBERS.salary - cut;
  const lines = [
    `넘는 몫은 ${copula(f.add("over", "", cash, NUMBERS.salaryFree, over))}.`,
    `${copula(f.add("cut", "", over, NUMBERS.salaryTaper, cut))}.`,
  ];
  if (raw < NUMBERS.salaryMin)
    lines.push(
      `${f.add("short", "", NUMBERS.salary, cut, NUMBERS.salaryMin)}. 그래서 가장 적은 ${obj(f.add("min", "", NUMBERS.salaryMin))} 받아요.`,
    );
  else if (raw % SALARY_UNIT === 0)
    lines.push(
      `${ra(f.add("raw", "", NUMBERS.salary, cut, raw))} ${copula(f.add("salary", "", salary))}.`,
    );
  else
    lines.push(
      `${obj(f.add("raw", "", NUMBERS.salary, cut, raw))} ${ro(f.add("unit", "", SALARY_UNIT))} 내려(일의 자리를 버려) ${copula(f.add("salary", "", salary))}.`,
    );
  return lines.join(" ");
}

/** 해설: 판정이 쓴 길(지나는 길·풀이)만 말한다 */
function explainOf(f: Facts, ask: Ask): string {
  if (ask.kind === "versus")
    return [
      `「계절 바꾸기」로 앞으로 가며 우주국을 지나면 지원금을 다 받아요. ${work(f, ask.cash)}`,
      "「궤도 이탈」은 가는 길에 우주국을 지나도 지원금이 없어요.",
      `그래서 「계절 바꾸기」 쪽이 ${f.add("gap", "", amountOf(ask))} 받아요.`,
    ].join(" ");
  if (ask.kind === "stash") {
    const after = ask.cash - boardStar(ask.star).value;
    const diff = amountOf(ask);
    return [
      `사지 않으면 ${work(f, ask.cash)}`,
      `사면 별 값만큼 별빛을 써서 ${copula(f.add("spent", "", ask.cash, boardStar(ask.star).value, after))}. 그러면 ${work(f, after)}`,
      `그래서 사면 ${f.add("more", "", diff)} 받아요. 별빛을 쥐고 있을수록 지원금이 줄어요.`,
    ].join(" ");
  }
  const full = salaryOf(ask.cash);
  switch (ask.pass) {
    case "dice":
      return work(f, ask.cash);
    case 14:
      return `「계절 바꾸기」로 앞으로 가며 우주국을 지나면 지원금을 다 받아요. ${work(f, ask.cash)}`;
    case 13:
      return `먼저 공문 없이 지날 때의 지원금을 셈해요. ${work(f, ask.cash)} 「관측지 초청」으로 지나면 그 절반이라 ${copula(f.add("half", "", full, halfOf(full), SALARY_UNIT))}.`;
    case 11:
      return "「궤도 이탈」은 우주선을 소행성대로 곧장 보내고, 가는 길에 우주국을 지나도 지원금이 없어요.";
  }
}

/** 별을 사면 바뀌는 다음 지원금 보기 */
const changeLabel = (v: number) =>
  v === 0
    ? "똑같이 받아요"
    : `${money(Math.abs(v))} ${v > 0 ? "더" : "덜"} 받아요`;

/** 우주국 두 칸 전(독수리자리 타라제드)과 여름 변 공문 칸 */
const BEFORE_BASE = 30;
const SUMMER_NOTICE = 28;
const CARD_TITLE: Readonly<Record<11 | 13 | 14, string>> = {
  11: "궤도 이탈",
  13: "관측지 초청",
  14: "계절 바꾸기",
};

interface Spec {
  id: string;
  concept: Concept;
  ask: Ask;
  wrong: Variant[];
}

function sceneOf(ask: Ask): BoardScene {
  const at =
    ask.kind === "stash"
      ? squareOfStar(ask.star)
      : ask.kind === "versus" || ask.pass !== "dice"
        ? SUMMER_NOTICE
        : BEFORE_BASE;
  return {
    kind: "board",
    round: 8,
    positions: [at, 0],
    cash: [ask.cash, NUMBERS.startFunds.standard],
    marked: ask.kind === "stash" ? [at] : [0],
    ...(ask.kind === "pass" && ask.pass !== "dice" ? { card: ask.pass } : {}),
  };
}

function questionOf(f: Facts, ask: Ask): string {
  const has = `가진 ${copula(f.add("cash", "", ask.cash))}.`;
  if (ask.kind === "stash")
    return `${has} 주인 없는 ${f.add("price", ask.star, boardStar(ask.star).value)}에 멈췄어요. 이 별을 사는 것 말고는 별빛이 바뀌지 않는다면, 다음에 우주국을 지날 때 받는 지원금은 사지 않을 때와 견주어 어떻게 될까요?`;
  if (ask.kind === "versus")
    return `공문 칸에 멈췄어요. ${has} 펴는 공문이 「계절 바꾸기」면 다음 계절 변의 첫 별로, 「궤도 이탈」이면 소행성대로 가는데, 어느 쪽이든 가는 길에 우주국을 지나요. 「계절 바꾸기」를 펼 때 받는 지원금은 「궤도 이탈」을 펼 때보다 얼마나 많을까요?`;
  if (ask.pass === "dice")
    return `내 우주선은 우주국 두 칸 전에 있어요. ${has} 주사위를 굴려 우주국을 지나요. 받는 지원금은 얼마일까요?`;
  return `공문 칸에 멈춰 ${obj(`「${CARD_TITLE[ask.pass]}」`)} 폈어요. ${has} 공문대로 가는 길에 우주국을 지나요. 받는 지원금은 얼마일까요?`;
}

function problem(spec: Spec): SalaryProblem {
  const f = new Facts();
  const question = questionOf(f, spec.ask);
  const { answer, values } = judge(spec.ask, spec.wrong);
  const explain = explainOf(f, spec.ask);
  const scene = sceneOf(spec.ask);
  return {
    id: spec.id,
    concept: spec.concept,
    ask: spec.ask,
    wrong: spec.wrong,
    scene,
    facts: f.list,
    quiz: {
      kind: "quiz",
      question,
      scene,
      options: values.map((v) =>
        spec.ask.kind === "stash" ? changeLabel(v) : money(v),
      ),
      // 금액 보기는 판정 값을 작은 것부터 둔 것이라 화면에서 차례를 깨지 않는다
      ordered: true,
      answer,
      explain,
    },
  };
}

const SPECS: Spec[] = [
  {
    id: "under",
    concept: "free",
    ask: { kind: "pass", pass: "dice", cash: 250 },
    wrong: ["taperAll"],
  },
  {
    id: "taper",
    concept: "taper",
    ask: { kind: "pass", pass: "dice", cash: 520 },
    wrong: ["noTaper", "taperAll"],
  },
  {
    id: "floor",
    concept: "floor",
    ask: { kind: "pass", pass: "dice", cash: 720 },
    wrong: ["nearest", "noTaper"],
  },
  {
    id: "min",
    concept: "min",
    ask: { kind: "pass", pass: "dice", cash: 1200 },
    wrong: ["noMin", "noTaper"],
  },
  {
    id: "invite",
    concept: "inviteHalf",
    ask: { kind: "pass", pass: 13, cash: 500 },
    wrong: ["inviteFull", "noTaper"],
  },
  {
    id: "season",
    concept: "cardFull",
    ask: { kind: "pass", pass: 14, cash: 400 },
    wrong: ["cardsHalf", "cardsNone"],
  },
  {
    id: "orbit",
    concept: "orbitNone",
    ask: { kind: "versus", cash: 400 },
    wrong: ["orbitPays", "orbitHalf"],
  },
  {
    id: "stash",
    concept: "stash",
    ask: { kind: "stash", cash: 700, star: "Wezen" },
    wrong: ["noTaper", "moreForRich"],
  },
];

export const salaryProblems = once((): readonly SalaryProblem[] =>
  SPECS.map(problem),
);

/* ───────────── 설명 ───────────── */

export interface SalaryExplain {
  step: Explain;
  facts: SalaryFact[];
}

function explains(): SalaryExplain[] {
  const a = new Facts();
  const rule = {
    kind: "explain" as const,
    title: "우주국 지원금",
    body: [
      "**별빛**(✦)은 이 게임의 돈이에요. 판은 칸이 고리로 이어져 있고, 우주선이 멈춘 **별** 칸에 주인이 없으면 그 별을 살 수 있어요. 별마다 값이 있고, 사면 그 값만큼 별빛을 써요.",
      "판의 출발 칸은 **카노푸스 우주국**(줄여서 **우주국**, 게임 속 관리 기관)이에요. 우주국을 **지나거나 멈추면** 우주국이 지원금을 줘요.",
      `기본 ${copula(a.add("base", "", NUMBERS.salary))}. 그런데 별빛이 ${a.add("free", "", NUMBERS.salaryFree)}보다 많으면 넘는 몫의 ${a.add("taper", "", NUMBERS.salaryTaper)}만큼 덜 받아요. 덜고 남은 값은 ${ro(a.add("unit", "", SALARY_UNIT))} 내려 일의 자리를 버려요. 별빛이 아무리 많아도 ${topic(a.add("min", "", NUMBERS.salaryMin))} 받아요.`,
      "지원금은 우주국을 지나는 그때 가진 별빛으로 셈해요. 그래서 별빛을 쓰지 않고 쥐고만 있으면 지원금이 줄고, 별을 사서 별빛을 쓰면 다음 지원금이 늘어요.",
    ],
    scene: { kind: "board" as const, marked: [0] },
  };
  const b = new Facts();
  const ways = {
    kind: "explain" as const,
    title: "우주국을 지나는 여러 길",
    body: [
      "판의 네 모퉁이 칸은 우주국, **소행성대**, **관측지**, **혜성**이에요. 주사위를 굴려 우주국을 지나면 지원금을 다 받아요. 혜성 칸에 멈추면 주사위를 한 번 더 굴려 더 가는데, 이때 지나도 다 받아요.",
      "**공문** 칸에 멈추면 우주국 공문 한 장을 펴서 따라요. 판의 네 변은 네 계절이에요. 공문 「계절 바꾸기」는 다음 계절 변의 첫 별로, 「혜성 꼬리」는 혜성 칸으로 우주선을 보내요. 이 둘로 앞으로 가며 우주국을 지나면 다 받아요.",
      `공문 「관측지 초청」은 관측지로 보내요. 이때 우주국을 지나면, 그때 받을 지원금의 절반을 ${ro(b.add("unit", "", SALARY_UNIT))} 내려 일의 자리를 버린 값을 받아요.`,
      "공문 「궤도 이탈」은 우주선을 소행성대로 곧장 보내요. 가는 길에 우주국을 지나도 지원금이 없어요.",
    ],
    scene: { kind: "board" as const, marked: [0, 4, 8, 12, 16, 20, 24, 28] },
  };
  return [
    { step: rule, facts: a.list },
    { step: ways, facts: b.list },
  ];
}

export const salaryExplains = once((): readonly SalaryExplain[] => explains());

/** 초급 「지원금과 별빛 쌓임」 */
export const SALARY_LESSON = lazyLesson<GalaxyLesson>(
  {
    id: "salary",
    title: "지원금과 별빛 쌓임",
    summary: "별빛을 많이 쥐고 있으면 우주국 지원금이 줄어든다",
  },
  () => [
    ...salaryExplains().map((e) => e.step),
    ...salaryProblems().map((p) => p.quiz),
  ],
);
