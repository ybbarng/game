/*
 * 마이티 중급 5 「공약 높이기의 기댓값」 단원(docs/60-curriculum-mighty.md 중급 5). 당선된 주공이 바닥 카드를 받은 뒤 공약을 그대로
 * 둘지 올릴지를 기댓값으로 견준다. 공약에 따라 바뀌는 돈 → 주공과 프렌드의 몫 → 기댓값 → 두 공약 견주기 → 지는 판으로 바뀌는
 * 장수 → 노기루다와 런의 2배 차례다.
 *
 * 돈·기댓값·보기·풀이 속 수는 모두 `bid-value-quiz.ts`의 셈에서 나오고, 시험이 엔진 `scoreRound`로 다시 센다. 확률은 물음이 준다.
 */
import type { Goal, Suit } from "@game/mighty-engine";

import { copula, obj, ro, subj, topic, wa } from "@/lib/josa";

import { plainGoal } from "./basics";
import {
  amountOf,
  type BidConcept,
  type BidProblem,
  betterOf,
  bidOptions,
  type Choice,
  COIN,
  moneyOf,
  type Outcome,
  type Plan,
  planValue,
  planValues,
  signed,
  type Who,
  winChance,
  without,
} from "./bid-value-quiz";
import { lazyLesson } from "./lazy-lesson";
import type { Lesson, Step } from "./lessons";
import { SAME } from "./odds-options";
import { tie } from "./score-lessons";
import { asStandard } from "./standard-rules";
import type { StepTable } from "./types";

export const BID_VALUE_LESSON_ID = "goal-value";

const plan = (
  kiruda: Suit | "NT",
  score: number,
  ...outcomes: [points: number, chance: number][]
): Plan => ({
  goal: { kiruda, score },
  outcomes: outcomes.map(([points, chance]) => ({ points, chance })),
});
/** 같은 장수를 가져온다고 보고 공약만 올린다 */
const raise = (
  kiruda: Suit,
  [from, to]: [number, number],
  ...outcomes: [points: number, chance: number][]
): [Plan, Plan] => [
  plan(kiruda, from, ...outcomes),
  plan(kiruda, to, ...outcomes),
];

/* ---------- 문제 ---------- */

/** 표가 장수마다의 돈을 보여 주면 셈할 것은 기댓값뿐이다 */
const MONEY_SHOWN: readonly BidConcept[] = [
  "gain",
  "risk",
  "share",
  "tip",
  "noKiruda",
  "plain",
  "run",
  "both",
];
/** 물음이 기댓값을 셈하는 법을 다시 알려 준다 */
const VALUE_TOLD: readonly BidConcept[] = ["share", "ev", "each"];

const better = (
  concept: BidConcept,
  plans: readonly [Plan, Plan],
  more: Partial<BidProblem> = {},
): BidProblem => ({
  asked: "better",
  who: "declarer",
  plans,
  concept,
  tells: VALUE_TOLD,
  given: true,
  ...more,
});
/** 두 공약의 돈을 모두 표로 보이고 기댓값은 알려 주지 않는다 */
const SHOWN = { tells: MONEY_SHOWN, given: false };

/** 설명 쪽 사이에 놓는 묶음 */
export const BID_PROBLEMS: Record<
  "money" | "share" | "value" | "each" | "better" | "tip" | "noKiruda" | "run",
  readonly BidProblem[]
