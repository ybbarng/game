// 중급 「무엇을 살까」·「언제 올릴까」(docs/60-curriculum-galaxy.md 3절 차례 2).
// 퀴즈 정답이 판정 함수(judge)의 답인지, 그 셈이 엔진 규칙(자산 assetsOf, 정거장 올리기 step)과 손으로 센 이용료 기댓값에 맞는지,
// 셈으로 답이 하나로 갈리는지(20% 넘게), 이름 붙인 개념을 모르면 답이 달라지고 어림짐작으로는 풀리지 않는지,
// 글 속 숫자가 모두 대상 이름과 묶인 사실(Fact)이고 사실마다 값을 따로 다시 세면 같은지 본다.

import { landingRate } from "@game/galaxy-ai";
import {
  assetsOf,
  BOARD_SIZE,
  NUMBERS,
  rentOf,
  step,
  stepWithDice,
} from "@game/galaxy-engine";
import { describe, expect, it } from "vitest";

import { toneProblems } from "@/study/tone";

import { GALAXY_LESSONS } from "./tutorial";
import {
  type BoardScene,
  boardStar,
  sceneFacts,
  sceneState,
  squareOfStar,
  TUTORIAL_BOARD,
} from "./tutorial-scene";
import {
  type Act,
  type Ask,
  CONCEPT_VARIANT,
  clearness,
  type Fact,
  factText,
  judge,
  outlookOf,
  type RuleName,
  SIGN_OPTIONS,
  type StrategyProblem,
  strategyExplains,
  strategyProblems,
  strategyRate,
  targetName,
} from "./tutorial-strategy";

const STRATEGY_EXPLAINS = strategyExplains();
const STRATEGY_PROBLEMS = strategyProblems();
const STRATEGY_RATE = strategyRate();

/* ───────────── 손으로 세는 규칙(엔진 셈 코드를 쓰지 않는다, docs/48 2-2·2-10) ───────────── */

/** 넷이서 기본 판: 한 사람이 20차례, 상대 셋 */
const HAND_LIMIT = 20;
const HAND_OPPONENTS = 3;
const handRemaining = (round: number) => HAND_LIMIT - round + 1;
const handTurns = (round: number) => HAND_OPPONENTS * handRemaining(round);

const HAND_RENT = {
  single: 0.2,
  pair: 0.3,
  complete: 0.4,
  2: 0.9,
  3: 1.6,
  4: 2.4,
} as const;
const HAND_RULE: Record<RuleName, number> = {
  starAsset: 800,
  single: 200,
  pair: 300,
  completeShare: 400,
  complete: 400,
  level2: 900,
  level3: 1600,
  grand: 2400,
  sellBack: 500,
  revisitBuild: 500,
  takeover: 1500,
};
/** 10 단위 반올림(5는 올림) */
const roundTen = (x: number) =>
  Math.floor(Math.round(x * 1000) / 10000 + 0.5) * 10;

const starOn = (sq: number) => {
  const s = TUTORIAL_BOARD.squares[sq]?.star;
  if (!s) throw new Error(`별 칸이 아니다: ${sq}`);
  return s;
};
const groupOf = (sq: number) => TUTORIAL_BOARD.groups[starOn(sq).group];

interface HandStar {
  owner: number;
  level: number;
}
type HandBoard = Map<number, HandStar>;

function handBoard(scene: BoardScene, act?: Act): HandBoard {
  const board: HandBoard = new Map(
    (scene.stars ?? []).map((s) => [
      s.square,
      { owner: s.owner, level: s.level ?? 1 },
    ]),
  );
  if (act?.type === "buy")
    board.set(squareOfStar(act.star), { owner: 0, level: 1 });
  if (act?.type === "raise") {
    const sq = squareOfStar(act.star);
    const old = board.get(sq);
    if (!old) throw new Error("가진 별이 아니다");
    board.set(sq, { ...old, level: old.level + 1 });
  }
  return board;
}

/** 손으로 센 이용료 배수(제철·달 없음) */
function handRate(board: HandBoard, sq: number): number {
  const s = board.get(sq);
  if (!s) return 0;
  if (s.level > 1) return HAND_RENT[s.level as 2 | 3 | 4];
  const group = groupOf(sq)?.squares ?? [];
  const owned = group.filter((x) => board.get(x)?.owner === s.owner).length;
  return owned === group.length
    ? HAND_RENT.complete
    : owned === 2
      ? HAND_RENT.pair
      : HAND_RENT.single;
}

