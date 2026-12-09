// 초급 「지원금과 별빛 쌓임」(docs/60-curriculum-galaxy.md 2절 초급).
// 퀴즈 정답이 판정 함수(judge)의 답인지, 그 답이 실제 판(엔진 stepWithDice·step)에서 우주국을 지나며 받은 지원금과
// 같은지, 손으로 센 규칙(docs/48 2-5·2-6, 엔진 코드를 쓰지 않음)과도 같은지, 문제마다 가르치는 개념 하나만 모르는
// 풀이로는 답이 달라지는지, 글 속 숫자가 모두 대상 이름과 묶인 사실이고 다시 세면 같은지 본다.

import {
  cardById,
  type GalaxyState,
  type GameEvent,
  step,
  stepWithDice,
} from "@game/galaxy-engine";
import { describe, expect, it } from "vitest";

import { toneProblems } from "@/study/tone";

import { GALAXY_LESSONS } from "./tutorial";
import {
  amountOf,
  CONCEPT_VARIANT,
  type Concept,
  judge,
  SALARY_EXPLAINS,
  SALARY_LESSON,
  SALARY_PROBLEMS,
  type SalaryFact,
  type SalaryProblem,
  salaryFactText,
} from "./tutorial-salary";
import { sceneState, squareOfStar, TUTORIAL_BOARD } from "./tutorial-scene";

/* ───────────── 손으로 세는 규칙(docs/48 2-5 g5, 2-6 공문 13) ───────────── */

const HAND = { base: 120, free: 300, taper: 200, unit: 10, min: 20 };
/** 지원금: 300 넘는 몫의 5분의 1을 빼고 10 단위로 내림, 적어도 20 */
function handSalary(cash: number): number {
  if (cash <= HAND.free) return HAND.base;
  const cut = Math.floor((cash - HAND.free) / 5);
  return Math.max(HAND.min, Math.floor((HAND.base - cut) / 10) * 10);
}
/** 「관측지 초청」: 절반을 10 단위로 내림 */
const handHalf = (salary: number) => Math.floor(salary / 2 / 10) * 10;
const starValue = (id: string) =>
  TUTORIAL_BOARD.squares[squareOfStar(id)]?.star?.value ?? Number.NaN;

function handAmount(p: SalaryProblem): number {
  const ask = p.ask;
  if (ask.kind === "stash")
    return handSalary(ask.cash - starValue(ask.star)) - handSalary(ask.cash);
  // 「계절 바꾸기」는 다 받고 「궤도 이탈」은 없다
  if (ask.kind === "versus") return handSalary(ask.cash) - 0;
  if (ask.pass === 11) return 0;
  if (ask.pass === 13) return handHalf(handSalary(ask.cash));
  return handSalary(ask.cash);
}

const each = (list: readonly SalaryProblem[]) =>
  list.map((p) => [p.id, p] as const);
const rightValue = (p: SalaryProblem) =>
  judge(p.ask, p.wrong).values[p.quiz.answer];

/* ───────────── 엔진으로 지나 보기 ───────────── */

const salaryPaid = (events: readonly GameEvent[]) =>
  events
    .filter((e) => e.type === "pay" && e.reason === "salary" && e.to === 0)
    .reduce((t, e) => t + (e.type === "pay" ? e.amount : 0), 0);

/** 우주국 두 칸 전(30)에서 1·3으로 굴려 우주국을 지난다 */
function passByDice(state: GalaxyState, cash: number): number {
  const cashes = [...state.cash];
  cashes[0] = cash;
  const positions = [30, ...state.positions.slice(1)];
  const rolled = stepWithDice({ ...state, cash: cashes, positions }, 0, [1, 3]);
  if (!rolled.ok) throw new Error(rolled.error);
  expect(rolled.state.positions[0]).toBe(2);
  return salaryPaid(rolled.events);
}