> = {
  money: [
    {
      asked: "amount",
      who: "foe",
      plans: raise("H", [15, 17], [18, 100]),
      concept: "gain",
      tells: [],
      wrongs: ["공약 부분만 센다", "13을 넘긴 장수를 모두 2배로 센다"],
    },
    {
      asked: "amount",
      who: "foe",
      plans: raise("C", [15, 17], [12, 100]),
      concept: "risk",
      tells: [],
      wrongs: ["13에서 모자란 장수만 센다"],
    },
    {
      asked: "amount",
      who: "foe",
      plans: raise("S", [14, 15], [19, 100]),
      concept: "gain",
      tells: [],
      wrongs: [
        "공약 부분만 센다",
        "공약보다 더 가져온 장수가 줄어든 것만 센다",
      ],
    },
    {
      asked: "amount",
      who: "foe",
      plans: raise("D", [16, 18], [15, 100]),
      concept: "risk",
      tells: [],
      wrongs: ["진 판도 2배로 센다"],
    },
  ],
  share: [
    {
      asked: "growth",
      who: "declarer",
      plans: raise("H", [16, 17], [18, 100]),
      concept: "share",
      tells: ["gain", "risk"],
      wrongs: ["야당을 셋으로 센다"],
    },
    {
      asked: "growth",
      who: "alone",
      plans: raise("S", [15, 16], [17, 100]),
      concept: "share",
      tells: ["gain", "risk"],
      wrongs: ["야당을 셋으로 센다", "노프렌드라서 한 번 더 2배로 센다"],
    },
    {
      asked: "growth",
      who: "friend",
      plans: raise("D", [16, 18], [13, 100]),
      concept: "share",
      tells: ["gain", "risk"],
      wrongs: ["주공과 프렌드가 반씩 나눈다", "야당을 셋으로 센다"],
    },
    {
      asked: "growth",
      who: "declarer",
      plans: raise("C", [15, 17], [14, 100]),
      concept: "share",
      tells: ["gain", "risk"],
      wrongs: ["주공과 프렌드가 반씩 나눈다"],
    },
  ],
  value: [
    {
      asked: "value",
      who: "declarer",
      plans: [plan("H", 15, [16, 60], [10, 40])],
      concept: "ev",
      tells: MONEY_SHOWN,
      wrongs: ["이기는 쪽만 센다", "두 확률을 바꿔 곱한다"],
    },
    {
      asked: "value",
      who: "declarer",
      plans: [plan("S", 17, [19, 20], [12, 80])],
      concept: "ev",
      tells: MONEY_SHOWN,
      wrongs: ["이기는 쪽만 센다", "손실에는 확률을 곱하지 않는다"],
    },
    {
      asked: "value",
      who: "declarer",
      plans: [plan("D", 15, [17, 40], [11, 60])],
      concept: "ev",
      tells: MONEY_SHOWN,
      wrongs: ["이기는 쪽만 센다", "손실을 빼지 않고 더한다"],
    },
    {
      asked: "value",
      who: "declarer",
      plans: [plan("C", 14, [14, 80], [12, 20])],
      concept: "ev",
      tells: MONEY_SHOWN,
      wrongs: ["손실에는 확률을 곱하지 않는다", "두 확률을 바꿔 곱한다"],
    },
  ],
  each: [
    {
      asked: "value",
      who: "declarer",
      plans: [plan("C", 15, [19, 50], [15, 30], [10, 20])],
      concept: "each",
      tells: [...MONEY_SHOWN, "ev"],
      wrongs: ["이기는 경우를 모두 가장 적은 이득으로 센다"],
    },
    {
      asked: "value",
      who: "declarer",
      plans: [plan("S", 16, [18, 20], [16, 50], [12, 30])],
      concept: "each",
      tells: [...MONEY_SHOWN, "ev"],
      wrongs: ["손실에는 확률을 곱하지 않는다"],
    },
  ],
  better: [
    better("ev", raise("H", [15, 16], [17, 70], [12, 30]), SHOWN),
    better("ev", raise("D", [15, 16], [18, 50], [14, 20], [11, 30]), SHOWN),
    better("ev", raise("C", [15, 17], [17, 40], [13, 60]), SHOWN),
    better("ev", raise("S", [16, 17], [19, 20], [17, 30], [13, 50]), SHOWN),
  ],
  tip: [
    better("tip", raise("H", [15, 16], [17, 70], [15, 20], [12, 10])),
    better("gain", raise("S", [16, 17], [18, 60], [14, 40])),
    better("gain", raise("D", [14, 15], [16, 80], [14, 10], [12, 10])),
    better("risk", raise("C", [17, 18], [19, 30], [15, 70])),
    better("tip", raise("D", [16, 18], [19, 60], [16, 30], [11, 10])),
  ],
  noKiruda: [
    better("noKiruda", [
      plan("H", 15, [18, 60], [14, 40]),
      plan("NT", 17, [18, 50], [14, 50]),
    ]),
    better("noKiruda", [
      plan("C", 17, [19, 40], [18, 20], [16, 40]),
      plan("NT", 19, [19, 40], [18, 10], [16, 50]),
    ]),
    better("risk", [
      plan("S", 15, [19, 30], [14, 40], [11, 30]),
      plan("NT", 17, [19, 20], [14, 30], [11, 50]),
    ]),
    better(
      "tip",
      [
        plan("D", 16, [18, 50], [16, 40], [13, 10]),
        plan("NT", 18, [18, 30], [16, 50], [13, 20]),
      ],
      { tells: [...VALUE_TOLD, "noKiruda"] },
    ),
    better(
      "plain",
      [
        plan("H", 17, [19, 40], [16, 30], [13, 30]),
        plan("NT", 19, [19, 30], [16, 40], [13, 30]),
      ],
      { tells: [...VALUE_TOLD, "noKiruda"] },
    ),
  ],
  run: [
    {
      asked: "value",
      who: "declarer",
      plans: [plan("H", 19, [20, 20], [19, 10], [17, 70])],
      concept: "run",
      standard: true,
      tells: VALUE_TOLD,
      wrongs: ["손실에는 확률을 곱하지 않는다"],
    },
    better("gain", raise("S", [18, 20], [20, 80], [19, 10], [17, 10])),
    better("tip", raise("C", [18, 20], [20, 60], [19, 30], [14, 10])),
    {
      asked: "value",
      who: "declarer",
      plans: [plan("NT", 16, [20, 40], [14, 60])],
      concept: "both",
      standard: true,
      tells: [...VALUE_TOLD, "noKiruda", "run"],
      wrongs: ["손실을 빼지 않고 더한다"],
    },
  ],
};