/** 손으로 센 이용료 */
function handRent(board: HandBoard, sq: number): number {
  if (!board.get(sq)) return 0;
  return Math.max(10, roundTen(starOn(sq).value * handRate(board, sq)));
}

/** 배수 → 천분율(글의 %와 견준다) */
const permille = (rate: number) => Math.round(rate * 1000);

/** 행동으로 바뀌는 내 별 이용료(칸, 전, 뒤) */
function handChanges(scene: BoardScene, act: Act) {
  const before = handBoard(scene);
  const after = handBoard(scene, act);
  const out: { square: number; from: number; to: number }[] = [];
  for (const [sq, s] of after) {
    if (s.owner !== 0) continue;
    const from = before.get(sq)?.owner === 0 ? handRent(before, sq) : 0;
    const to = handRent(after, sq);
    if (from !== to) out.push({ square: sq, from, to });
  }
  return out.sort((a, b) => a.square - b.square);
}

/** 손으로 센 행동 셈: 바뀌는 자산(줄어든 자산 + 완성 덤), 받을 이용료 */
function handOutlook(scene: BoardScene, act: Act) {
  if (act.type === "none") return { assets: 0, income: 0, perTurn: 0 };
  const sq = squareOfStar(act.star);
  const group = groupOf(sq);
  let assets: number;
  if (act.type === "buy") {
    assets = -starOn(sq).value * (1 - HAND_RULE.starAsset / 1000);
    const after = handBoard(scene, act);
    if (group?.squares.every((x) => after.get(x)?.owner === 0))
      assets += group.base;
  } else {
    const cost = group?.levelCost ?? 0;
    const paid = act.half ? cost / 2 : cost;
    assets = cost / 2 - paid;
  }
  const perTurn = handChanges(scene, act).reduce(
    (t, c) => t + (c.to - c.from) * (STRATEGY_RATE[c.square] ?? 0),
    0,
  );
  return {
    assets,
    income: perTurn * handTurns(scene.round ?? 1),
    perTurn,
  };
}

const actsOf = (ask: Ask): Act[] =>
  ask.kind === "pick" ? ask.acts : [ask.act];

/* ───────────── 판정 ───────────── */

