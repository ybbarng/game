// @vitest-environment node
// 윷 배우기 「개와 걸이 가장 많이 나와요」·「남은 던지기로 말 재기」 퀴즈(tutorial-odds.ts)의 숫자와 정답을
// 앱의 실제 던지기 모형(가락마다 배가 위로 올 확률, valueOfSticks)과 엔진 travel·실제 차례 규칙으로
// 모든 경우를 세어 다시 확인한다.
import { pieceDistance } from "@game/yut-ai";
import {
  HOME,
  isBonusThrow,
  type Position,
  STANDARD_RULES,
  type Sticks,
  type ThrowValue,
  throwOdds,
  travel,
  valueOfSticks,
} from "@game/yut-engine";
import { describe, expect, it } from "vitest";

import { toneProblems } from "@/study/tone";

import { YUT_LESSONS } from "./tutorial";
import {
  DISTANCE_EXPLAIN,
  DISTANCE_QUIZZES,
  type Fact,
  type Judge,
  ODDS_EXPLAIN,
  ODDS_QUIZZES,
  type OddsQuiz,
  told,
} from "./tutorial-odds";
import { arrive } from "./tutorial-paths";

const RULES = STANDARD_RULES;
const ALL_QUIZZES = [...ODDS_QUIZZES, ...DISTANCE_QUIZZES];
const EXPLAINS = [ODDS_EXPLAIN, DISTANCE_EXPLAIN];

/* ---------- 던지기: 가락 넷의 앞뒤 모양 16가지를 모두 센다 ---------- */

/** 가락 넷의 앞뒤 모양 16가지(true가 배가 위) */
const PATTERNS: Sticks[] = Array.from({ length: 16 }, (_, n) => [
  (n & 1) !== 0,
  (n & 2) !== 0,
  (n & 4) !== 0,
  (n & 8) !== 0,
]);

/** 가락 하나가 배가 위로 올 확률. 엔진이 결과를 정할 때와 같게 65536분율로 반올림한다(chain.ts `gestureThrow`) */
const flatChance = (flat: 50 | 60) => Math.round((flat / 100) * 65536) / 65536;

/** 결과마다 확률: 모양 16가지의 확률을 결과별로 더한다 */
function throwChances(flat: 50 | 60): Map<ThrowValue, number> {
  const p = flatChance(flat);
  const chances = new Map<ThrowValue, number>();
  for (const sticks of PATTERNS) {
    const chance = sticks.reduce((acc, s) => acc * (s ? p : 1 - p), 1);
    const value = valueOfSticks(sticks, RULES);
    chances.set(value, (chances.get(value) ?? 0) + chance);
  }
  return chances;
}
const CHANCES = { 50: throwChances(50), 60: throwChances(60) };
const chanceOf = (flat: 50 | 60, values: readonly ThrowValue[]) =>
  values.reduce((sum, v) => sum + (CHANCES[flat].get(v) ?? 0), 0);
const waysOf = (flats: number) =>
  PATTERNS.filter((s) => s.filter(Boolean).length === flats).length;
const patternsOf = (value: ThrowValue) =>
  PATTERNS.filter((s) => valueOfSticks(s, RULES) === value).length;

/* ---------- 남은 평균 던지기: 실제 차례 규칙으로 모든 자리를 끝까지 푼다 ---------- */

const VALUES: ThrowValue[] = [1, 2, 3, 4, 5, -1];
const key = (p: Position) => `${p.point}|${p.trail.join(",")}`;
/** 한 차례에 더 던지는 윷·모를 이만큼까지 센다. 그보다 길게 이어질 확률은 1e-7보다 작다 */
const MAX_BONUS = 8;

/** 한 차례에 모이는 결과 묶음(결과마다 개수)과 그 확률, 던진 횟수. 윷·모가 나오면 더 던지고 다른 결과에서 멈춘다 */
function turnBags(): { chance: number; throws: number; bag: number[] }[] {
  const out: { chance: number; throws: number; bag: number[] }[] = [];
  const odds = CHANCES[60];
  const walk = (bag: number[], chance: number, throws: number) => {
    for (const [i, v] of VALUES.entries()) {
      const next = [...bag];
      next[i] = (next[i] as number) + 1;
      const c = chance * (odds.get(v) as number);
      if (!isBonusThrow(v))
        out.push({ chance: c, throws: throws + 1, bag: next });
      else if (throws + 1 < MAX_BONUS + 1) walk(next, c, throws + 1);
    }
  };
  walk([0, 0, 0, 0, 0, 0], 1, 0);
  // 차례만 다르고 모인 결과가 같은 것은 하나로 합친다(쓰는 차례는 나중에 고르므로 던진 차례는 상관없다)
  const merged = new Map<string, (typeof out)[number]>();
  for (const b of out) {
    const k = b.bag.join(",");
    const seen = merged.get(k);
    if (seen) seen.chance += b.chance;
    else merged.set(k, { ...b });
  }
  return [...merged.values()];
}