/* ---------- 물음 ---------- */

const WHO: Record<Who, string> = {
  foe: "야당 한 사람",
  declarer: "주공",
  friend: "프렌드",
  alone: "노프렌드로 한 주공",
};
const firstPoints = (p: BidProblem) =>
  (p.plans[0].outcomes[0] as Outcome).points;
const wins = (p: BidProblem) => firstPoints(p) >= p.plans[0].goal.score;
const goalOf = (p: BidProblem, i: 0 | 1) => (p.plans[i] ?? p.plans[0]).goal;

/** 두 공약을 고르는 보기: 그대로, 올리기(기루다가 바뀌면 바꾸기), 같음 */
export function choiceTexts(p: BidProblem): Record<Choice, string> {
  const [now, up] = [goalOf(p, 0), goalOf(p, 1)];
  return {
    keep: `${plainGoal(now)} 그대로`,
    raise: `${ro(plainGoal(up))} ${now.kiruda === up.kiruda ? "올리기" : "바꾸기"}`,
    same: SAME,
  };
}

const VALUE_RULE = "기댓값은 장수마다 확률과 돈을 곱해 모두 더한 값이에요.";
const NO_KIRUDA_RULE = "노기루다로 이기면 2배예요.";

export function questionOf(p: BidProblem): string {
  const [now, up] = [goalOf(p, 0), goalOf(p, 1)];
  switch (p.asked) {
    case "amount": {
      const flow = wins(p) ? "내는" : "받는";
      const before = moneyText(now, firstPoints(p), "foe");
      return `${plainGoal(now)} 공약에 여당이 ${firstPoints(p)}장을 가져와서 야당 한 사람이 ${obj(before)} ${wins(p) ? "냈어요" : "받았어요"}. 장수는 같고 공약만 ${plainGoal(up)}인 판이라면, 야당 한 사람이 ${flow} **돈**은 얼마일까요?`;
    }
    case "growth": {
      const [foe, mine] = wins(p) ? ["내는", "받는"] : ["받는", "내는"];
      const more = `${amountOf({ ...p, who: "foe" })}`;
      return `공약을 올렸더니 야당 한 사람이 ${foe} 돈이 ${more} 늘었어요. **${subj(WHO[p.who])} ${mine} 돈**은 얼마나 늘까요?`;
    }
    case "value": {
      const ask = "주공의 **기댓값**은 얼마일까요?";
      if (p.concept !== "ev")
        return [
          `${plainGoal(now)} 공약으로 여당이 가져올 장수와 그 확률이 표와 같아요.`,
          ...(p.concept === "both"
            ? ["노기루다로 이기면 2배, 런으로 이겨도 2배예요."]
            : []),
          p.concept === "each"
            ? "기댓값은 돈에 확률을 곱해서 셈해요."
            : VALUE_RULE,
          ask,
        ].join(" ");
      const [win, lose] = p.plans[0].outcomes as [Outcome, Outcome];
      return `이기면 주공이 ${obj(moneyText(now, win.points, "declarer"))} 받고, 지면 ${obj(moneyText(now, lose.points, "declarer"))} 내요. 이길 확률은 ${win.chance}%예요. ${ask}`;
    }
    case "better": {
      const ask = "어느 공약의 **기댓값**이 더 높을까요?";
      if (!p.given)
        return `여당이 가져올 장수와 그 확률, 주공이 받거나 내는 돈이 표와 같아요. ${ask}`;
      const value = copula(signed(planValues(p)[0] as number));
      const table =
        now.kiruda === up.kiruda
          ? "여당이 가져올 장수와 그 확률은 표와 같아요."
          : `${ro(plainGoal(up))} 바꾸면 여당이 가져올 장수와 그 확률이 표와 같아요.`;
      return [
        `${plainGoal(now)} 그대로면 주공의 기댓값은 ${value}.`,
        table,
        ...(p.tells.includes("noKiruda") ? [NO_KIRUDA_RULE] : []),
        VALUE_RULE,
        ask,
      ].join(" ");
    }
  }
}