describe("판정과 셈", () => {
  it("열여덟 문제: 「무엇을 살까」 열, 「언제 올릴까」 여덟이 그 단원 퀴즈로 들어 있다", () => {
    const what = STRATEGY_PROBLEMS.filter((p) => p.lesson === "what");
    const when = STRATEGY_PROBLEMS.filter((p) => p.lesson === "when");
    expect([what.length, when.length]).toEqual([10, 8]);
    for (const [id, list] of [
      ["what", what],
      ["when", when],
    ] as const) {
      const lesson = GALAXY_LESSONS.find((l) => l.id === id);
      const quizzes = lesson?.steps.filter((s) => s.kind === "quiz") ?? [];
      expect(quizzes).toEqual(list.map((p) => p.quiz));
    }
  });

  it.each(STRATEGY_PROBLEMS.map((p) => [p.id, p] as const))(
    "%s: 퀴즈 정답과 보기는 판정 함수(judge)가 낸 것이다",
    (_id, p) => {
      const { answer, values } = judge(p.scene, p.ask);
      expect(p.quiz.answer).toBe(answer);
      if (p.ask.kind === "sign") expect(p.quiz.options).toEqual(SIGN_OPTIONS);
      if (p.ask.kind === "pick")
        expect(p.quiz.options).toHaveLength(values.length);
      if (p.ask.kind === "income")
        expect(p.quiz.options).toEqual(values.map((v) => `✦${v}`));
      if (p.ask.kind === "breakEven")
        expect(p.quiz.options).toEqual(values.map((v) => `약 ${v}번`));
    },
  );

  it.each(STRATEGY_PROBLEMS.map((p) => [p.id, p] as const))(
    "%s: 기대 자산 셈이 손으로 센 자산 변화·이용료 기댓값과 같다",
    (_id, p) => {
      for (const act of actsOf(p.ask)) {
        const o = outlookOf(p.scene, act);
        const hand = handOutlook(p.scene, act);
        expect(o.assets).toBeCloseTo(hand.assets, 9);
        expect(o.income).toBeCloseTo(hand.income, 9);
        expect(o.net).toBeCloseTo(hand.assets + hand.income, 9);
      }
    },
  );

  it.each(
    STRATEGY_PROBLEMS.filter((p) =>
      actsOf(p.ask).some((a) => a.type !== "none"),
    ).map((p) => [p.id, p] as const),
  )("%s: 실제 판에서 그 행동을 하면 자산이 셈만큼 바뀐다", (_id, p) => {
    for (const act of actsOf(p.ask)) {
      if (act.type === "none") continue;
      const sq = squareOfStar(act.star);
      let state = sceneState(p.scene);
      if (act.type === "raise" && act.half)
        // 다시 멈춘 차례(엔진이 반값을 주는 상태): 그 별자리 별에 멈춘 차례로 둔다
        state = {
          ...state,
          turn: { ...state.turn, revisit: starOn(sq).group },
        };
      if (act.type === "buy") {
        // 세 칸 뒤에서 1·2로 굴려 그 별에 멈추고(우주국을 지나면 지원금을 받으니 멈춘 뒤 자산과 견준다) 엔진으로 산다
        const start = (sq - 3 + BOARD_SIZE) % BOARD_SIZE;
        const positions = [start, ...(state.positions.slice(1) ?? [])];
        const rolled = stepWithDice({ ...state, positions }, 0, [1, 2]);
        if (!rolled.ok) throw new Error(rolled.error);
        expect(rolled.state.positions[0]).toBe(sq);
        state = rolled.state;
      }
      const before = assetsOf(state, 0);
      const after = step(
        state,
        0,
        act.type === "raise" ? { type: "build", square: sq } : { type: "buy" },
      );
      if (!after.ok) throw new Error(after.error);
      expect(after.state.owners[sq]).toBe(0);
      expect(assetsOf(after.state, 0) - before).toBe(
        outlookOf(p.scene, act).assets,
      );
    }
  });
});

/* ───────────── 하나로 갈리나 ───────────── */

/** 답이 셈으로 하나로 갈리지 않으면 그 까닭(docs/60 0절: 20% 넘게) */
function closeCalls(scene: BoardScene, ask: Ask): string[] {
  const problems: string[] = [];
  const { answer, values } = judge(scene, ask);
  if (ask.kind === "sign") {
    const c = clearness(outlookOf(scene, ask.act));
    if (c <= 0.2) problems.push(`득실 차이 ${c.toFixed(2)}`);
  }
  if (ask.kind === "pick") {
    const best = values[answer] ?? 0;
    const act = ask.acts[answer];
    if (act && act.type !== "none") {
      const c = clearness(outlookOf(scene, act));
      if (c <= 0.2) problems.push(`정답 득실 차이 ${c.toFixed(2)}`);
    }
    const second = Math.max(...values.filter((_, i) => i !== answer));
    const gap = (best - second) / Math.max(Math.abs(best), Math.abs(second));
    if (gap <= 0.2) problems.push(`다음 보기와 차이 ${gap.toFixed(2)}`);
  }
  if (ask.kind === "income" || ask.kind === "breakEven")
    for (let i = 1; i < values.length; i++) {
      const a = values[i - 1] ?? 0;
      const b = values[i] ?? 0;
      if (b - a <= 0.2 * b) problems.push(`보기 ${a}·${b} 차이`);
    }
  return problems;
}

describe("셈으로 답이 하나로 갈린다", () => {
  it.each(STRATEGY_PROBLEMS.map((p) => [p.id, p] as const))(
    "%s: 견주는 값이 20% 넘게 다르다",
    (_id, p) => {
      expect(closeCalls(p.scene, p.ask)).toEqual([]);
    },
  );

  it("갈리지 않는 장면을 잡는다(12차례째 외톨이 레굴루스, 차이 15%)", () => {
    const scene: BoardScene = {
      kind: "board",
      players: 4,
      round: 12,
      cash: [800, 800, 800, 800],
    };
    expect(
      closeCalls(scene, {
        kind: "sign",
        act: { type: "buy", star: "Regulus" },
      }),
    ).toEqual(["득실 차이 0.15"]);
  });
});

/* ───────────── 개념이 있어야 풀린다 ───────────── */

