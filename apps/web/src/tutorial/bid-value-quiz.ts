/*
 * 마이티 중급 5 「공약 높이기의 기댓값」 문제의 셈(docs/60-curriculum-mighty.md 중급 5).
 *
 * 공약 하나(`Plan`)는 부른 공약과, 여당이 몇 장을 몇 %의 확률로 가져오는지다. 확률은 물음이 준다. 실제 패에서 어림한 값이 아니다.
 * 판이 끝났을 때의 돈을 「아는 개념 묶음」으로 센다. 모든 개념을 알면 엔진 `scoreRound`로 셈한 것과 같고(시험이 본다), 하나를
 * 모르면 그 자리에서 흔히 하는 틀린 셈이 된다. 오답은 그 틀린 셈과 이름 붙은 틀린 생각(`BID_WRONG`)에서만 나온다.
 * 돈이 모자란 사람은 없다고 본다(점수 단원이 따로 다룬다).
 */
import type { Goal } from "@game/mighty-engine";

import { shownMoney } from "@/game/shown-money";
import type { AsksStandard } from "./standard-rules";

/**
 * 가르치는 개념
 * - gain: 공약이 오르면 같은 장수로 이겨도 이득이 커진다
 * - risk: 공약이 오르면 같은 장수로 져도 손실이 커진다
 * - share: 주공은 야당 한 사람의 2배, 프렌드는 1배, 노프렌드 주공은 4배
 * - ev: 이득과 손실에 확률을 곱하고 나서 뺀다
 * - each: 이기는 경우가 여럿이면 경우마다 따로 곱해 더한다
 * - tip: 올린 공약에 못 미치면 이기던 판이 지는 판이 된다
 * - noKiruda: 노기루다로 이기면 2배다
 * - plain: 노기루다로 지면 2배가 아니다
 * - run: 런의 2배는 공약이 20이 아니어도 붙는다
 * - both: 노기루다로 런을 하면 4배다
 */
export const BID_CONCEPTS = [
  "gain",
  "risk",
  "share",
  "ev",
  "each",
  "tip",
  "noKiruda",
  "plain",
  "run",
  "both",
] as const;
export type BidConcept = (typeof BID_CONCEPTS)[number];
export type Knows = ReadonlySet<BidConcept>;
export const FULL: Knows = new Set(BID_CONCEPTS);
/** 그 개념만 모르는 앎. 물음이 알려 준 개념(`tells`)은 누구나 안다 */
export const without = (
  c: BidConcept,
  tells: readonly BidConcept[] = [],
): Knows => new Set(BID_CONCEPTS.filter((x) => x !== c || tells.includes(x)));

/** 여당이 가져오는 장수와 그 확률(%) */
export interface Outcome {
  points: number;
  chance: number;
}
export interface Plan {
  goal: Goal;
  outcomes: readonly Outcome[];
}

/** 누구의 돈인가: 야당 한 사람, 주공, 프렌드, 노프렌드로 한 주공 */
export type Who = "foe" | "declarer" | "friend" | "alone";
const SHARE: Record<Who, number> = { foe: 1, declarer: 2, friend: 1, alone: 4 };
/** 점수 1이 화면에서 얼마인가 */
export const COIN = shownMoney(1);

/** 여당이 그 장수를 가져왔을 때 주고받는 돈. 여당이 이기면 양수, 지면 음수. `before`는 올리기 전 공약 */
export function moneyOf(
  goal: Goal,
  points: number,
  who: Who,
  knows: Knows = FULL,
  before: Goal = goal,
): number {
  // 올린 공약에 못 미쳐 지는 장수인데, 지금 공약으로 이길 때의 돈을 그대로 받는다고 본다
  if (!knows.has("tip") && points < goal.score && points >= before.score)
    return moneyOf(before, points, who, knows);
  const share =
    who === "foe"
      ? 1
      : knows.has("share")
        ? SHARE[who]
        : who === "declarer"
          ? SHARE.friend
          : SHARE.declarer;
  const noKiruda = goal.kiruda === "NT";
  if (points >= goal.score) {
    const m = (knows.has("gain") ? goal : before).score;
    const run = points === 20 && (knows.has("run") || goal.score === 20);
    const doubles = [run, noKiruda && knows.has("noKiruda")].filter(
      Boolean,
    ).length;
    const times = doubles === 2 ? (knows.has("both") ? 4 : 3) : doubles + 1;
    return ((m - 13) * 2 + (points - m)) * times * share * COIN;
  }
  const m = (knows.has("risk") ? goal : before).score;
  const times = noKiruda && !knows.has("plain") ? 2 : 1;
  return -Math.max(0, m - points) * times * share * COIN;
}