/** 부호 없이 적는 돈 */
const moneyText = (goal: Goal, points: number, who: Who) =>
  `${Math.abs(moneyOf(goal, points, who))}`;

/* ---------- 표 ---------- */

const CAPTION = "프렌드가 있을 때 주공이 받는 돈(−는 내는 돈)";

/** 장수마다의 확률과 공약마다의 돈. 셈해야 할 공약의 칸은 비워 물음표를 둔다 */
function moneyTable(
  outcomes: readonly Outcome[],
  goals: readonly { goal: Goal; hidden?: boolean }[],
): StepTable {
  return {
    caption: CAPTION,
    columns: ["장수", "확률", ...goals.map((g) => plainGoal(g.goal))],
    rows: outcomes.map((o) => [
      `${o.points}장`,
      `${o.chance}%`,
      ...goals.map(({ goal, hidden }) =>
        hidden ? "?" : signed(moneyOf(goal, o.points, "declarer")),
      ),
    ]),
  };
}

export function tableOf(p: BidProblem): StepTable | undefined {
  const [now, up] = p.plans;
  if (p.asked === "value")
    return p.concept === "ev"
      ? undefined
      : moneyTable(now.outcomes, [
          { goal: now.goal, hidden: p.concept !== "each" },
        ]);
  if (p.asked !== "better" || !up) return undefined;
  if (now.goal.kiruda !== up.goal.kiruda)
    return moneyTable(up.outcomes, [{ goal: up.goal, hidden: true }]);
  return moneyTable(now.outcomes, [
    { goal: now.goal },
    { goal: up.goal, hidden: p.given === true },
  ]);
}

/* ---------- 풀이 ---------- */

/** 「98 − 4 − 8 = 86」 */
function valueFormula(target: Plan): string {
  const parts = target.outcomes.map(
    (o) => (o.chance * moneyOf(target.goal, o.points, "declarer")) / 100,
  );
  const sum = parts
    .map((v, i) =>
      i === 0 ? signed(v) : `${v < 0 ? "−" : "+"} ${Math.abs(v)}`,
    )
    .join(" ");
  return `${sum} = ${signed(planValue(target, "declarer"))}`;
}

/** 이기는 칸 하나의 돈을 구하는 걸음. 「(16 − 13) × 2 + (17 − 16) = 7점이에요. 주공 2배로 7 × 2 = 14점이라 140을 받아요」 */
function winSteps(goal: Goal, points: number): string {
  const base = (goal.score - 13) * 2 + (points - goal.score);
  const doubles = [
    ...(goal.kiruda === "NT" ? ["노기루다 2배"] : []),
    ...(points === 20 ? ["런 2배"] : []),
    "주공 2배",
  ];
  const money = moneyOf(goal, points, "declarer");
  return tie(
    `${points}장이면 (${goal.score} − 13) × 2 + (${points} − ${goal.score}) = ${base}점이에요. ${ro(doubles.join(", "))} ${base}${" × 2".repeat(doubles.length)} = ${money / COIN}점이라 ${obj(`${money}`)} 받아요`,
  );
}

/** 표의 「?」를 채우는 법: 맨 윗줄(이기는 장수)은 걸음마다, 나머지 줄은 결과만 */
function rowsText({ goal, outcomes }: Plan): string {
  const [top, ...rest] = outcomes as readonly [Outcome, ...Outcome[]];
  const others = rest
    .map((o, i) => {
      const last = i === rest.length - 1;
      const verb =
        moneyOf(goal, o.points, "declarer") > 0
          ? last
            ? "받아요"
            : "받고"
          : last
            ? "내요"
            : "내고";
      return `${o.points}장이면 ${obj(moneyText(goal, o.points, "declarer"))} ${verb}`;
    })
    .join(", ");
  return `${winSteps(goal, top.points)}. ${others}`;
}

/** 두 공약의 기댓값을 견준 결론 */
function verdict(p: BidProblem): string {
  const keep = signed(planValues(p)[0] as number);
  const now = plainGoal(goalOf(p, 0));
  const change =
    goalOf(p, 0).kiruda === goalOf(p, 1).kiruda ? "올리는" : "바꾸는";
  switch (betterOf(p)) {
    case "same":
      return `두 공약의 기댓값이 ${ro(keep)} 같아요.`;
    case "raise":
      return `${now}의 ${keep}보다 높으니 ${change} 쪽이 나아요.`;
    case "keep":
      return `${now}의 ${keep}보다 낮으니 그대로 두는 쪽이 나아요.`;
  }
}