/** 어림짐작: 개념 없이 고르는 법(보기 차례를 낸다) */
type Shortcut = (p: StrategyProblem) => number;
const isDecision = (p: StrategyProblem) =>
  p.ask.kind === "sign" || p.ask.kind === "pick";
const priceOf = (a: Act) => (a.type === "none" ? 0 : boardStar(a.star).value);
function choose(
  p: StrategyProblem,
  pickAct: (acts: Act[]) => Act,
  sign: boolean,
) {
  if (p.ask.kind === "pick") return p.ask.acts.indexOf(pickAct(p.ask.acts));
  return sign ? 0 : 1;
}
const real = (acts: Act[]) => acts.filter((a) => a.type !== "none");
const noneOf = (acts: Act[]) => acts.find((a) => a.type === "none") as Act;
/** 행동하는 별의 별자리에 다른 별(누구 것이든)이 있나, 올리기면 늘 그렇다 */
const touchesGroup = (p: StrategyProblem, a: Act) => {
  if (a.type === "none") return false;
  if (a.type === "raise") return true;
  const sq = squareOfStar(a.star);
  const group = groupOf(sq)?.squares ?? [];
  return (p.scene.stars ?? []).some(
    (s) => s.square !== sq && group.includes(s.square),
  );
};

const SHORTCUTS: Record<string, Shortcut> = {
  "늘 한다(값이 큰 것)": (p) =>
    choose(
      p,
      (acts) => real(acts).sort((a, b) => priceOf(b) - priceOf(a))[0] as Act,
      true,
    ),
  "늘 한다(값이 싼 것)": (p) =>
    choose(
      p,
      (acts) => real(acts).sort((a, b) => priceOf(a) - priceOf(b))[0] as Act,
      true,
    ),
  "하지 않는다": (p) => choose(p, noneOf, false),
  "판 앞 절반(10차례째까지)에만 한다": (p) => {
    const early = (p.scene.round ?? 1) <= 10;
    return choose(
      p,
      (acts) =>
        early
          ? (real(acts).sort((a, b) => priceOf(b) - priceOf(a))[0] as Act)
          : noneOf(acts),
      early,
    );
  },
  "같은 별자리에 별이 있으면 한다": (p) =>
    choose(
      p,
      (acts) => real(acts).find((a) => touchesGroup(p, a)) ?? noneOf(acts),
      actsOf(p.ask).some((a) => touchesGroup(p, a)),
    ),
  "반값일 때만 올린다(사기는 한다)": (p) =>
    choose(
      p,
      (acts) =>
        real(acts).find(
          (a) => a.type === "buy" || (a.type === "raise" && a.half),
        ) ?? noneOf(acts),
      actsOf(p.ask).some(
        (a) => a.type === "buy" || (a.type === "raise" && !!a.half),
      ),
    ),
};

describe("이름 붙인 개념을 알아야 풀린다", () => {
  it.each(STRATEGY_PROBLEMS.map((p) => [p.id, p] as const))(
    "%s: 그 개념을 빼고 셈하면 답이 달라진다",
    (_id, p) => {
      const right = judge(p.scene, p.ask);
      const wrong = judge(p.scene, p.ask, CONCEPT_VARIANT[p.concept]);
      // 판단 문제는 고르는 보기가, 금액·차례 문제는 셈한 값이 달라진다
      if (isDecision(p)) expect(wrong.answer).not.toBe(right.answer);
      else
        expect(wrong.values[wrong.answer]).not.toBe(right.values[right.answer]);
    },
  );

  it.each(["what", "when"] as const)(
    "%s: 어림짐작마다 단원의 판단 문제를 3분의 1 이상 틀린다",
    (lesson) => {
      const problems = STRATEGY_PROBLEMS.filter(
        (p) => p.lesson === lesson && isDecision(p),
      );
      const misses = Object.fromEntries(
        Object.entries(SHORTCUTS).map(([name, pick]) => [
          name,
          problems.filter((p) => pick(p) !== p.quiz.answer).length,
        ]),
      );
      for (const [name, n] of Object.entries(misses))
        expect(
          n * 3,
          `${name}: ${JSON.stringify(misses)}`,
        ).toBeGreaterThanOrEqual(problems.length);
    },
  );

  it("단원마다 가르치는 개념을 모두 문제로 묻는다", () => {
    const concepts = (lesson: "what" | "when") =>
      [
        ...new Set(
          STRATEGY_PROBLEMS.filter((p) => p.lesson === lesson).map(
            (p) => p.concept,
          ),
        ),
      ].sort();
    expect(concepts("what")).toEqual(
      ["bonus", "income", "link", "notLinked", "opponents", "remaining"].sort(),
    );
    expect(concepts("when")).toEqual(
      ["half", "income", "kept", "opponents", "remaining", "steps"].sort(),
    );
  });
});

