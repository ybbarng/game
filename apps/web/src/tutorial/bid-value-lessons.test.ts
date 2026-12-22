// 마이티 중급 5 「공약 높이기의 기댓값」(bid-value-lessons.ts). 돈은 단원 셈(bid-value-quiz.ts)을 쓰지 않고 엔진 `scoreRound`로,
// 기댓값은 그 돈과 물음의 확률로 다시 셈해 견준다. 문제마다 가르치는 개념 하나로 풀리는지, 글과 표의 수가 맞는지, 겉모습 지름길이
// 없는지 본다.
import {
  type Goal,
  isValidGoalChange,
  presetRules,
  scoreRound,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { lessonTexts, toneProblems } from "@/study/tone";

import { lessonQuizOrders } from "./answer-slots";
import { asideGroups, asideShortcutFaults } from "./aside-shortcuts-suite";
import { plainGoal } from "./basics";
import {
  BID_EXAMPLES,
  BID_PROBLEMS,
  BID_STEP_DATA,
  BID_VALUE_LESSON_ID,
  CHOICES,
  choiceTexts,
} from "./bid-value-lessons";
import {
  amountOf,
  BID_CONCEPTS,
  BID_WRONG,
  type BidConcept,
  betterOf,
  type Choice,
  FULL,
  type Knows,
  type Plan,
  planValues,
  signed,
  type Who,
  without,
} from "./bid-value-quiz";
import { LESSONS } from "./lessons";
import { neighborGuessFaults, repeatedAnswers } from "./neighbor-answers-suite";
import { nearestGap, nearestOption, SAME } from "./odds-options";
import {
  answerSpreadFaults,
  guessMissesEnough,
  optionShortcutFaults,
} from "./option-shortcuts";

const RULES = presetRules("standard5");
const LESSON = LESSONS.find((l) => l.id === BID_VALUE_LESSON_ID);
const STEPS = LESSON?.steps ?? [];
const QUIZZES = STEPS.flatMap((step, i) => {
  if (step.kind !== "quiz") return [];
  const data = BID_STEP_DATA.get(step);
  if (!data) throw new Error(`판정 자료가 없는 퀴즈: ${i + 1}쪽`);
  return [{ step, data, name: `${i + 1}쪽 ${data.asked} ${data.concept}` }];
});
type Quiz = (typeof QUIZZES)[number];
const EACH = QUIZZES.map((q) => [q.name, q] as const);
const right = ({ step }: Quiz) => step.options[step.answer] as string;
/** 셈식 속 줄바꿈 없는 빈칸(`tie`)을 보통 빈칸으로 */
const spaced = (text: string) => text.replaceAll("\u00a0", " ");
const isBetter = (q: Quiz) => q.data.asked === "better";
const numbers = (q: Quiz) =>
  q.step.options.map((o) => Number(o.replace("−", "-")));

/* ---------- 엔진으로 따로 구하는 답 ---------- */

const RICH = 10_000;
/** 그 사람이 주고받는 돈(화면의 돈). 여당이 딴 점수 카드는 모두 주공이 딴 것으로 둔다 */
function engineMoney(goal: Goal, points: number, who: Who): number {
  const { money } = scoreRound({
    rules: RULES,
    goal,
    players: [0, 1, 2, 3, 4],
    declarer: 2,
    friend: who === "alone" ? null : 3,
    noFriendDeclared: who === "alone",
    scoredBySeat: [20 - points, 0, points, 0, 0],
    discardedPoints: 0,
    money: [RICH, RICH, RICH, RICH, RICH],
  });
  const change = (seat: number) => ((money[seat] as number) - RICH) * 10;
  return who === "foe" ? -change(0) : change(who === "friend" ? 3 : 2);
}
const engineValue = ({ goal, outcomes }: Plan, who: Who) =>
  outcomes.reduce(
    (n, o) => n + o.chance * engineMoney(goal, o.points, who),
    0,
  ) / 100;

function engineAnswer({ data }: Quiz): string {
  const { asked, who, plans } = data;
  const [now, up = now] = plans;
  const points = now.outcomes[0]?.points ?? 0;
  const paid = (p: Plan) => Math.abs(engineMoney(p.goal, points, who));
  switch (asked) {
    case "amount":
      return `${paid(up)}`;
    case "growth":
      return `${paid(up) - paid(now)}`;
    case "value":
      return signed(engineValue(now, who));
    case "better": {
      const [a, b] = [engineValue(now, who), engineValue(up, who)];
      return choiceTexts(data)[a === b ? "same" : b > a ? "raise" : "keep"];
    }
  }
}

/** 그 앎으로 고르는 보기. 수 문제는 셈한 값과 가장 가까운 보기 */
const pick = (q: Quiz, knows: Knows): string =>
  isBetter(q)
    ? choiceTexts(q.data)[betterOf(q.data, knows)]
    : (q.step.options[
        nearestOption(numbers(q), amountOf(q.data, knows))
      ] as string);

describe("정답과 보기", () => {
  it("문제가 모두 단원에 있다", () => {
    expect(QUIZZES).toHaveLength(Object.values(BID_PROBLEMS).flat().length);
    expect(STEPS.filter((s) => s.kind === "quiz")).toHaveLength(QUIZZES.length);
  });

  it.each(EACH)("%s: 정답은 엔진으로 다시 셈한 답과 같다", (_n, q) => {
    expect(right(q)).toBe(engineAnswer(q));
  });

  it.each(EACH)("%s: 오답은 모두 이름 붙은 틀린 셈에서 나온다", (_n, q) => {
    const { data, step } = q;
    expect(new Set(step.options).size).toBe(step.options.length);
    expect(step.options.length).toBeGreaterThanOrEqual(3);
    expect(step.options.length).toBeLessThanOrEqual(5);
    // 견주기는 있을 수 있는 답 셋을 모두 보인다
    if (isBetter(q))
      return expect(step.options).toEqual(
        CHOICES.map((c) => choiceTexts(data)[c]),
      );
    const wrong = [
      amountOf(data, without(data.concept, data.tells)),
      ...(data.wrongs ?? []).map((w) => BID_WRONG[w](data)),
    ].map(signed);
    for (const o of step.options)
      if (o !== right(q)) expect(wrong).toContain(o);
    // 돈은 점수의 10배라 주고받는 돈을 묻는 보기는 모두 10으로 나뉜다
    if (data.asked !== "value")
      for (const n of numbers(q)) expect(n % 10, `${n}`).toBe(0);
  });

  it("물음의 확률과 장수는 실제 판에서 나올 수 있고 서로 어긋나지 않는다", () => {
    const all = [
      ...QUIZZES.map((q) => q.data.plans),
      ...Object.values(BID_EXAMPLES),
    ];
    for (const plans of all) {
      for (const { goal, outcomes } of plans) {
        expect(outcomes.reduce((n, o) => n + o.chance, 0)).toBe(100);
        for (const o of outcomes) {
          expect(o.points).toBeGreaterThanOrEqual(10);
          expect(o.points).toBeLessThanOrEqual(20);
        }
        expect(goal.score).toBeLessThanOrEqual(20);
      }
      const [now, up] = plans as readonly [Plan, Plan?];
      if (!up) continue;
      expect(isValidGoalChange(RULES, now.goal, up.goal)).toBe(true);
      // 공약을 올렸을 때 어느 장수든 그만큼 넘게 가져올 확률이 오르지 않는다
      for (let n = 10; n <= 20; n++) {
        const atLeast = (p: Plan) =>
          p.outcomes.reduce((s, o) => s + (o.points >= n ? o.chance : 0), 0);
        expect(atLeast(up)).toBeLessThanOrEqual(atLeast(now));
        if (now.goal.kiruda === up.goal.kiruda)
          expect(atLeast(up)).toBe(atLeast(now));
      }
    }
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(EACH)(
    "%s: 그 개념만 모르면 틀리고, 다른 개념만 모르면 맞힌다",
    (_n, q) => {
      expect(pick(q, FULL)).toBe(right(q));
      for (const c of BID_CONCEPTS) {
        const answer = pick(q, without(c, q.data.tells));
        if (c === q.data.concept) expect(answer, c).not.toBe(right(q));
        else expect(answer, c).toBe(right(q));
      }
    },
  );

  it.each(EACH)("%s: 모르고 셈해도 고를 보기가 하나로 뚜렷하다", (_n, q) => {
    for (const c of BID_CONCEPTS) {
      const knows = without(c, q.data.tells);
      if (isBetter(q)) {
        // 두 공약의 기댓값이 화면에 적는 정수에서 같거나 다르다
        for (const v of planValues(q.data, knows))
          expect(Number.isInteger(v), `${c} ${v}`).toBe(true);
        continue;
      }
      const v = amountOf(q.data, knows);
      const near = Math.min(...numbers(q).map((n) => Math.abs(n - v)));
      expect(nearestGap(numbers(q), v), `${c} ${v}`).toBeGreaterThan(
        Math.max(4, near),
      );
    }
  });

  it("개념마다 문제가 있다", () => {
    expect(new Set(QUIZZES.map((q) => q.data.concept))).toEqual(
      new Set<BidConcept>(BID_CONCEPTS),
    );
  });
});

describe("지름길: 개념을 쓰지 않는 풀이", () => {
  const orders = lessonQuizOrders(LESSONS).get(BID_VALUE_LESSON_ID) ?? [];
  const problems = STEPS.flatMap((step, i) => {
    const order = orders[i];
    return step.kind === "quiz" && order
      ? [
          {
            options: order.map((o) => step.options[o] as string),
            answer: order.indexOf(step.answer),
          },
        ]
      : [];
  });
  /** 카드와 수만 다른 보기를 같은 말로 본다 */
  const PLAIN: Record<Choice, string> = {
    keep: "그대로 둬요",
    raise: "올려요",
    same: "같아요",
  };

  it("보기 글로 고르거나 빼는 풀이와 정답 쏠림이 기준 안이다", () => {
    expect(problems).toHaveLength(QUIZZES.length);
    expect(optionShortcutFaults(problems)).toEqual([]);
    expect(answerSpreadFaults(problems)).toEqual([]);
  });

  it("앞 문제의 정답으로는 답을 좁히지 못한다", () => {
    expect(neighborGuessFaults(problems)).toEqual([]);
    expect(repeatedAnswers(problems)).toEqual([]);
    const choices = QUIZZES.filter(isBetter).map((q) => ({
      options: CHOICES.map((c) => PLAIN[c]),
      answer: q.step.answer,
    }));
    expect(neighborGuessFaults(choices)).toEqual([]);
  });

  it("물음 앞 도움 문장이 있고 없음은 답을 가리키지 않는다", () => {
    const plain = STEPS.map((step) => {
      const data = BID_STEP_DATA.get(step);
      if (step.kind !== "quiz" || data?.asked !== "better") return step;
      return {
        ...step,
        question: step.question.replace(/−?\d+(이에요|예요|으로|로)?/g, "0"),
        options: CHOICES.map((c) => PLAIN[c]),
      };
    });
    const kinds = new Map(
      plain.map((s, i) => [s, BID_STEP_DATA.get(STEPS[i] as never)?.asked]),
    );
    expect(
      asideShortcutFaults(asideGroups(plain, (s) => kinds.get(s))),
    ).toEqual([]);
  });

  const choose =
    (rule: (now: Plan, up: Plan, q: Quiz) => Choice) => (q: Quiz) => {
      const [now, up] = q.data.plans;
      return isBetter(q) && up ? [choiceTexts(q.data)[rule(now, up, q)]] : null;
    };
  const win = ({ goal, outcomes }: Plan) =>
    outcomes.reduce((n, o) => n + (o.points >= goal.score ? o.chance : 0), 0);
  const moneyIn = (p: Plan, points?: number) =>
    engineMoney(p.goal, points ?? 0, "declarer");
  /** 확률은 보지 않고 돈만 더한다 */
  const plainSum = (p: Plan) =>
    p.outcomes.reduce((n, o) => n + moneyIn(p, o.points), 0);
  /** 가장 그럴듯한 장수 하나만 본다 */
  const likely = (p: Plan) =>
    moneyIn(
      p,
      p.outcomes.reduce((a, b) => (b.chance > a.chance ? b : a)).points,
    );
  const higher = (f: (p: Plan) => number) =>
    choose((now, up) =>
      f(up) === f(now) ? "same" : f(up) > f(now) ? "raise" : "keep",
    );
  const rank = (index: (n: number) => number) => (q: Quiz) =>
    isBetter(q) ? null : [q.step.options[index(q.step.options.length)] ?? ""];

  /** 고를 보기를 돌려준다. 여럿이면 기대값으로 세고, 쓸 수 없는 문제면 null */
  const TRICKS: Record<string, (q: Quiz) => string[] | null> = {
    "늘 올린다": choose(() => "raise"),
    "늘 그대로 둔다": choose(() => "keep"),
    "늘 같다고 답한다": choose(() => "same"),
    "「같아요」를 빼고 고른다": (q) =>
      isBetter(q) ? q.step.options.filter((o) => o !== SAME) : null,
    "이길 확률이 높은 쪽": higher(win),
    "올린 공약의 이길 확률이 50%가 넘으면 올린다": choose((_, up) =>
      win(up) > 50 ? "raise" : "keep",
    ),
    "올린 공약의 이길 확률이 50% 이상이면 올린다": choose((_, up) =>
      win(up) >= 50 ? "raise" : "keep",
    ),
    "이길 확률이 줄면 그대로 두고, 아니면 올린다": choose((now, up) =>
      win(up) < win(now) ? "keep" : "raise",
    ),
    "확률을 보지 않고 돈만 더해 높은 쪽": higher(plainSum),
    "가장 그럴듯한 장수에서 더 버는 쪽": higher(likely),
    "가장 작은 값": rank(() => 0),
    "둘째로 작은 값": rank(() => 1),
    "가운데 값": rank((n) => Math.floor((n - 1) / 2)),
    "가운데 값(넷이면 큰 쪽)": rank((n) => Math.ceil((n - 1) / 2)),
    "둘째로 큰 값": rank((n) => n - 2),
    "가장 큰 값": rank((n) => n - 1),
    "부호만 다른 짝이 있으면 그 가운데 하나": (q) => {
      if (q.data.asked !== "value") return null;
      const n = numbers(q);
      const pair = q.step.options.filter((_, i) => {
        const v = n[i] as number;
        return v !== 0 && n.includes(-v);
      });
      return pair.length > 0 ? pair : [...q.step.options];
    },
  };
  const GROUPS = Object.entries(BID_PROBLEMS).map(
    ([name, list]) =>
      [name, QUIZZES.filter((q) => list.includes(q.data))] as const,
  );

  it.each(Object.entries(TRICKS))(
    "「%s」는 쓸 수 있는 문제 전부에서도 묶음마다도 3분의 1 넘게 틀린다",
    (_n, trick) => {
      const score = (qs: readonly Quiz[]) => {
        const used = qs.flatMap((q) => {
          const chosen = trick(q);
          if (chosen === null) return [];
          return [chosen.includes(right(q)) ? 1 / chosen.length : 0];
        });
        return {
          hits: used.reduce<number>((a, b) => a + b, 0),
          total: used.length,
        };
      };
      const all = score(QUIZZES);
      expect(all.total).toBeGreaterThan(0);
      expect(guessMissesEnough(all.hits, all.total), `${all.hits}`).toBe(true);
      for (const [group, own] of GROUPS) {
        const { hits, total } = score(own);
        if (total >= 2)
          expect(guessMissesEnough(hits, total), `${group} ${hits}`).toBe(true);
      }
    },
  );

  it("문제의 판과 답은 바로 앞 설명의 예와 다르다", () => {
    const examples = Object.values(BID_EXAMPLES).flat() as Plan[];
    const seen = new Set(examples.map((p) => JSON.stringify(p.outcomes)));
    for (const q of QUIZZES) {
      expect(right(q)).not.toBe("72");
      if (isBetter(q) || q.data.asked === "value")
        for (const p of q.data.plans)
          expect(seen.has(JSON.stringify(p.outcomes)), q.name).toBe(false);
    }
  });
});

describe("글과 표", () => {
  it("표의 돈은 모두 엔진 값이고, 물음표는 셈해야 할 공약에만 있다", () => {
    const goalAt = (column: string, plans: readonly Plan[]) =>
      plans.find((p) => plainGoal(p.goal) === column);
    const known = [
      ...QUIZZES.map((q) => q.data.plans as readonly Plan[]),
      ...Object.values(BID_EXAMPLES),
    ];
    const count = { money: 0, hidden: 0 };
    for (const step of STEPS) {
      if (step.kind === "mission" || !step.table) continue;
      const { columns, rows } = step.table;
      const own = BID_STEP_DATA.get(step);
      const plans =
        own?.plans ??
        known.find((ps) =>
          columns.slice(2).every((c) => {
            const p = goalAt(c, ps);
            return (
              p &&
              rows.map((r) => r[0]).join() ===
                p.outcomes.map((o) => `${o.points}장`).join()
            );
          }),
        ) ??
        [];
      columns.slice(2).forEach((c, i) => {
        const target = goalAt(c, plans) as Plan;
        expect(rows.map((r) => [r[0], r[1]])).toEqual(
          target.outcomes.map((o) => [`${o.points}장`, `${o.chance}%`]),
        );
        const cells = rows.map((r) => r[i + 2]);
        if (cells[0] === "?") {
          count.hidden++;
          expect(new Set(cells)).toEqual(new Set(["?"]));
          expect(own?.plans[own.given ? 1 : 0]).toBe(target);
          return;
        }
        count.money++;
        expect(cells).toEqual(
          target.outcomes.map((o) =>
            signed(engineMoney(target.goal, o.points, "declarer")),
          ),
        );
      });
    }
    expect(count.money).toBeGreaterThan(0);
    expect(count.hidden).toBeGreaterThan(0);
  });

  it.each(EACH)("%s: 물음이 알려 주는 돈과 기댓값은 엔진 값이다", (_n, q) => {
    const { asked, plans, given, who } = q.data;
    const [now, up] = plans;
    const text = q.step.question.replaceAll("**", "");
    const points = now.outcomes[0]?.points ?? 0;
    const paid = (g: Goal, n: number, w: Who) =>
      `${Math.abs(engineMoney(g, n, w))}`;
    if (asked === "amount")
      expect(text).toContain(
        `${points}장을 가져와서 야당 한 사람이 ${paid(now.goal, points, "foe")}을`,
      );
    if (asked === "growth")
      expect(text).toContain(
        ` ${Number(paid((up as Plan).goal, points, "foe")) - Number(paid(now.goal, points, "foe"))} 늘었어요`,
      );
    if (asked === "value" && q.data.concept === "ev") {
      const [w, l] = now.outcomes;
      expect(text).toContain(
        `주공이 ${paid(now.goal, w?.points ?? 0, who)}을 받고`,
      );
      expect(text).toContain(
        `지면 ${paid(now.goal, l?.points ?? 0, who)}을 내요`,
      );
      expect(text).toContain(`확률은 ${w?.chance}%예요`);
    }
    if (given)
      expect(text).toMatch(
        new RegExp(
          `주공의 기댓값은 ${signed(engineValue(now, who))}(이에요|예요)\\.`,
        ),
      );
  });

  /** 글 속 「a + b − c = d」 셈식이 맞는지. 부호는 −, 곱하기는 × */
  const calculate = (text: string): number =>
    text
      .replace(/\(([^()]+)\)/g, (_, inner: string) => `${calculate(inner)}`)
      .replaceAll("−", "-")
      .split(" + ")
      .flatMap((part) =>
        part
          .split(" - ")
          .map((x, i) => (i === 0 ? 1 : -1) * product(x.split(" × "))),
      )
      .reduce((a, b) => a + b, 0);
  const product = (xs: string[]) => xs.reduce((n, x) => n * Number(x), 1);
  const formulas = (text: string) =>
    [...text.matchAll(/(\(?−?\d+\)?(?: [−+×] \(?\d+\)?)+) = (−?\d+)/g)].map(
      ([whole, left = "", answer]) => ({
        whole,
        left: signed(calculate(left)),
        answer,
      }),
    );

  it("설명과 풀이의 셈식은 모두 맞는다", () => {
    let checked = 0;
    for (const step of STEPS) {
      const text =
        step.kind === "explain"
          ? step.body.join(" ")
          : step.kind === "quiz"
            ? step.explain
            : "";
      for (const f of formulas(spaced(text))) {
        checked++;
        expect(f.left, f.whole).toBe(f.answer);
      }
    }
    expect(checked).toBeGreaterThan(QUIZZES.length / 2);
  });

  /** 「17장이면 (16 − 13) × 2 + (17 − 16) = 7점이에요. 주공 2배로 7 × 2 = 14점이라 140을 받아요」 */
  const WIN_STEPS =
    /(\d+)장이면 \((\d+) − 13\) × 2 \+ \((\d+) − (\d+)\) = (\d+)점이에요\. (.+?)로 (\d+)((?: × 2)+) = (\d+)점이라 (\d+)을 받아요/;
  /** 이기는 칸의 걸음과 나머지 칸의 돈이 엔진 값인지 */
  function expectMoneySteps(text: string, p: Plan, who: Who) {
    const [top, ...rest] = p.outcomes as [
      Plan["outcomes"][number],
      ...Plan["outcomes"][number][],
    ];
    const { score } = p.goal;
    const [
      ,
      points,
      goal,
      got,
      goal2,
      base,
      names = "",
      base2,
      twos = "",
      total,
      money,
    ] = text.match(WIN_STEPS) ?? [];
    expect([points, goal, got, goal2]).toEqual(
      [top.points, score, top.points, score].map(String),
    );
    const paid = engineMoney(p.goal, top.points, who);
    // 2배가 붙지 않은 기본 점수: 같은 공약과 장수를 기루다가 있는 판으로, 런의 2배는 따로 뺀다
    const plain =
      engineMoney({ kiruda: "H", score }, top.points, "foe") /
      (top.points === 20 ? 2 : 1) /
      10;
    expect([base, base2, total, money].map(Number)).toEqual([
      plain,
      plain,
      paid / 10,
      paid,
    ]);
    expect(names.split(", ")).toEqual([
      ...(p.goal.kiruda === "NT" ? ["노기루다 2배"] : []),
      ...(top.points === 20 ? ["런 2배"] : []),
      "주공 2배",
    ]);
    expect(twos.split("× 2").length - 1).toBe(names.split(", ").length);
    for (const o of rest) {
      const m = engineMoney(p.goal, o.points, who);
      expect(text).toContain(
        `${o.points}장이면 ${Math.abs(m)}을 ${m > 0 ? "받" : "내"}`,
      );
    }
  }

  it.each(EACH)("%s: 풀이는 엔진으로 셈한 정답과 돈을 말한다", (_n, q) => {
    const { data, step } = q;
    const text = spaced(step.explain);
    if (!isBetter(q)) {
      expect(text).toMatch(
        new RegExp(`(^|[^\\d−])${right(q)}(이에요|예요| 늘어요)`),
      );
      const [now, up = now] = data.plans;
      const paid = (p: Plan, o: Plan["outcomes"][number], who = data.who) =>
        engineMoney(p.goal, o.points, who);
      const [first, second = first] = now.outcomes as [
        Plan["outcomes"][number],
        Plan["outcomes"][number]?,
      ];
      const foe = (p: Plan) => Math.abs(paid(p, first, "foe"));
      if (data.asked === "amount")
        expect(text).toContain(
          `공약이 ${up.goal.score - now.goal.score}장 높은 만큼 ${foe(now)}보다 ${foe(up) - foe(now)} 많아요`,
        );
      else if (data.asked === "growth" && data.who === "declarer")
        expect(text).toMatch(
          new RegExp(`프렌드가 (받는|내는) 돈은 ${foe(up) - foe(now)} 늘어요`),
        );
      else if (data.concept === "ev")
        for (const o of [first, second]) {
          const money = Math.abs(paid(now, o));
          expect(text).toContain(
            `${money}의 ${o.chance}%는 ${(money * o.chance) / 100}`,
          );
        }
      else if (data.concept === "each")
        expect(text).toContain(
          `이길 확률 ${now.outcomes.reduce((n, o) => n + (paid(now, o) > 0 ? o.chance : 0), 0)}%`,
        );
      else if (data.asked === "value") {
        expectMoneySteps(text, now, data.who);
        const missed = amountOf(data, without(data.concept, data.tells));
        expect(text).toMatch(
          new RegExp(`[^−\\d]${signed(missed)}(으로|로) 낮게 셈해요`),
        );
      }
      return;
    }
    const values = data.plans.map((p) => signed(engineValue(p, data.who)));
    for (const v of values) expect(text).toContain(v);
    const answer = CHOICES[step.answer];
    if (!data.given) {
      expect(text).toContain(
        answer === "same"
          ? `기댓값이 ${values[0]}`
          : `${plainGoal((data.plans[answer === "keep" ? 0 : 1] as Plan).goal)}의 기댓값이 더 높아요`,
      );
      return;
    }
    const up = data.plans[1] as Plan;
    expectMoneySteps(text, up, data.who);
    expect(text).toContain(
      answer === "raise"
        ? `의 ${values[0]}보다 높으니`
        : `의 ${values[0]}보다 낮으니 그대로`,
    );
    // 그 개념을 모르면 나오는 값도 적어 왜 틀리는지 알린다
    const missed = planValues(data, without(data.concept, data.tells))[1];
    expect(text).toMatch(
      new RegExp(
        `[^−\\d]${signed(missed as number)}(으로|로) ${answer === "raise" ? "낮" : "높"}게 셈해요`,
      ),
    );
    // 지금 공약의 돈을 그대로 쓰는 셈이면 그 돈도 적어, 읽는 사람이 틀린 값을 다시 만들 수 있다
    const now = data.plans[0];
    const score = [now.goal.score, up.goal.score] as const;
    const kept = {
      gain: (n: number) => n >= score[1],
      risk: (n: number) => n < score[0],
      tip: (n: number) => n >= score[0] && n < score[1],
    }[data.concept as string];
    if (!kept) return;
    const old = (o: Plan["outcomes"][number]) =>
      engineMoney(now.goal, o.points, data.who);
    const used = up.outcomes.filter((o) => kept(o.points));
    expect(text).toMatch(
      new RegExp(
        `${plainGoal(now.goal)} 때(의|처럼) ${used.map((o) => Math.abs(old(o))).join("[과와] ")}(을|를)? `,
      ),
    );
    const redone = up.outcomes.reduce(
      (n, o) =>
        n +
        o.chance *
          (kept(o.points) ? old(o) : engineMoney(up.goal, o.points, data.who)),
      0,
    );
    expect(redone / 100).toBe(missed);
  });

  it("표의 돈을 구하는 문제는 풀이가 이기는 칸을 점수부터 셈해 보인다", () => {
    const asked = QUIZZES.filter(
      (q) => q.step.table?.rows.some((r) => r.includes("?")) === true,
    );
    expect(asked.length).toBeGreaterThan(0);
    for (const q of asked)
      expect(spaced(q.step.explain), q.name).toMatch(WIN_STEPS);
  });

  const body = (title: string) => {
    const step = STEPS.find((s) => s.kind === "explain" && s.title === title);
    return step?.kind === "explain" ? spaced(step.body.join(" ")) : "";
  };
  const H = (score: number): Goal => ({ kiruda: "H", score });
  const won = (score: number, points: number, who: Who) =>
    `${Math.abs(engineMoney(H(score), points, who))}`;

  it("설명 쪽의 돈과 기댓값은 엔진 값이다", () => {
    const money = body("공약을 올리면 달라지는 돈");
    // 이긴 판 (16 − 13) × 2 + (18 − 16) = 8점, 진 판 16 − 14 = 2점이 화면의 돈으로 몇 배인지
    const coin = Number(won(16, 18, "foe")) / 8;
    expect(Number(won(16, 14, "foe")) / 2).toBe(coin);
    expect(money).toContain(`화면의 돈은 점수의 ${coin}배예요`);
    expect(money).toContain(
      `♥16이면 야당 한 사람이 ${won(16, 18, "foe")}을 내고, ♥17이면 ${won(17, 18, "foe")}을 내요`,
    );
    expect(money).toContain(
      `♥16이면 ${won(16, 14, "foe")}, ♥17이면 ${won(17, 14, "foe")}이에요`,
    );
    const share = body("주공과 프렌드에게 달라지는 돈");
    const more = (who: Who) =>
      Number(won(17, 18, who)) - Number(won(16, 18, who));
    expect(share).toContain(
      `야당 한 사람이 내는 돈이 ${more("foe")} 늘면 프렌드가 받는 돈은 ${more("friend")}, 주공이 받는 돈은 ${more("declarer")} 늘어요. 노프렌드면 주공이 받는 돈이 ${more("alone")} 늘어요`,
    );
    // 120과 40은 ♥15 공약에 17장·13장일 때 주공의 돈이다
    expect([won(15, 17, "declarer"), won(15, 13, "declarer")]).toEqual([
      "120",
      "40",
    ]);
    const tip = body("이기던 판이 지는 판으로");
    const at = (points: number) =>
      engineMoney(H(16), points, "declarer") -
      engineMoney(H(15), points, "declarer");
    expect([at(18), at(13), at(15)]).toEqual([20, -20, -100]);
    const row = (p: Plan): Plan => ({
      ...p,
      outcomes: p.outcomes.slice(0, 1),
    });
    expectMoneySteps(tip, row(BID_EXAMPLES.tip[1]), "declarer");
    expectMoneySteps(
      body("노기루다로 바꾸면"),
      row(BID_EXAMPLES.noKiruda[1]),
      "declarer",
    );
    // 런이면 올려서 더 받는 돈이 20이 아니라서 글에 조건을 붙인다
    expect(at(20)).not.toBe(at(18));
    expect(tip).toContain(`${won(15, 15, "declarer")}을 받지만`);
    expect(tip).toContain(`${won(16, 15, "declarer")}을 내요`);
    const [a, b] = BID_EXAMPLES.tip.map((p) =>
      signed(engineValue(p, "declarer")),
    );
    expect(tip).toContain(`♥15가 ${a}, ♥16이 ${b}`);
    const [c, d] = BID_EXAMPLES.better.map((p) =>
      signed(engineValue(p, "declarer")),
    );
    expect(body("두 공약의 기댓값 견주기")).toMatch(
      new RegExp(`= ${c}, .*= ${d}(이에요|예요)`),
    );
    expect(Number(d)).toBeGreaterThan(Number(c));
    const nt = body("노기루다로 바꾸면");
    const [keep, up] = BID_EXAMPLES.noKiruda.map((p) =>
      engineValue(p, "declarer"),
    ) as [number, number];
    const low = engineValue(BID_EXAMPLES.noKirudaLow[0], "declarer");
    expect(nt).toContain(`기댓값이 ${keep}인 ♥14`);
    expect(nt).toMatch(
      new RegExp(`= ${up}(이에요|예요).*= ${low}(이에요|예요)`),
    );
    expect(low).toBeLessThan(keep);
    expect(up).toBeGreaterThan(keep);
    const run = body("런을 할 것 같으면 20으로 올릴까");
    expect(run).toContain(
      `♥18이면 ${won(18, 20, "declarer")}을, ♥20이면 ${won(20, 20, "declarer")}을`,
    );
    expect(run).toContain(
      `더 받는 돈은 ${Number(won(20, 20, "declarer")) - Number(won(18, 20, "declarer"))}뿐`,
    );
    expect(run).toContain(
      `19장에서 멈추면 차이가 훨씬 커요. ♥18은 ${won(18, 19, "declarer")}을 받고, ♥20은 져서 ${won(20, 19, "declarer")}을`,
    );
  });

  it("설명 글에 그대로 적은 수와 배수도 엔진 값이다", () => {
    const money = body("공약을 올리면 달라지는 돈");
    // 공약 1장에 (공약 − 13) × 2는 2점 늘고 (득점 − 공약)은 1점 준다
    const base = (score: number) => [(score - 13) * 2, 18 - score] as const;
    const [head, tail] = [base(17)[0] - base(16)[0], base(16)[1] - base(17)[1]];
    expect(Number(won(16, 18, "foe"))).toBe((base(16)[0] + base(16)[1]) * 10);
    expect(money).toContain(
      `앞은 ${head}점 늘고 뒤는 ${tail}점 줄어서, 야당 한 사람이 내는 돈이 ${(head - tail) * 10} 늘어요`,
    );
    expect(money).toContain(
      `야당 한 사람이 받는 돈도 ${Number(won(17, 14, "foe")) - Number(won(16, 14, "foe"))} 늘어요`,
    );

    const value = body("한 판에 평균 얼마를 벌까");
    const [, get = "", pay = "", win = ""] =
      value.match(/이기면 (\d+)을 받고 지면 (\d+)을 .*?확률이 (\d+)%/) ?? [];
    const times = ["", "한", "두", "세", "네", "다섯", "여섯", "일곱"];
    const [w, l] = [Number(win) / 10, 10 - Number(win) / 10];
    expect(value).toContain(`${times[w]} 번쯤 이기고 ${times[l]} 번쯤 져요`);
    const [plus, minus] = [(Number(get) * w) / 10, (Number(pay) * l) / 10];
    expect(value).toContain(
      `${get}의 ${w * 10}%는 ${plus}, ${pay}의 ${l * 10}%는 ${minus}라서 ${plus} − ${minus} = ${plus - minus}예요`,
    );
    expect(value).toContain(`이 판에서 ${plus - minus}를 받는다는`);
    expect(value).toContain(`평균이 ${plus - minus}에 가까워져요`);

    const chance = (p: Plan) =>
      p.outcomes
        .filter((o) => engineMoney(p.goal, o.points, "declarer") > 0)
        .reduce((n, o) => n + o.chance, 0);
    const [each] = BID_EXAMPLES.each;
    const paid = each.outcomes.map((o) =>
      engineMoney(each.goal, o.points, "declarer"),
    );
    const first = paid[0] as number;
    expect(body("장수마다 돈이 다를 때")).toContain(
      `이길 확률 ${chance(each)}%를 모아 ${first}에 곱하면 ${(chance(each) * first) / 100}가 나와요. ${each.outcomes[1]?.points}장일 때는 ${paid[1]}을 받으니, 이겼을 때의 몫은 ${each.outcomes
        .slice(0, 2)
        .map((o, i) => (o.chance * (paid[i] as number)) / 100)
        .join(" + ")} = `,
    );

    expect(
      engineMoney(H(16), 18, "friend") / engineMoney(H(16), 18, "declarer"),
    ).toBe(0.5);
    expect(body("두 공약의 기댓값 견주기")).toContain("모두 주공의 절반이에요");

    const tip = body("이기던 판이 지는 판으로");
    const step = (points: number) =>
      Math.abs(
        engineMoney(H(16), points, "declarer") -
          engineMoney(H(15), points, "declarer"),
      );
    expect(tip).toContain(`장수에서는 런이 아니면 ${step(18)}을 더 받고`);
    expect(tip).toContain(`장수에서는 ${step(13)}을 더 내요`);
    expect(tip).toContain(`15장에서는 ${step(15)}이나 손해예요`);
    const flipped = Array.from({ length: 21 }, (_, n) => n).filter(
      (n) =>
        engineMoney(H(15), n, "foe") > 0 && !(engineMoney(H(17), n, "foe") > 0),
    );
    expect(tip).toContain(
      `${flipped.map((n) => `${n}장`).join("과 ")}이 지는 판이 돼요`,
    );

    const nt = body("노기루다로 바꾸면");
    const raise = Array.from({ length: 6 }, (_, n) => n + 1).find((n) =>
      isValidGoalChange(RULES, H(14), { kiruda: "NT", score: 14 + n }),
    );
    // 가장 높은 공약 20에는 덜 올려도 바꿀 수 있다
    const exempt = [14, 15, 16, 17, 18, 19, 20].filter(
      (n) =>
        n + (raise as number) > 20 &&
        isValidGoalChange(RULES, H(n), { kiruda: "NT", score: 20 }),
    );
    expect(nt).toContain(
      `공약을 ${raise}장 이상 올려야 해요. 공약이 ${exempt.join("나 ")}이었다면 20으로 바꿀 수 있어요`,
    );
    expect(nt).toContain(
      `이길 확률이 ${chance(BID_EXAMPLES.noKiruda[0])}%이고`,
    );
    expect(nt).toContain(
      `이길 확률만 ${chance(BID_EXAMPLES.noKirudaLow[0])}%라면`,
    );

    // 같은 공약과 장수에서 런·노기루다가 붙으면 몇 배인지: 기본 점수 (18 − 13) × 2 + 2 = 12점, 주공 240
    expect(body("런을 할 것 같으면 20으로 올릴까")).toContain(
      `다시 2배를 해서 ${engineMoney({ kiruda: "NT", score: 18 }, 20, "declarer") / 240}배`,
    );
  });

  it("기댓값이 더 높은 공약은 주공과 프렌드에게 같다", () => {
    for (const q of QUIZZES.filter(isBetter)) {
      const sign = (who: Who) => {
        const [a = 0, b = 0] = q.data.plans.map((p) => engineValue(p, who));
        return Math.sign(b - a);
      };
      expect(sign("friend"), q.name).toBe(sign("declarer"));
    }
  });

  it("설명·물음·풀이는 해요체 마침표 문장이고, 한 쪽은 다섯 문단까지다", () => {
    const texts = lessonTexts(LESSON ? [LESSON] : []).slice(1);
    expect(toneProblems(texts)).toEqual([]);
    for (const s of STEPS)
      if (s.kind === "explain") expect(s.body.length).toBeLessThanOrEqual(5);
  });
});