/** 개념을 모르고 셈했을 때 나오는, 올린 공약의 기댓값 */
const missedValue = (p: BidProblem) =>
  signed(planValues(p, without(p.concept, p.tells))[1] as number);

/** 견주기 문제의 풀이 끝에 붙이는, 빠지기 쉬운 셈 */
function missedText(p: BidProblem): string {
  const [now, up] = p.plans as readonly [Plan, Plan];
  const wrong = missedValue(p);
  /** 그 장수들에서 지금 공약으로 주고받는 돈. 「20과 80」 */
  const before = (of: (o: Outcome) => boolean) =>
    up.outcomes
      .filter(of)
      .map((o) => moneyText(now.goal, o.points, "declarer"))
      .reduce((a, b) => `${wa(a)} ${b}`);
  const was = plainGoal(now.goal);
  switch (p.concept) {
    case "gain":
      return `이겼을 때 받는 돈이 ${was} 때의 ${before((o) => o.points >= up.goal.score)} 그대로라고 보면 ${ro(wrong)} 낮게 셈해요.`;
    case "risk":
      return `졌을 때 내는 돈이 ${was} 때의 ${before((o) => o.points < now.goal.score)} 그대로라고 보면 ${ro(wrong)} 높게 셈해요.`;
    case "tip": {
      const flipped = (o: Outcome) =>
        o.points >= now.goal.score && o.points < up.goal.score;
      const [lost] = up.outcomes.filter(flipped) as [Outcome];
      return `${lost.points}장이면 이제 지는데, ${was} 때처럼 ${obj(before(flipped))} 받는다고 보면 ${ro(wrong)} 높게 셈해요.`;
    }
    case "noKiruda":
      return `노기루다의 2배를 빼먹으면 ${ro(wrong)} 낮게 셈해요.`;
    case "plain":
      return `졌을 때는 2배가 아니에요. 내는 돈까지 2배로 하면 ${ro(wrong)} 낮게 셈해요.`;
    default:
      return "";
  }
}

export function explainBid(p: BidProblem): string {
  const [now, up] = [goalOf(p, 0), goalOf(p, 1)];
  const points = firstPoints(p);
  switch (p.asked) {
    case "amount": {
      const right = `${amountOf(p)}`;
      const before = moneyText(now, points, "foe");
      const step = up.score - now.score;
      return wins(p)
        ? `(${up.score} − 13) × 2 + (${points} − ${up.score}) = ${right.slice(0, -1)}점이라 돈은 ${copula(right)}. 두 공약을 모두 지켰으니 공약이 ${step}장 높은 만큼 ${before}보다 ${step * COIN} 많아요.`
        : `모자란 장수가 ${up.score} − ${points} = ${up.score - points}장이라 돈은 ${copula(right)}. 공약이 ${step}장 높은 만큼 ${before}보다 ${step * COIN} 많아요. 진 판의 기본 점수는 모자란 장수 그대로예요.`;
    }
    case "growth": {
      const foe = amountOf({ ...p, who: "foe" });
      const right = `${amountOf(p)}`;
      const flow = wins(p) ? "받는" : "내는";
      if (p.who === "friend")
        return `프렌드가 ${flow} 돈은 야당 한 사람의 돈과 같아서 똑같이 ${right} 늘어요. 2배인 사람은 주공이에요.`;
      if (p.who === "alone")
        return `노프렌드면 야당이 넷이고, 네 사람 몫을 주공 혼자 받아요. ${foe} × 4 = ${copula(right)}.`;
      return `주공이 ${flow} 돈은 야당 한 사람의 2배예요. ${foe} × 2 = ${copula(right)}. 프렌드가 ${flow} 돈은 ${foe} 늘어요.`;
    }
    case "value": {
      const [target] = p.plans;
      const right = signed(amountOf(p));
      const missed = ro(signed(amountOf(p, without(p.concept, p.tells))));
      if (p.concept === "run")
        return `공약이 20이 아니어도 20장을 가져오면 2배예요. ${rowsText(target)}. 확률을 곱해 더하면 ${copula(valueFormula(target))}. 런의 2배를 빼먹으면 ${missed} 낮게 셈해요.`;
      if (p.concept === "both")
        return `노기루다로 런을 하면 4배예요. ${rowsText(target)}. 확률을 곱해 더하면 ${copula(valueFormula(target))}. 2배에 다시 2배를 하지 않고 3배로 보면 ${missed} 낮게 셈해요.`;
      if (p.concept === "each")
        return `장수마다 확률과 돈을 따로 곱해요. ${copula(valueFormula(target))}. 이길 확률 ${winChance(target)}%를 모아 한 가지 돈에만 곱하면 맞지 않아요.`;
      const [win, lose] = target.outcomes as [Outcome, Outcome];
      const gain = moneyText(now, win.points, "declarer");
      const loss = moneyText(now, lose.points, "declarer");
      const note =
        amountOf(p) < 0
          ? "받는 돈이 더 크지만 질 확률이 높아서, 평균으로는 돈을 잃어요."
          : amountOf(p) === 0
            ? "평균으로는 벌지도 잃지도 않아요."
            : "내는 돈에도 질 확률을 곱해야 해요.";
      return `${gain}의 ${win.chance}%는 ${(win.chance * Number(gain)) / 100}, ${loss}의 ${lose.chance}%는 ${copula(`${(lose.chance * Number(loss)) / 100}`)}. 앞의 것에서 뒤의 것을 빼면 ${copula(right)}. ${note}`;
    }
    case "better": {
      const [a, b] = p.plans as readonly [Plan, Plan];
      if (!p.given) {
        const end =
          betterOf(p) === "same"
            ? verdict(p)
            : `${betterOf(p) === "raise" ? plainGoal(up) : plainGoal(now)}의 기댓값이 더 높아요.`;
        return `${topic(plainGoal(now))} ${valueFormula(a)}, ${topic(plainGoal(up))} ${copula(valueFormula(b))}. ${end} 확률을 곱하지 않고 돈만 더해 견주면 안 돼요.`;
      }
      return `${plainGoal(up)}에서는 ${rowsText(b)}. 확률을 곱해 더하면 ${copula(valueFormula(b))}. ${verdict(p)} ${missedText(p)}`;
    }
  }
}