/**
 * 판에 없는 말에서 닿는 모든 자리(지나온 길까지)의 남은 평균 던지기를 실제 차례 규칙으로 푼다(match.ts settle·legalMoves).
 * 한 차례: 윷·모가 나오는 동안 더 던져 결과를 모은 뒤, 그 말에 쓸 수 있는 결과를 하나씩 골라 쓴다. 쓸 수 있는 결과가
 * 남지 않으면 나머지는 버리고 차례가 끝난다. 말이 나면 남은 결과는 버린다. 고르는 차례는 남은 평균 던지기가 가장 적은 쪽.
 * E(자리) = 한 차례 던진 횟수의 평균 + Σ 묶음 확률 × 그 묶음을 가장 잘 쓴 뒤 자리의 E. 값이 더 바뀌지 않을 때까지 되풀이한다
 */
function solveThrows(): Map<string, number> {
  const start: Position = { point: HOME, trail: [] };
  const states = new Map([[key(start), start]]);
  const queue = [start];
  while (queue.length > 0) {
    const pos = queue.shift() as Position;
    for (const v of VALUES) {
      const moved = travel(pos, v, RULES.landOnHome);
      if (!moved || moved.finished || states.has(key(moved.to))) continue;
      states.set(key(moved.to), moved.to);
      queue.push(moved.to);
    }
  }
  const keys = [...states.keys()];
  const index = new Map(keys.map((k, i) => [k, i]));
  const DONE = -1;
  const CANNOT = -2;
  // 자리 × 결과 → 다음 자리(번호), 남, 쓸 수 없음
  const next = keys.map((k) =>
    VALUES.map((v) => {
      const moved = travel(states.get(k) as Position, v, RULES.landOnHome);
      if (!moved) return CANNOT;
      return moved.finished ? DONE : (index.get(key(moved.to)) as number);
    }),
  );
  const bags = turnBags();
  const mass = bags.reduce((s, b) => s + b.chance, 0);
  let value: number[] = keys.map(() => 0);
  for (let round = 0; round < 1000; round++) {
    const memo = new Map<number, number>();
    /** 이 자리에서 이 묶음을 가장 잘 썼을 때 다음 차례 시작 자리의 값 */
    const best = (at: number, bag: number[]): number => {
      // 결과마다 개수는 9를 넘지 않아(윷·모 합쳐 8개까지) 십진 여섯 자리로 묶음을 적는다
      const k = bag.reduce((code, n) => code * 10 + n, at);
      const hit = memo.get(k);
      if (hit !== undefined) return hit;
      let result = Number.POSITIVE_INFINITY;
      for (let i = 0; i < VALUES.length; i++) {
        if (!bag[i]) continue;
        const to = next[at]?.[i] as number;
        if (to === CANNOT) continue;
        if (to === DONE) {
          result = 0;
          break;
        }
        bag[i] = (bag[i] as number) - 1;
        result = Math.min(result, best(to, bag));
        bag[i] = (bag[i] as number) + 1;
      }
      if (result === Number.POSITIVE_INFINITY) result = value[at] as number;
      memo.set(k, result);
      return result;
    };
    const fresh = keys.map((_, at) => {
      let e = 0;
      for (const b of bags) e += b.chance * (b.throws + best(at, [...b.bag]));
      return e / mass;
    });
    const change = Math.max(
      ...fresh.map((v, i) => Math.abs(v - (value[i] as number))),
    );
    value = fresh;
    if (change < 1e-10) break;
  }
  return new Map(keys.map((k, i) => [k, value[i] as number]));
}

// 셈은 처음 쓰는 시험 안에서 한다(모듈 맨 위에서 셈하면 그 시간이 시험 시간에 잡히지 않는다)
let solved: Map<string, number> | null = null;
const throwsTable = () => {
  solved ??= solveThrows();
  return solved;
};
const throwsOf = (via: readonly ThrowValue[]) => {
  const v = throwsTable().get(key(arrive([...via])));
  if (v === undefined) throw new Error(`없는 자리: ${via.join(",")}`);
  return v;
};

/* ---------- 근거 항목의 값 ---------- */