describe("판정과 셈", () => {
  it("여덟 문제가 「지원금과 별빛 쌓임」 퀴즈로, 실전 뒤 첫 단원이다", () => {
    const ids = GALAXY_LESSONS.map((l) => l.id);
    expect(ids[ids.indexOf("real") + 1]).toBe("salary");
    expect(SALARY_PROBLEMS).toHaveLength(8);
    expect(SALARY_LESSON.steps.filter((s) => s.kind === "quiz")).toEqual(
      SALARY_PROBLEMS.map((p) => p.quiz),
    );
  });

  it.each(each(SALARY_PROBLEMS))(
    "%s: 퀴즈 정답과 보기는 판정 함수(judge)가 낸 것이고, 손으로 센 규칙과 같다",
    (_id, p) => {
      const { answer, values } = judge(p.ask, p.wrong);
      expect(p.quiz.answer).toBe(answer);
      expect(p.quiz.options).toHaveLength(values.length);
      expect(rightValue(p)).toBe(handAmount(p));
      expect(amountOf(p.ask)).toBe(handAmount(p));
    },
  );

  it("손 셈 지원금이 별빛 0~2,000 모두에서 엔진 판정과 같다", () => {
    for (let cash = 0; cash <= 2000; cash += 10)
      expect(amountOf({ kind: "pass", pass: "dice", cash })).toBe(
        handSalary(cash),
      );
  });

  it.each(each(SALARY_PROBLEMS))(
    "%s: 실제 판에서 그 길로 우주국을 지나면 정답만큼 받는다",
    (_id, p) => {
      const state = sceneState(p.scene);
      const ask = p.ask;
      if (ask.kind === "stash") {
        // 세 칸 뒤에서 1·2로 굴려 그 별에 멈추고 사면 별빛이 별 값만큼 준다. 그 별빛과 사지 않은 별빛으로 지나 본다
        const sq = squareOfStar(ask.star);
        const positions = [sq - 3, ...state.positions.slice(1)];
        const rolled = stepWithDice({ ...state, positions }, 0, [1, 2]);
        if (!rolled.ok) throw new Error(rolled.error);
        expect(rolled.state.positions[0]).toBe(sq);
        const bought = step(rolled.state, 0, { type: "buy" });
        if (!bought.ok) throw new Error(bought.error);
        const after = bought.state.cash[0] ?? 0;
        expect(after).toBe(ask.cash - starValue(ask.star));
        expect(passByDice(state, after) - passByDice(state, ask.cash)).toBe(
          rightValue(p),
        );
        return;
      }
      if (ask.kind === "pass" && ask.pass === "dice") {
        expect(passByDice(state, ask.cash)).toBe(rightValue(p));
        return;
      }
      // 여름 변 공문 칸(28) 세 칸 뒤에서 1·2로 굴려 공문 칸에 멈추고, 더미에 그 공문 하나만 둔다
      const byCard = (card: number) => {
        const carded = sceneState(p.scene, { deck: [card] });
        const positions = [25, ...carded.positions.slice(1)];
        const rolled = stepWithDice({ ...carded, positions }, 0, [1, 2]);
        if (!rolled.ok) throw new Error(rolled.error);
        const moved = rolled.events.filter(
          (e) => e.type === "moved" && e.seat === 0 && e.via === "card",
        );
        expect(moved).toHaveLength(1);
        return salaryPaid(rolled.events);
      };
      if (ask.kind === "versus")
        expect(byCard(14) - byCard(11)).toBe(rightValue(p));
      else if (ask.pass !== "dice")
        expect(byCard(ask.pass)).toBe(rightValue(p));
    },
  );
});

/* ───────────── 개념이 있어야 풀린다 ───────────── */