export const BID_STEP_DATA = new Map<Step, BidProblem>();
export const CHOICES: readonly Choice[] = ["keep", "raise", "same"];

function quizStep(p: BidProblem): Step {
  const table = tableOf(p);
  const picks =
    p.asked === "better"
      ? {
          options: CHOICES.map((c) => choiceTexts(p)[c]),
          answer: CHOICES.indexOf(betterOf(p)),
        }
      : {
          options: bidOptions(p).values.map(signed),
          answer: bidOptions(p).answer,
          ordered: true,
        };
  const step: Step = {
    kind: "quiz",
    question: asStandard(p, questionOf(p)),
    ...(table ? { table } : {}),
    ...picks,
    explain: explainBid(p),
  };
  BID_STEP_DATA.set(step, p);
  return step;
}

/* ---------- 설명 ---------- */

/** 설명에 쓰는 판 */
export const BID_EXAMPLES = {
  each: [plan("H", 15, [18, 40], [16, 40], [13, 20])],
  better: raise("H", [15, 16], [19, 60], [14, 40]),
  tip: raise("H", [15, 16], [18, 60], [15, 20], [13, 20]),
  noKiruda: [
    plan("H", 14, [18, 70], [13, 30]),
    plan("NT", 16, [18, 50], [13, 50]),
  ],
  /** 노기루다로 바꾸면 이길 확률이 더 많이 줄 때 */
  noKirudaLow: [plan("NT", 16, [18, 30], [13, 70])],
} as const satisfies Record<string, readonly Plan[]>;

const EX = BID_EXAMPLES;
const h = (score: number): Goal => ({ kiruda: "H", score });
const foe = (score: number, points: number) =>
  moneyText(h(score), points, "foe");
const mine = (score: number, points: number) =>
  moneyText(h(score), points, "declarer");
const value = (p: Plan) => signed(planValue(p, "declarer"));