/** 근거 항목의 대상을 셈해, 보일 값과 같은 자릿수로 적는다 */
function computed(fact: Exclude<Fact, { kind: "answer" }>): string {
  const decimals = fact.shown.split(".")[1]?.replace(/\D.*/, "").length ?? 0;
  const percent = (p: number) => `${(p * 100).toFixed(decimals)}%`;
  switch (fact.kind) {
    case "setting":
      return percent(flatChance(fact.flat));
    case "odds":
      return percent(chanceOf(fact.flat, fact.values));
    case "per":
      return `${Math.round(fact.outOf * chanceOf(fact.flat, fact.values))}번쯤`;
    case "once":
      return `${(1 / chanceOf(fact.flat, fact.values)).toFixed(decimals)}번에 한 번쯤`;
    case "ways":
      return `${waysOf(fact.flats)}가지`;
    case "pattern":
      return `${patternsOf(fact.value)}가지`;
    case "throws":
      return `${throwsOf(fact.via).toFixed(decimals)}번`;
  }
}

/**
 * 글에서 근거 항목이 채운 자리(대상 이름 + 값)를 하나씩 지운 나머지. 항목이 글에 없으면 null.
 * 나머지에 숫자가 남으면 근거 없이 손으로 적은 숫자다(판의 칸 이름 「n번 칸」만 뺀다)
 */
function leftover(texts: readonly string[], facts: readonly Fact[]) {
  let rest = texts.join("\n");
  for (const fact of facts) {
    const at = rest.indexOf(told(fact));
    if (at < 0) return null;
    rest = rest.slice(0, at) + rest.slice(at + told(fact).length);
  }
  return rest.replace(/\d+번 칸/g, "");
}

/* ---------- 정답 ---------- */

/** 셈으로 다시 구한 정답 번호와, 정답이 다른 보기와 갈리는 폭이 넉넉한지 */
function judged(judge: Judge): { answer: number; clear: boolean } {
  switch (judge.kind) {
    case "most":
    case "least": {
      const sign = judge.kind === "most" ? 1 : -1;
      const first = (vs: ThrowValue[]) => vs[0] as ThrowValue;
      const scores = judge.options.map(
        (vs) => sign * chanceOf(judge.flat, [first(vs)]),
      );
      // 묶음 보기(「개와 걸」) 안 결과끼리는 0.1%p 안으로 같아야 한다
      const tied = judge.options.every((vs) =>
        vs.every(
          (v) =>
            Math.abs(
              chanceOf(judge.flat, [v]) - chanceOf(judge.flat, [first(vs)]),
            ) < 0.001,
        ),
      );
      return pick(scores, 0.01, tied);
    }
    case "ways": {
      const ways = waysOf(judge.flats);
      const hits = judge.options.filter((n) => n === ways).length;
      return { answer: judge.options.indexOf(ways), clear: hits === 1 };
    }
    case "once-in": {
      const p = chanceOf(judge.flat, judge.values);
      // 「n번에 한 번쯤」은 n × 확률이 1에 가장 가까운 보기. 다음으로 가까운 보기는 두 배 넘게 멀어야 한다
      const far = judge.options.map((n) => Math.abs(Math.log(n * p)));
      const best = Math.min(...far);
      const second = Math.min(...far.filter((f) => f !== best));
      return { answer: far.indexOf(best), clear: second > 2 * best };
    }
    case "closer":
      return pick(
        judge.options.map((via) => -throwsOf(via)),
        0.1,
        true,
      );
    case "change": {
      const before = throwsOf(judge.via);
      const after = throwsOf([...judge.via, judge.value]);
      const truth =
        after - before >= 0.1 ? "up" : before - after >= 0.1 ? "down" : null;
      return {
        answer: truth === null ? -1 : judge.options.indexOf(truth),
        clear: truth !== null,
      };
    }
  }
}

/** 점수가 가장 큰 보기 하나. 둘째와 `margin` 넘게 갈려야 정답이 하나로 정해진다 */
function pick(scores: number[], margin: number, ok: boolean) {
  const best = Math.max(...scores);
  const rest = scores.filter((_, i) => i !== scores.indexOf(best));
  return {
    answer: scores.indexOf(best),
    clear: ok && rest.every((s) => best - s >= margin),
  };
}

const textsOf = (q: OddsQuiz) => [q.quiz.question, q.quiz.explain];

/* ---------- 시험 ---------- */

describe("던지기 모형", () => {
  it("모양 16가지를 센 결과 확률이 엔진 throwOdds와 같다(「실제 윷처럼」 60%, 「고르게」 50%)", () => {
    for (const flat of [60, 50] as const)
      for (const { value, p } of throwOdds({ ...RULES, flatPercent: flat }))
        expect(chanceOf(flat, [value])).toBeCloseTo(p, 4);
  });

  it("배가 위인 가락이 0·1·2·3·4개인 모양은 1·4·6·4·1가지다", () => {
    expect([0, 1, 2, 3, 4].map(waysOf)).toEqual([1, 4, 6, 4, 1]);
  });

  it("한 차례 묶음은 윷·모를 다 던진 뒤 하나로 끝나고, 확률을 더하면 1에 1e-7 안으로 닿는다", () => {
    const bags = turnBags();
    const mass = bags.reduce((s, b) => s + b.chance, 0);
    expect(1 - mass).toBeLessThan(1e-7);
    expect(
      bags.every((b) => b.throws === b.bag.reduce((s, n) => s + n, 0)),
    ).toBe(true);
  });
});