/* ───────────── 글 속 숫자 ───────────── */

/** 사실의 값을 따로 다시 센다(손 셈과 판 자료로) */
function recount(fact: Fact, p: StrategyProblem | null): number[] {
  const round = p?.scene.round ?? 1;
  const act = p
    ? actsOf(p.ask).find((a) => a.type !== "none" && a.star === fact.target)
    : undefined;
  const sq = () => squareOfStar(fact.target);
  switch (fact.kind) {
    case "round":
      return [round];
    case "turns":
      return [HAND_OPPONENTS, handRemaining(round), handTurns(round)];
    case "price":
      return [starOn(sq()).value];
    case "buyDrop":
      return [starOn(sq()).value * (1 - HAND_RULE.starAsset / 1000)];
    case "raiseDrop": {
      const cost = groupOf(sq())?.levelCost ?? 0;
      const half = act?.type === "raise" && act.half;
      return [half ? cost / 2 : cost, cost / 2];
    }
    case "bonus":
      return [
        TUTORIAL_BOARD.groups.find((g) => g.id === fact.target)?.base ?? 0,
      ];
    case "levelCost":
      return [groupOf(sq())?.levelCost ?? 0];
    case "rent":
    case "rentChange": {
      // 이 별을 바꾼 행동(문제의 행동 가운데 이 별 이용료를 바꾸는 것)
      for (const a of actsOf(p?.ask ?? { kind: "pick", acts: [] })) {
        if (a.type === "none") continue;
        const scene = p?.scene as BoardScene;
        const c = handChanges(scene, a).find((x) => x.square === sq());
        if (!c) continue;
        const value = starOn(sq()).value;
        const to = permille(handRate(handBoard(scene, a), sq()));
        return fact.kind === "rent"
          ? [c.to, value, to]
          : [
              c.from,
              value,
              permille(handRate(handBoard(scene), sq())),
              c.to,
              to,
            ];
      }
      return [];
    }
    case "rate":
      return [STRATEGY_RATE[sq()] ?? 0];
    case "buyIncome":
    case "raiseIncome":
      return act ? [handOutlook(p?.scene as BoardScene, act).income] : [];
    case "buyNet":
    case "raiseNet": {
      if (!act) return [];
      const h = handOutlook(p?.scene as BoardScene, act);
      return [h.assets + h.income];
    }
    case "breakEven": {
      const a = act ?? actsOf(p?.ask ?? { kind: "pick", acts: [] })[0];
      if (!a || a.type === "none") return [];
      const scene = p?.scene as BoardScene;
      const h = handOutlook(scene, a);
      const [c] = handChanges(scene, a);
      if (!c) return [];
      return [
        -h.assets / h.perTurn,
        -h.assets,
        c.to - c.from,
        STRATEGY_RATE[c.square] ?? 0,
      ];
    }
    case "rule":
      return [HAND_RULE[fact.target as RuleName]];
    case "rateRange": {
      const stars = TUTORIAL_BOARD.squares.flatMap((s) =>
        s.star ? [STRATEGY_RATE[s.index] ?? 0] : [],
      );
      const mean = stars.reduce((x, y) => x + y, 0) / stars.length;
      return [Math.min(...stars), Math.max(...stars), Math.round(1 / mean)];
    }
    case "length":
      return [HAND_LIMIT];
    case "rounding":
      return [10];
    case "seat": {
      // 문제 장면에서 나 아닌 주인(판 그림 이름이 「컴퓨터 n」)
      const owner = (p?.scene.stars ?? []).find((s) => s.owner !== 0)?.owner;
      return owner === undefined ? [] : [owner];
    }
  }
}