/** 그 공약의 기댓값. 확률이 정수 %라 100으로 나누기 전까지 정수로 셈한다 */
export function planValue(
  { goal, outcomes }: Plan,
  who: Who,
  knows: Knows = FULL,
  before: Goal = goal,
): number {
  const rows = outcomes.map((o) => ({
    chance: o.chance,
    money: moneyOf(goal, o.points, who, knows, before),
  }));
  if (!knows.has("ev")) return rows.reduce((n, r) => n + r.money, 0);
  const wins = rows.filter((r) => r.money > 0);
  if (!knows.has("each") && wins.length > 1) {
    // 이기는 확률을 모두 더해, 가장 그럴듯한 이기는 경우 하나의 이득을 곱한다
    const top = wins.reduce((a, b) => (b.chance > a.chance ? b : a));
    const chance = wins.reduce((n, r) => n + r.chance, 0);
    const lost = rows.filter((r) => r.money <= 0);
    return (
      (chance * top.money + lost.reduce((n, r) => n + r.chance * r.money, 0)) /
      100
    );
  }
  return rows.reduce((n, r) => n + r.chance * r.money, 0) / 100;
}

/** 여당이 이길 확률(%) */
export const winChance = ({ goal, outcomes }: Plan) =>
  outcomes.reduce((n, o) => n + (o.points >= goal.score ? o.chance : 0), 0);

/**
 * 묻는 것
 * - amount: 공약을 올렸다면 같은 장수로 그 사람이 주고받을 돈
 * - growth: 공약을 올려서 그 사람이 주고받는 돈이 늘어난 만큼
 * - value: 공약 하나의 기댓값
 * - better: 두 공약 가운데 기댓값이 더 높은 쪽
 */
export type BidAsked = "amount" | "growth" | "value" | "better";

export interface BidProblem extends AsksStandard {
  asked: BidAsked;
  who: Who;
  /** 지금 공약, 그리고 올리거나 바꾼 공약. `value`는 하나뿐이다 */
  plans: readonly [Plan] | readonly [Plan, Plan];
  concept: BidConcept;
  /** 물음이나 표가 셈을 대신 해 주는 개념 */
  tells: readonly BidConcept[];
  /** 물음이 지금 공약의 기댓값을 알려 준다. 올린 공약만 셈하면 된다 */
  given?: boolean;
  /** 그 개념을 모르는 셈에 더하는 틀린 생각 */
  wrongs?: readonly BidWrong[];
}

export type Choice = "keep" | "raise" | "same";
const EPS = 1e-9;

/** 두 공약의 기댓값(지금 공약, 올린 공약) */
export function planValues(p: BidProblem, knows: Knows = FULL): number[] {
  const before = p.plans[0].goal;
  return p.plans.map((plan, i) =>
    planValue(plan, p.who, p.given && i === 0 ? FULL : knows, before),
  );
}

export function betterOf(p: BidProblem, knows: Knows = FULL): Choice {
  const [keep = 0, raise = 0] = planValues(p, knows);
  return Math.abs(keep - raise) < EPS
    ? "same"
    : raise > keep
      ? "raise"
      : "keep";
}