describe("문제가 가르치는 개념 때문에 풀린다", () => {
  it.each(each(SALARY_PROBLEMS))(
    "%s: 그 개념만 모르는 풀이로는 정답이 나오지 않고, 그 풀이가 고를 값이 틀린 보기로 있다",
    (_id, p) => {
      const variant = CONCEPT_VARIANT[p.concept];
      const right = judge(p.ask, p.wrong);
      const wrongValue = amountOf(p.ask, variant);
      expect(wrongValue).not.toBe(right.values[right.answer]);
      expect(right.values).toContain(wrongValue);
    },
  );

  it("가르치는 개념 여덟을 모두 문제로 묻는다", () => {
    expect([...new Set(SALARY_PROBLEMS.map((p) => p.concept))].sort()).toEqual(
      (Object.keys(CONCEPT_VARIANT) as Concept[]).slice().sort(),
    );
  });

  it("단원의 중심 개념(별빛이 많으면 덜 받음)을 모르는 풀이는 문제의 절반 넘게 틀린다", () => {
    const misses = SALARY_PROBLEMS.filter(
      (p) => amountOf(p.ask, "noTaper") !== rightValue(p),
    ).length;
    expect(misses * 2).toBeGreaterThan(SALARY_PROBLEMS.length);
  });

  it("정답 보기 자리가 한쪽으로 쏠리지 않는다(어느 자리도 절반을 넘지 않는다)", () => {
    const counts = [0, 1, 2].map(
      (i) => SALARY_PROBLEMS.filter((p) => p.quiz.answer === i).length,
    );
    for (const c of counts)
      expect(c * 2).toBeLessThanOrEqual(SALARY_PROBLEMS.length);
  });

  /** 어림짐작: 값을 셈하지 않고 고르는 법 */
  const SHORTCUTS: Record<string, (p: SalaryProblem) => number> = {
    "늘 가장 큰 보기": (p) => p.quiz.options.length - 1,
    "늘 가장 작은 보기": () => 0,
    "늘 기본 지원금 ✦120": (p) =>
      judge(p.ask, p.wrong).values.indexOf(p.ask.kind === "stash" ? 0 : 120),
  };
  it.each(Object.keys(SHORTCUTS))(
    "어림짐작 「%s」은 문제를 3분의 1 넘게 틀린다",
    (name) => {
      const pick = SHORTCUTS[name] as (p: SalaryProblem) => number;
      const misses = SALARY_PROBLEMS.filter(
        (p) => pick(p) !== p.quiz.answer,
      ).length;
      expect(misses * 3).toBeGreaterThan(SALARY_PROBLEMS.length);
    },
  );
});

describe("보기는 서로 20% 넘게 다르다", () => {
  it.each(each(SALARY_PROBLEMS))("%s", (_id, p) => {
    const { values } = judge(p.ask, p.wrong);
    for (let i = 1; i < values.length; i++) {
      const a = values[i - 1] ?? 0;
      const b = values[i] ?? 0;
      expect(b - a, `${a}·${b}`).toBeGreaterThan(
        0.2 * Math.max(Math.abs(a), Math.abs(b)),
      );
    }
  });
});

/* ───────────── 글 속 숫자 ───────────── */

/** 사실의 값을 손 셈으로 다시 센다. 지원금 셈은 바로 앞에 나온 별빛(별빛·넘는 몫 사실)으로 한다 */
function recount(facts: readonly SalaryFact[]): number[][] {
  let cash = Number.NaN;
  let over = Number.NaN;
  let cut = Number.NaN;
  return facts.map((fact) => {
    const [a = 0] = fact.values;
    switch (fact.kind) {
      case "cash":
        cash = a;
        return [a];
      case "base":
        return [HAND.base];
      case "free":
        return [HAND.free];
      case "taper":
        return [HAND.taper];
      case "unit":
        return [HAND.unit];
      case "min":
        return [HAND.min];
      case "over":
        cash = a;
        over = a - HAND.free;
        return [a, HAND.free, over];
      case "cut":
        cut = Math.floor(over / 5);
        return [over, HAND.taper, cut];
      case "raw":
        return [HAND.base, cut, HAND.base - cut];
      case "short":
        return [HAND.base, cut, HAND.min];
      case "salary":
        return [handSalary(cash)];
      case "half":
        return [handSalary(cash), handHalf(handSalary(cash)), HAND.unit];
      case "price":
        return [starValue(fact.target)];
      case "spent": {
        // 산 별 값은 질문에 보인 별 값(price 사실)과 같아야 한다
        const price =
          facts.find((x) => x.kind === "price")?.values[0] ?? Number.NaN;
        cash = a - price;
        return [a, price, cash];
      }
      default:
        // 「더 받는 값」은 문제의 손 셈(handAmount)으로 따로 본다
        return [Number.NaN];
    }
  });
}