describe("글 속 숫자는 모두 근거 항목이 채우고, 그 값을 다시 센다", () => {
  const numbered = [...EXPLAINS, ...ALL_QUIZZES].flatMap((x) =>
    x.facts.flatMap((f) =>
      f.kind === "answer" ? [] : [[told(f), f] as const],
    ),
  );
  it.each(numbered)("%s", (_told, fact) => {
    expect(computed(fact)).toBe(fact.shown);
  });

  it("설명과 퀴즈 글에서 근거 항목이 채운 자리를 지우면 숫자가 남지 않는다", () => {
    for (const x of EXPLAINS)
      expect(leftover(x.step.body, x.facts), x.step.title).not.toMatch(/\d/);
    for (const q of ALL_QUIZZES)
      expect(leftover(textsOf(q), q.facts), q.quiz.question).not.toMatch(/\d/);
  });

  it("정답 보기를 적은 자리는 정답 보기 글 그대로다", () => {
    for (const { quiz, facts } of ALL_QUIZZES)
      for (const f of facts)
        if (f.kind === "answer")
          expect(f.shown).toBe(quiz.options[quiz.answer]);
  });

  it("말 재기 해설의 가·나는 그 길로 닿은 말에 붙은 표시다", () => {
    for (const { quiz, facts } of DISTANCE_QUIZZES)
      for (const f of facts) {
        if (f.kind !== "throws" || !f.mark) continue;
        const mark = quiz.scene?.marks?.find((m) => m.label === f.mark);
        expect(mark?.point, `${quiz.explain}: ${f.mark}`).toBe(
          arrive(f.via).point,
        );
      }
  });
});

describe("정답은 모든 경우를 세어 하나로 정해진다", () => {
  it.each(ALL_QUIZZES.map((q, i) => [i + 1, q.quiz.question, q] as const))(
    "%i. %s",
    (_i, _question, { quiz, judge }: OddsQuiz) => {
      const { answer, clear } = judged(judge);
      expect(quiz.answer).toBe(answer);
      // 정답이 여럿이거나 값이 거의 같아 갈리지 않는 문제는 두지 않는다
      expect(clear).toBe(true);
      expect(judge.options).toHaveLength(quiz.options.length);
    },
  );

  it("말 재기 장면은 보기 글자(가·나)가 그 길로 닿은 내 말을 가리킨다", () => {
    for (const { quiz, judge } of DISTANCE_QUIZZES) {
      if (judge.kind !== "closer") continue;
      const scene = quiz.scene;
      judge.options.forEach((via, i) => {
        const at = arrive(via);
        expect(scene?.marks?.[i]).toEqual({
          point: at.point,
          label: quiz.options[i],
        });
        expect(scene?.pieces[i]).toEqual({
          side: 0,
          point: at.point,
          trail: at.trail,
        });
      });
    }
  });

  it("컴퓨터 평가(pieceDistance)도 같은 말을 더 가깝다고 본다", () => {
    for (const { quiz, judge } of DISTANCE_QUIZZES) {
      if (judge.kind !== "closer") continue;
      const d = judge.options.map((via) => pieceDistance(arrive(via), RULES));
      expect(d.indexOf(Math.min(...d)), quiz.explain).toBe(quiz.answer);
    }
  });
});

describe("글", () => {
  it("설명과 해설은 해요체 마침표 문장이다", () => {
    expect(
      toneProblems([
        ...EXPLAINS.flatMap((x) => x.step.body),
        ...ALL_QUIZZES.flatMap(textsOf),
      ]),
    ).toEqual([]);
  });

  it("퀴즈가 배우기 단원 안에 들어 있다(확률은 공정한 던지기, 말 재기는 실전)", () => {
    const stepsOf = (id: string) =>
      YUT_LESSONS.find((l) => l.id === id)?.steps ?? [];
    expect(stepsOf("fair")).toEqual(
      expect.arrayContaining([
        ODDS_EXPLAIN.step,
        ...ODDS_QUIZZES.map((q) => q.quiz),
      ]),
    );
    expect(stepsOf("real").slice(0, DISTANCE_QUIZZES.length + 1)).toEqual([
      DISTANCE_EXPLAIN.step,
      ...DISTANCE_QUIZZES.map((q) => q.quiz),
    ]);
  });
});