/** 사실이 다시 센 값과 맞지 않으면 그 까닭 */
function factProblems(facts: readonly Fact[], p: StrategyProblem | null) {
  const problems: string[] = [];
  for (const fact of facts) {
    const values = recount(fact, p);
    const text = factText(fact.kind, fact.target, values);
    if (text !== fact.text)
      problems.push(
        `${fact.kind} ${fact.target}: 「${fact.text}」 ≠ 「${text}」`,
      );
    const name = targetName(fact.target);
    if (!fact.text.includes(name))
      problems.push(`${fact.kind} ${fact.target}: 글 조각에 대상 이름이 없다`);
  }
  return problems;
}

/** 사실 조각을 모두 지운 뒤 남은 숫자(정거장 단 이름 「1단」·「2단」·「3단」은 낱말이라 뺀다) */
function strayNumbers(texts: readonly string[], facts: readonly Fact[]) {
  const pieces = [...new Set(facts.map((f) => f.text))].sort(
    (a, b) => b.length - a.length,
  );
  return texts.flatMap((t) => {
    let rest = t;
    for (const piece of pieces) rest = rest.split(piece).join("");
    return rest.replace(/[1-3]단(?!원)/g, "").match(/\d[\d.,]*/g) ?? [];
  });
}

const problemTexts = (p: StrategyProblem) => [
  p.quiz.question,
  p.quiz.explain,
  ...(p.ask.kind === "sign" || p.ask.kind === "pick" ? p.quiz.options : []),
];

describe("글 속 숫자는 대상 이름과 묶인 사실이다", () => {
  it.each(STRATEGY_PROBLEMS.map((p) => [p.id, p] as const))(
    "%s: 사실마다 값을 따로 다시 세면 같은 글 조각이 나온다",
    (_id, p) => {
      expect(factProblems(p.facts, p)).toEqual([]);
    },
  );

  it.each(STRATEGY_PROBLEMS.map((p) => [p.id, p] as const))(
    "%s: 질문·판단 보기·해설에 사실 밖 숫자가 없다",
    (_id, p) => {
      expect(strayNumbers(problemTexts(p), p.facts)).toEqual([]);
    },
  );

  it.each(STRATEGY_EXPLAINS.map((e) => [e.step.title, e] as const))(
    "설명 「%s」: 숫자는 모두 사실이고 다시 세면 같다",
    (_title, e) => {
      expect(factProblems(e.facts, null)).toEqual([]);
      expect(strayNumbers(e.step.body, e.facts)).toEqual([]);
    },
  );

  it("두 사실의 값을 맞바꾸면 다시 센 값과 달라 잡힌다", () => {
    const p = STRATEGY_PROBLEMS.find((x) => x.id === "link") as StrategyProblem;
    const drop = p.facts.findIndex((f) => f.kind === "buyDrop");
    const rent = p.facts.findIndex((f) => f.kind === "rent");
    const swapped = p.facts.map((f, i) => {
      const other = i === drop ? p.facts[rent] : i === rent ? p.facts[drop] : f;
      const values = other?.values ?? f.values;
      return { ...f, values, text: factText(f.kind, f.target, values) };
    });
    expect(factProblems(swapped, p)).toHaveLength(2);
  });

  it("글에 손으로 적은 숫자를 잡는다", () => {
    const p = STRATEGY_PROBLEMS.find((x) => x.id === "link") as StrategyProblem;
    expect(
      strayNumbers([`${p.quiz.explain} 대략 7차례면 돼요.`], p.facts),
    ).toEqual(["7"]);
  });
});

/* ───────────── 배우는 사람이 보인 값으로 다시 셈한다 ───────────── */