type Explain = Extract<Step, { kind: "explain" }>;
const pages = {
  money: (): Explain => ({
    kind: "explain",
    title: "공약을 올리면 달라지는 돈",
    body: [
      "바닥 카드를 받은 주공은 공약을 그대로 두거나 올릴 수 있어요. 올린 뒤에도 이기고 지는 것이 그대로라면, 같은 장수를 가져와도 오가는 돈이 커져요.",
      tie(
        "여당이 이기면 기본 점수는 (공약 − 13) × 2 + (득점 − 공약)이고, 화면의 돈은 점수의 10배예요. 1장 높은 공약도 지키면 앞은 2점 늘고 뒤는 1점 줄어서, 야당 한 사람이 내는 돈이 10 늘어요.",
      ),
      `18장을 가져왔을 때 ♥16이면 야당 한 사람이 ${obj(foe(16, 18))} 내고, ♥17이면 ${obj(foe(17, 18))} 내요.`,
      tie(
        `여당이 지면 기본 점수는 공약 − 득점이라, 공약이 1장 높으면 야당 한 사람이 받는 돈도 10 늘어요. 14장을 가져왔을 때 ♥16이면 ${foe(16, 14)}, ♥17이면 ${copula(foe(17, 14))}.`,
      ),
      "2배가 되는 판은 뒤에서 봐요. 여기 나오는 사람은 모두 낼 돈이 넉넉하다고 봐요. 돈은 표준 규칙(옵션의 표준 5마)으로 셈해요.",
    ],
  }),
  share: (): Explain => ({
    kind: "explain",
    title: "주공과 프렌드에게 달라지는 돈",
    body: [
      "프렌드는 야당 한 사람과 같은 돈을, 주공은 그 2배를 받거나 내요. 노프렌드로 한 주공은 야당 네 사람 몫을 혼자 받거나 내요.",
      "야당 한 사람이 내는 돈이 10 늘면 프렌드가 받는 돈은 10, 주공이 받는 돈은 20 늘어요. 노프렌드면 주공이 받는 돈이 40 늘어요.",
      "졌을 때 내는 돈도 똑같이 늘어요. 공약을 올리면 이겼을 때 더 벌고, 졌을 때 더 잃어요.",
    ],
  }),
  value: (): Explain => ({
    kind: "explain",
    title: "한 판에 평균 얼마를 벌까",
    body: [
      "이길지 질지는 미리 알 수 없어요. 그래도 이길 확률과 그때 오갈 돈을 알면 한 판에 평균 얼마를 벌지 셈할 수 있어요. 이 평균을 **기댓값**이라고 해요.",
      "이기면 120을 받고 지면 40을 내는 판에서 이길 확률이 70%라고 해 볼게요. 이런 판을 열 번 하면 일곱 번쯤 이기고 세 번쯤 져요.",
      // 곱하는 두 가지는 한 줄에 두고, 빼기 앞에서만 줄을 바꾼다
      "**기댓값 = 이길\u00a0확률\u00a0×\u00a0받는\u00a0돈 −\u00a0질\u00a0확률\u00a0×\u00a0내는\u00a0돈**이에요. 120의 70%는 84, 40의 30%는 12라서 84 − 12 = 72예요.",
      "이 판에서 72를 받는다는 뜻은 아니에요. 한 판의 결과는 120을 받거나 40을 내는 것뿐이고, 여러 번 되풀이하면 평균이 72에 가까워져요.",
      "기댓값이 0보다 작으면 평균으로 돈을 잃는 판이에요.",
    ],
  }),
  each: (): Explain => ({
    kind: "explain",
    title: "장수마다 돈이 다를 때",
    body: [
      "이겨도 몇 장을 가져왔는지에 따라 받는 돈이 달라요. 이럴 때는 **장수마다 확률과 돈을 곱해서** 모두 더하고, 내는 돈은 빼요.",
      `아래 표는 ♥15 공약으로 여당이 가져올 장수와 그 확률, 그때 주공이 받는 돈이에요. 기댓값은 ${copula(valueFormula(EX.each[0]))}.`,
      "이길 확률 80%를 모아 140에 곱하면 112가 나와요. 16장일 때는 100을 받으니, 이겼을 때의 몫은 56 + 40 = 96이 맞아요.",
    ],
    table: moneyTable(EX.each[0].outcomes, [{ goal: EX.each[0].goal }]),
  }),
  better: (): Explain => ({
    kind: "explain",
    title: "두 공약의 기댓값 견주기",
    body: [
      "공약을 올릴지 말지는 두 공약의 기댓값을 견줘서 정해요. 높은 쪽이 평균으로 더 많이 버는 공약이에요.",
      `표에서 ${topic("♥15")} ${valueFormula(EX.better[0])}, ♥16은 ${copula(valueFormula(EX.better[1]))}. 이 판에서는 올리는 쪽이 나아요.`,
      "어느 공약으로 하든 여당이 가져올 장수는 같다고 본 셈이에요. 확률은 문제가 알려 줘요. 실제 판에서는 내 패를 보고 어림해야 해요.",
      "프렌드가 받는 돈과 내는 돈은 모두 주공의 절반이에요. 그래서 기댓값이 더 높은 공약은 주공과 프렌드에게 같아요.",
      "선거 중에는 이 셈만으로 정할 수 없어요. 내가 올리지 않아도 남이 더 높게 부를 수 있어요. 여기서는 당선된 뒤 공약을 그대로 둘지 올릴지만 견줘요.",
    ],
    table: moneyTable(
      EX.better[0].outcomes,
      EX.better.map(({ goal }) => ({ goal })),
    ),
  }),
  tip: (): Explain => ({
    kind: "explain",
    title: "이기던 판이 지는 판으로",
    body: [
      `공약을 올리면 이길 확률이 줄 수 있어요. 15장을 가져온 판은 ♥15면 이겨서 주공이 ${obj(mine(15, 15))} 받지만, ♥16이면 져서 ${obj(mine(16, 15))} 내요.`,
      `올린 뒤의 돈도 점수부터 셈해요. ♥16에서 ${winSteps(EX.tip[1].goal, 18)}.`,
      "이렇게 두 공약 모두 이기는 장수에서는 런이 아니면 20을 더 받고, 13장처럼 모두 지는 장수에서는 20을 더 내요. 그런데 15장에서는 100이나 손해예요.",
      `기댓값은 ♥15가 ${value(EX.tip[0])}, ♥16이 ${copula(value(EX.tip[1]))}. 이 판에서는 그대로 두는 쪽이 나아요. 15장을 가져올 확률이 아주 낮다면 올리는 쪽이 나을 수도 있어요.`,
      "공약을 2장 올리면 지는 판으로 바뀌는 장수도 둘이에요. ♥15를 ♥17로 올리면 15장과 16장이 지는 판이 돼요.",
    ],
    table: moneyTable(
      EX.tip[0].outcomes,
      EX.tip.map(({ goal }) => ({ goal })),
    ),
  }),
  noKiruda: (): Explain => ({
    kind: "explain",
    title: "노기루다로 바꾸면",
    body: [
      "노기루다로 이기면 받는 돈이 2배예요. 지면 2배가 아니라 그대로 내요. 그래서 이길 확률이 낮아져도 기댓값은 높아질 수 있어요.",
      "대신 기루다를 바꾸려면 공약을 2장 이상 올려야 해요. 공약이 19나 20이었다면 20으로 바꿀 수 있어요. 기루다가 없어지니 여당이 가져올 장수의 확률도 달라져요.",
      `돈은 이렇게 셈해요. 노기루다 16에서 ${winSteps(EX.noKiruda[1].goal, 18)}.`,
      `이길 확률이 70%이고 기댓값이 ${value(EX.noKiruda[0])}인 ♥14를 노기루다 16으로 바꾼다고 해 볼게요. 확률이 표와 같다면 기댓값은 ${copula(valueFormula(EX.noKiruda[1]))}. 바꾸는 쪽이 나아요.`,
      `표의 돈은 같고 이길 확률만 ${winChance(EX.noKirudaLow[0])}%라면 ${copula(valueFormula(EX.noKirudaLow[0]))}. 이때는 2배가 되어도 그대로 두는 쪽이 나아요.`,
    ],
    table: moneyTable(EX.noKiruda[1].outcomes, [{ goal: EX.noKiruda[1].goal }]),
  }),
  run: (): Explain => ({
    kind: "explain",
    title: "런을 할 것 같으면 20으로 올릴까",
    body: [
      "20장을 모두 가져오면 런이라 받는 돈이 2배예요. 표준 규칙에서는 공약이 20이 아니어도 2배가 붙어요.",
      `20장을 가져왔을 때 주공은 ♥18이면 ${obj(mine(18, 20))}, ♥20이면 ${obj(mine(20, 20))} 받아요. 올려서 더 받는 돈은 ${Number(mine(20, 20)) - Number(mine(18, 20))}뿐이에요.`,
      `19장에서 멈추면 차이가 훨씬 커요. ♥18은 ${obj(mine(18, 19))} 받고, ♥20은 져서 ${obj(mine(20, 19))} 내요.`,
      "그래서 18장이나 19장에서 멈출 확률이 높을수록 20으로 올리는 쪽이 불리해요.",
      "노기루다로 런까지 하면 2배에 다시 2배를 해서 4배를 받아요.",
    ],
  }),
};

const quizzes = (group: keyof typeof BID_PROBLEMS) =>
  BID_PROBLEMS[group].map(quizStep);

export const bidValueLesson = (): Lesson =>
  lazyLesson<Lesson>(
    {
      id: BID_VALUE_LESSON_ID,
      title: "공약 높이기의 기댓값",
      summary: "공약을 올리면 평균으로 더 버는지 셈해 보기",
    },
    () =>
      (Object.keys(pages) as (keyof typeof pages)[]).flatMap((id) => [
        pages[id](),
        ...quizzes(id),
      ]),
  );