function factProblems(facts: readonly SalaryFact[], p: SalaryProblem | null) {
  const again = recount(facts);
  const problems: string[] = [];
  facts.forEach((fact, i) => {
    const values =
      (fact.kind === "more" || fact.kind === "gap") && p
        ? [handAmount(p)]
        : (again[i] ?? []);
    const text = salaryFactText(fact.kind, fact.target, values);
    if (text !== fact.text)
      problems.push(`${fact.kind}: 「${fact.text}」 ≠ 「${text}」`);
  });
  return problems;
}

/** 사실 조각을 모두 지운 뒤 남은 숫자 */
function strayNumbers(texts: readonly string[], facts: readonly SalaryFact[]) {
  const pieces = [...new Set(facts.map((f) => f.text))].sort(
    (a, b) => b.length - a.length,
  );
  return texts.flatMap((t) => {
    let rest = t;
    for (const piece of pieces) rest = rest.split(piece).join("");
    return rest.match(/\d[\d.,]*/g) ?? [];
  });
}

describe("글 속 숫자는 대상 이름과 묶인 사실이다", () => {
  it.each(each(SALARY_PROBLEMS))(
    "%s: 사실마다 값을 손으로 다시 세면 같은 글 조각이 나온다",
    (_id, p) => {
      expect(factProblems(p.facts, p)).toEqual([]);
    },
  );

  it.each(each(SALARY_PROBLEMS))(
    "%s: 질문·해설에 사실 밖 숫자가 없다(보기는 판정 값)",
    (_id, p) => {
      expect(strayNumbers([p.quiz.question, p.quiz.explain], p.facts)).toEqual(
        [],
      );
    },
  );

  it.each(SALARY_EXPLAINS.map((e) => [e.step.title, e] as const))(
    "설명 「%s」: 숫자는 모두 사실이고 다시 세면 같다",
    (_title, e) => {
      expect(factProblems(e.facts, null)).toEqual([]);
      expect(strayNumbers(e.step.body, e.facts)).toEqual([]);
    },
  );

  it("두 사실의 값을 맞바꾸면 다시 센 값과 달라 잡힌다", () => {
    const p = SALARY_PROBLEMS.find((x) => x.id === "taper") as SalaryProblem;
    const i = p.facts.findIndex((f) => f.kind === "cut");
    const j = p.facts.findIndex((f) => f.kind === "raw");
    const swapped = p.facts.map((f, k) => {
      const other = k === i ? p.facts[j] : k === j ? p.facts[i] : f;
      const values = other?.values ?? f.values;
      return { ...f, values, text: salaryFactText(f.kind, f.target, values) };
    });
    expect(factProblems(swapped, p).length).toBeGreaterThanOrEqual(2);
  });

  it("글에 손으로 적은 숫자를 잡는다", () => {
    const p = SALARY_PROBLEMS.find((x) => x.id === "under") as SalaryProblem;
    expect(
      strayNumbers([`${p.quiz.explain} 다음에는 ✦90을 받아요.`], p.facts),
    ).toEqual(["90"]);
  });
});

describe("배우는 사람이 글에 보인 값으로 셈해도 같은 답이 나온다", () => {
  /** 질문의 별빛(과 별 값)만으로 손 셈한 값 */
  function fromShown(p: SalaryProblem): number {
    const cash = p.facts.find((f) => f.kind === "cash")?.values[0] ?? 0;
    const price = p.facts.find((f) => f.kind === "price")?.values[0] ?? 0;
    if (p.ask.kind === "stash")
      return handSalary(cash - price) - handSalary(cash);
    if (p.ask.kind === "versus") return handSalary(cash);
    if (p.ask.pass === 11) return 0;
    if (p.ask.pass === 13) return handHalf(handSalary(cash));
    return handSalary(cash);
  }

  it.each(each(SALARY_PROBLEMS))("%s", (_id, p) => {
    expect(fromShown(p)).toBe(rightValue(p));
    // 해설의 걸음(넘는 몫 → 덜 받는 값 → 뺀 값)도 보인 숫자끼리 이어진다
    const over = p.facts.filter((f) => f.kind === "over");
    const cut = p.facts.filter((f) => f.kind === "cut");
    over.forEach((o, i) => {
      expect(cut[i]?.values[0]).toBe(o.values[2]);
    });
  });
});