/** 해설에 보인 사실 값만으로 받을 이용료·기대 자산·본전 차례를 다시 셈해, 글에 보인 값과 다르면 그 까닭 */
function displayedMismatches(p: StrategyProblem): string[] {
  const out: string[] = [];
  const turns = p.facts.find((f) => f.kind === "turns")?.values[2] ?? 0;
  let perTurn = 0;
  let drop = 0;
  let bonus = 0;
  let shownIncome: number | null = null;
  const rateOf = (target: string) =>
    p.facts.find((f) => f.kind === "rate" && f.target === target)?.values[0] ??
    0;
  for (const f of p.facts) {
    const [a = 0, , , d = 0] = f.values;
    if (f.kind === "buyDrop") {
      drop = a;
      bonus = 0;
      perTurn = 0;
    }
    if (f.kind === "raiseDrop") {
      drop = a - (f.values[1] ?? 0);
      bonus = 0;
      perTurn = 0;
    }
    if (f.kind === "bonus") bonus = a;
    // 질문에 같은 별의 이용료를 먼저 보이고 해설에서 되풀이하면 한 번만 센다
    if (f.kind === "rent") perTurn += a * rateOf(f.target);
    if (f.kind === "rentChange") perTurn += (d - a) * rateOf(f.target);
    if (f.kind === "buyIncome" || f.kind === "raiseIncome") {
      const again = Math.round(perTurn * turns);
      if (again !== Math.round(a))
        out.push(`${f.kind} ${f.target}: 보인 값으로 ${again}, 글은 ${f.text}`);
      shownIncome = Math.round(a);
    }
    if (f.kind === "buyNet" || f.kind === "raiseNet") {
      const again = (shownIncome ?? 0) - drop + bonus;
      if (again !== Math.round(a))
        out.push(`${f.kind} ${f.target}: 보인 값으로 ${again}, 글은 ${f.text}`);
      perTurn = 0;
    }
    if (f.kind === "breakEven") {
      const again = Math.round((f.values[1] ?? 0) / ((f.values[2] ?? 0) * d));
      if (again !== Math.round(a))
        out.push(`본전 차례: 보인 값으로 ${again}, 글은 ${f.text}`);
    }
  }
  return out;
}

/** 이 문제를 푸는 데 드는 규칙 표 값(설명 글에 있어야 한다) */
function neededRules(p: StrategyProblem): RuleName[] {
  const byPermille: Record<number, RuleName> =
    p.lesson === "what"
      ? { 200: "single", 300: "pair", 400: "completeShare" }
      : { 400: "complete", 900: "level2", 1600: "level3", 2400: "grand" };
  const rules = new Set<RuleName>();
  for (const act of actsOf(p.ask)) {
    if (act.type === "buy") rules.add("starAsset");
    if (act.type === "raise") rules.add("sellBack");
    if (act.type === "raise" && act.half) rules.add("revisitBuild");
  }
  for (const f of p.facts) {
    const permilles =
      f.kind === "rent"
        ? [f.values[2]]
        : f.kind === "rentChange"
          ? [f.values[2], f.values[4]]
          : [];
    for (const pm of permilles) {
      const name = byPermille[pm ?? 0];
      if (name) rules.add(name);
    }
  }
  return [...rules].sort();
}

describe("배우는 사람이 보인 값으로 셈해도 같은 답이 나온다", () => {
  it("멈추는 평균은 엔진 칸 밟힘을 글에 보이는 소수 셋째 자리로 반올림한 값이다", () => {
    const exact = landingRate(TUTORIAL_BOARD);
    expect(STRATEGY_RATE).toEqual(exact.map((r) => Number(r.toFixed(3))));
  });

  it.each(STRATEGY_PROBLEMS.map((p) => [p.id, p] as const))(
    "%s: 해설에 보인 숫자로 다시 셈하면 받을 이용료·기대 자산·본전 차례가 글과 같다",
    (_id, p) => {
      expect(displayedMismatches(p)).toEqual([]);
    },
  );

  it("보인 값으로 셈한 결과가 글과 다르면 잡는다(평균을 반올림 전 값으로 셈한 경우)", () => {
    const p = STRATEGY_PROBLEMS.find(
      (x) => x.id === "raise-income",
    ) as StrategyProblem;
    const exact = landingRate(TUTORIAL_BOARD)[squareOfStar("Algieba")] ?? 0;
    const facts = p.facts.map((f) =>
      f.kind === "raiseIncome"
        ? { ...f, values: [50 * exact * handTurns(p.scene.round ?? 1)] }
        : f,
    );
    // 받을 이용료가 어긋나고, 그 값으로 셈한 기대 자산도 어긋난다
    expect(
      displayedMismatches({ ...p, facts }).map((m) => m.split(":")[0]),
    ).toEqual(["raiseIncome Algieba", "raiseNet Algieba"]);
  });

  const rangeOf = (lesson: "what" | "when") => {
    const fact = STRATEGY_EXPLAINS.filter((e) => e.lesson === lesson)
      .flatMap((e) => e.facts)
      .find((f) => f.kind === "rateRange");
    return [fact?.values[0] ?? 0, fact?.values[1] ?? 0];
  };

  it.each(
    STRATEGY_PROBLEMS.filter(
      (p) =>
        isDecision(p) &&
        !factsIn(p.quiz.question, p.facts).some((f) => f.kind === "rate"),
    ).map((p) => [p.id, p] as const),
  )(
    "%s: 질문에 멈추는 평균이 없어도 설명 글의 범위 끝값 어느 쪽으로 셈해도 답이 같다",
    (_id, p) => {
      const right = judge(p.scene, p.ask).answer;
      for (const end of rangeOf(p.lesson)) {
        const flat = STRATEGY_RATE.map(() => end);
        expect(judge(p.scene, p.ask, undefined, flat).answer, `${end}`).toBe(
          right,
        );
      }
    },
  );
});