/** 수를 묻는 문제의 답 */
export function amountOf(p: BidProblem, knows: Knows = FULL): number {
  const [now, up] = p.plans;
  const points = now.outcomes[0]?.points ?? 0;
  const money = (plan: Plan) =>
    Math.abs(moneyOf(plan.goal, points, p.who, knows, now.goal));
  switch (p.asked) {
    case "amount":
      return money(up ?? now);
    case "growth":
      return money(up ?? now) - money(now);
    default:
      return planValue(now, p.who, knows);
  }
}

/** 물음이 주는 확률과 돈. 이기는 쪽과 지는 쪽으로 더한 것 */
function sides(p: BidProblem) {
  const [plan] = p.plans;
  const rows = plan.outcomes.map((o) => ({
    chance: o.chance,
    money: moneyOf(plan.goal, o.points, p.who),
  }));
  const sum = (xs: typeof rows, f: (r: (typeof rows)[number]) => number) =>
    xs.reduce((n, r) => n + f(r), 0);
  const win = rows.filter((r) => r.money > 0);
  const lose = rows.filter((r) => r.money <= 0);
  return {
    won: sum(win, (r) => (r.chance * r.money) / 100),
    lost: sum(lose, (r) => (r.chance * -r.money) / 100),
    loss: sum(lose, (r) => -r.money),
    swapped:
      (sum(lose, (r) => r.chance) * sum(win, (r) => r.money) -
        sum(win, (r) => r.chance) * sum(lose, (r) => -r.money)) /
      100,
    least:
      (sum(win, (r) => r.chance) * Math.min(...win.map((r) => r.money))) / 100,
  };
}

/** 여당이 가져온 장수와 올린 공약 */
const raised = (p: BidProblem) => ({
  goal: (p.plans[1] ?? p.plans[0]).goal.score,
  before: p.plans[0].goal.score,
  points: p.plans[0].outcomes[0]?.points ?? 0,
});
const growth = (p: BidProblem) =>
  amountOf({ ...p, asked: "growth", who: "foe" });

/** 개념 하나를 모르는 셈 말고, 사람이 흔히 하는 틀린 셈 */
export const BID_WRONG = {
  "공약보다 더 가져온 장수가 줄어든 것만 센다": (p) => {
    const { goal, before } = raised(p);
    return amountOf({ ...p, plans: [p.plans[0]] }) - (goal - before) * COIN;
  },
  "공약 부분만 센다": (p) => (raised(p).goal - 13) * 2 * COIN,
  "13을 넘긴 장수를 모두 2배로 센다": (p) => (raised(p).points - 13) * 2 * COIN,
  "진 판도 2배로 센다": (p) => (raised(p).goal - raised(p).points) * 2 * COIN,
  "13에서 모자란 장수만 센다": (p) => (13 - raised(p).points) * COIN,
  "주공과 프렌드가 반씩 나눈다": (p) => growth(p) * 1.5,
  "야당을 셋으로 센다": (p) => growth(p) * 3,
  "노프렌드라서 한 번 더 2배로 센다": (p) => growth(p) * 8,
  "이기는 쪽만 센다": (p) => sides(p).won,
  "손실을 빼지 않고 더한다": (p) => sides(p).won + sides(p).lost,
  "손실에는 확률을 곱하지 않는다": (p) => sides(p).won - sides(p).loss,
  "두 확률을 바꿔 곱한다": (p) => sides(p).swapped,
  "이기는 경우를 모두 가장 적은 이득으로 센다": (p) =>
    sides(p).least - sides(p).lost,
} as const satisfies Record<string, (p: BidProblem) => number>;
export type BidWrong = keyof typeof BID_WRONG;

/** 수 보기의 값, 작은 것부터 */
export function bidOptions(p: BidProblem): {
  values: number[];
  answer: number;
} {
  const right = amountOf(p);
  const values = [
    ...new Set([
      right,
      amountOf(p, without(p.concept, p.tells)),
      ...(p.wrongs ?? []).map((w) => BID_WRONG[w](p)),
    ]),
  ].sort((a, b) => a - b);
  return { values, answer: values.indexOf(right) };
}

/** 화면에 적는 수. 빼기 기호는 −(U+2212) */
export const signed = (n: number) => (n < 0 ? `−${-n}` : `${n}`);