/* ───────────── 단원 하나만 보고 풀기 ───────────── */

const explainText = SALARY_EXPLAINS.flatMap((e) => e.step.body).join("\n");

const CONCEPT_RULE: Record<Concept, RegExp> = {
  free: /별빛이 ✦300보다 많으면 넘는 몫의 20%만큼 덜 받아요/,
  taper: /넘는 몫의 20%만큼 덜 받아요/,
  floor: /덜고 남은 값은 10 단위로 내려 일의 자리를 버려요/,
  min: /별빛이 아무리 많아도 ✦20은 받아요/,
  inviteHalf:
    /「관측지 초청」은 관측지로 보내요. 이때 우주국을 지나면, 그때 받을 지원금의 절반을 10 단위로 내려/,
  cardFull: /「계절 바꾸기」.*이 둘로 앞으로 가며 우주국을 지나면 다 받아요/,
  orbitNone: /「궤도 이탈」은 .*우주국을 지나도 지원금이 없어요/,
  stash: /별빛을 쓰지 않고 쥐고만 있으면 지원금이 줄고/,
};

describe("단원 하나만 보고도 풀 수 있다(단원은 아무 차례로 시작한다)", () => {
  it.each(Object.entries(CONCEPT_RULE))(
    "개념 %s: 그 규칙이 이 단원 설명 글에 있다",
    (_concept, rule) => {
      expect(explainText).toMatch(rule);
    },
  );

  it.each(each(SALARY_PROBLEMS))(
    "%s: 질문이 말한 자리·공문이 판 그림과 같다",
    (_id, p) => {
      const state = sceneState(p.scene);
      const at = state.positions[0] ?? -1;
      const ask = p.ask;
      if (ask.kind === "stash") {
        expect(p.quiz.question).toContain("멈췄어요");
        expect(at).toBe(squareOfStar(ask.star));
        expect(state.owners[at]).toBe(-1);
      } else if (ask.kind === "versus") {
        // 두 공문을 견주니 공문 종이는 보이지 않는다
        expect(TUTORIAL_BOARD.squares[at]?.kind).toBe("notice");
        expect(p.scene.card).toBeUndefined();
      } else if (ask.pass === "dice") {
        // 「N칸 앞」은 내 우주선에서 앞으로 N칸(주사위 합 단원)이라, 우주국까지 두 칸 남은 자리는 「두 칸 전」이다
        expect(p.quiz.question).toContain("우주국 두 칸 전");
        expect((32 - at) % 32).toBe(2);
      } else {
        expect(TUTORIAL_BOARD.squares[at]?.kind).toBe("notice");
        expect(p.scene.card).toBe(ask.pass);
      }
      expect(state.cash[0]).toBe(ask.cash);
    },
  );

  it.each(each(SALARY_PROBLEMS))(
    "%s: 그림에 보이는 공문 글에 정답 값이나 정답 낱말이 그대로 들어 있지 않다",
    (_id, p) => {
      const card = p.scene.card;
      if (card === undefined) return;
      const text = cardById(card).text;
      const answer = p.quiz.options[p.quiz.answer] ?? "";
      expect(text).not.toContain(answer);
      expect(text).not.toContain(answer.replace(/[^\d]/g, "") || "\u0000");
      // 지원금이 없는지(0)를 묻는 문제라면 「없습니다」가 답을 알려 준다
      if (rightValue(p) === 0) expect(text).not.toMatch(/지원금은 없/);
    },
  );

  it("공문 글 검사는 답을 알려 주는 글을 잡는다(궤도 이탈 글과 ✦0)", () => {
    expect(cardById(11).text).toMatch(/지원금은 없/);
  });
});

describe("글 말투", () => {
  it("설명·질문·해설은 해요체 마침표 문장이다", () => {
    expect(
      toneProblems([
        ...SALARY_EXPLAINS.flatMap((e) => e.step.body),
        ...SALARY_PROBLEMS.flatMap((p) => [p.quiz.question, p.quiz.explain]),
      ]),
    ).toEqual([]);
  });
});