/** 글에 들어 있는 사실 */
function factsIn(text: string, facts: readonly Fact[]) {
  return facts.filter((f) => text.includes(f.text));
}

describe("단원 하나만 보고도 풀 수 있다(단원은 아무 차례로 시작한다)", () => {
  it.each(["what", "when"] as const)(
    "%s: 설명 글에 판 길이·이번 차례도 센다는 것·멈추는 평균 범위가 있다",
    (lesson) => {
      const explains = STRATEGY_EXPLAINS.filter((e) => e.lesson === lesson);
      const kinds = new Set(
        explains.flatMap((e) => e.facts.map((f) => f.kind)),
      );
      expect([kinds.has("length"), kinds.has("rateRange")]).toEqual([
        true,
        true,
      ]);
      expect(
        explains.some((e) =>
          e.step.body.some((b) => b.includes("이번 차례 포함")),
        ),
      ).toBe(true);
    },
  );

  it.each(STRATEGY_PROBLEMS.map((p) => [p.id, p] as const))(
    "%s: 푸는 데 드는 규칙 표 값이 그 단원 설명 글에 있다",
    (_id, p) => {
      const shown = new Set(
        STRATEGY_EXPLAINS.filter((e) => e.lesson === p.lesson)
          .flatMap((e) => e.facts)
          .filter((f) => f.kind === "rule")
          .map((f) => f.target),
      );
      expect(neededRules(p).filter((r) => !shown.has(r))).toEqual([]);
    },
  );

  it.each(
    STRATEGY_PROBLEMS.filter((p) => p.quiz.question.includes("멈췄어요")).map(
      (p) => [p.id, p] as const,
    ),
  )("%s: 「멈췄어요」라고 한 별에 내 우주선이 있다", (_id, p) => {
    expect(p.at).toBeDefined();
    expect(sceneState(p.scene).positions[0]).toBe(squareOfStar(p.at ?? ""));
  });
});

describe("글 말투", () => {
  it("설명·질문·해설은 해요체 마침표 문장이다(보기는 단추 글이라 뺀다)", () => {
    expect(
      toneProblems([
        ...STRATEGY_EXPLAINS.flatMap((e) => e.step.body),
        ...STRATEGY_PROBLEMS.flatMap((p) => [p.quiz.question, p.quiz.explain]),
      ]),
    ).toEqual([]);
  });
});

/* ───────────── 장면 ───────────── */

describe("장면", () => {
  it.each(STRATEGY_PROBLEMS.map((p) => [p.id, p] as const))(
    "%s: 넷이서 기본 판, 내 차례에 바뀌는 이용료가 엔진 rentOf와 같다",
    (_id, p) => {
      expect(p.scene.players).toBe(4);
      const state = sceneState(p.scene);
      expect(state.rules.players).toBe(4);
      expect(state.turn.seat).toBe(0);
      const facts = sceneFacts(p.scene);
      for (const sq of Array.from({ length: BOARD_SIZE }, (_, i) => i))
        if ((p.scene.stars ?? []).some((s) => s.square === sq))
          expect(rentOf(facts, sq)).toBe(handRent(handBoard(p.scene), sq));
    },
  );

  it("셈은 제철·달을 빼고 하므로, 전략 장면은 제철 하늘을 끈 판이다", () => {
    for (const p of STRATEGY_PROBLEMS) {
      expect(p.scene.sky).toBeUndefined();
      expect(sceneState(p.scene).rules.seasonal).toBe(false);
    }
    expect(NUMBERS.turns.standard[4]).toBe(HAND_LIMIT);
  });
});
