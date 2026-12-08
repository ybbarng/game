// @vitest-environment node
// 윷 배우기 「개와 걸이 가장 많이 나와요」·「남은 던지기로 말 재기」 퀴즈(tutorial-odds.ts)의 숫자와 정답을
// 앱의 실제 던지기 모형(가락마다 배일 확률, valueOfSticks)과 엔진 travel로 모든 경우를 세어 다시 확인한다.
import { pieceDistance } from "@game/yut-ai";
import {
  HOME,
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
} from "./tutorial-odds";
import { arrive } from "./tutorial-paths";

const RULES = STANDARD_RULES;
const ALL_QUIZZES = [...ODDS_QUIZZES, ...DISTANCE_QUIZZES];

/* ---------- 던지기: 가락 넷의 앞뒤 모양 16가지를 모두 센다 ---------- */

/** 가락 넷의 앞뒤 모양 16가지 */
const PATTERNS: Sticks[] = Array.from({ length: 16 }, (_, n) => [
  (n & 1) !== 0,
  (n & 2) !== 0,
  (n & 4) !== 0,
  (n & 8) !== 0,
]);

/** 가락 하나가 배일 확률. 엔진이 결과를 정할 때와 같게 65536분율로 반올림한다(chain.ts `gestureThrow`) */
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

/* ---------- 남은 평균 던지기: 지나온 길까지 넣은 모든 자리를 끝까지 푼다 ---------- */

const key = (p: Position) => `${p.point}|${p.trail.join(",")}`;
const VALUES = [...CHANCES[60].keys()];

/**
 * 판에 없는 말에서 닿는 모든 자리(지나온 길까지)의 남은 평균 던지기.
 * E(자리) = 1 + Σ 확률 × E(그 결과를 쓴 뒤 자리), 난 말은 0, 쓸 수 없는 결과는 제자리. 값이 더 바뀌지 않을 때까지 되풀이한다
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
  const next = new Map<string, { chance: number; to: string | null }[]>();
  for (const [k, pos] of states)
    next.set(
      k,
      VALUES.map((v) => {
        const moved = travel(pos, v, RULES.landOnHome);
        const to = !moved ? k : moved.finished ? null : key(moved.to);
        return { chance: CHANCES[60].get(v) as number, to };
      }),
    );
  const value = new Map([...states.keys()].map((k) => [k, 0]));
  for (let round = 0; round < 2000; round++) {
    let change = 0;
    for (const [k, outs] of next) {
      let e = 1;
      for (const { chance, to } of outs)
        e += chance * (to === null ? 0 : (value.get(to) as number));
      change = Math.max(change, Math.abs(e - (value.get(k) as number)));
      value.set(k, e);
    }
    if (change < 1e-12) break;
  }
  return value;
}
// 셈은 처음 쓰는 시험이 진다(모듈 맨 위에서 셈하면 시험 시간에 잡히지 않는다)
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

/* ---------- 글의 숫자 ---------- */

/** 글에 보인 숫자와 같은 자릿수로 셈한 값을 적는다 */
function computed(fact: Fact): string {
  const decimals = fact.shown.split(".")[1]?.replace(/\D/g, "").length ?? 0;
  switch (fact.kind) {
    case "flat":
      return `${(flatChance(fact.flat) * 100).toFixed(decimals)}%`;
    case "odds":
      return `${(chanceOf(fact.flat, fact.values) * 100).toFixed(decimals)}%`;
    case "ways":
      return `${waysOf(fact.flats)}가지`;
    case "pattern":
      return `${PATTERNS.filter((s) => valueOfSticks(s, RULES) === fact.value).length}가지`;
    case "throws":
      return `${throwsOf(fact.via).toFixed(decimals)}번`;
  }
}

/** 글 속 숫자 꼴: 확률, 남은 평균 던지기, 가짓수 */
const NUMBERS = /\d+(?:\.\d+)?%|\d+\.\d+번|\d+가지/g;
const numbersIn = (texts: readonly string[]) =>
  texts.flatMap((t) => t.match(NUMBERS) ?? []);

/* ---------- 정답 ---------- */

/** 셈으로 다시 구한 정답 번호와, 정답이 다른 보기와 갈리는 폭이 넉넉한지 */
function judged(judge: Judge): { answer: number; clear: boolean } {
  switch (judge.kind) {
    case "most":
    case "least": {
      const sign = judge.kind === "most" ? 1 : -1;
      const scores = judge.options.map(
        (vs) => sign * chanceOf(judge.flat, [vs[0] as ThrowValue]),
      );
      // 묶음 보기(「개와 걸」) 안 결과끼리는 0.1%p 안으로 같아야 한다
      const tied = judge.options.every((vs) =>
        vs.every(
          (v) =>
            Math.abs(
              chanceOf(judge.flat, [v]) -
                chanceOf(judge.flat, [vs[0] as ThrowValue]),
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

/* ---------- 시험 ---------- */

describe("던지기 모형", () => {
  it("모양 16가지를 센 결과 확률이 엔진 throwOdds와 같다(기본 60%, 50%)", () => {
    for (const flat of [60, 50] as const)
      for (const { value, p } of throwOdds({ ...RULES, flatPercent: flat }))
        expect(chanceOf(flat, [value])).toBeCloseTo(p, 4);
  });

  it("배가 0·1·2·3·4개인 모양은 1·4·6·4·1가지다", () => {
    expect([0, 1, 2, 3, 4].map(waysOf)).toEqual([1, 4, 6, 4, 1]);
  });
});

describe("남은 평균 던지기", () => {
  it("판에 없는 말에서 닿는 자리마다 지나온 길까지 넣어 푼 값이 컴퓨터 평가 pieceDistance와 0.1번 안으로 같다", () => {
    for (const [k, v] of throwsTable()) {
      const point = Number(k.split("|")[0]);
      expect(Math.abs(v - pieceDistance({ point }, RULES)), k).toBeLessThan(
        0.1,
      );
    }
  });
});

const explains = [ODDS_EXPLAIN, DISTANCE_EXPLAIN];

describe("글에 적은 숫자를 다시 센다", () => {
  it.each(
    [...explains, ...ALL_QUIZZES].flatMap((x) =>
      x.facts.map((f) => [f.shown, f] as const),
    ),
  )("%s", (_shown, fact) => {
    expect(computed(fact)).toBe(fact.shown);
  });

  it("설명과 퀴즈 글의 숫자는 모두 근거(facts)가 있다", () => {
    for (const x of explains) {
      const shown = new Set(x.facts.map((f) => f.shown));
      for (const n of numbersIn(x.step.body))
        expect(shown.has(n), `${x.step.title}: ${n}`).toBe(true);
    }
    for (const q of ALL_QUIZZES) {
      const shown = new Set(q.facts.map((f) => f.shown));
      for (const n of numbersIn([q.quiz.question, q.quiz.explain]))
        expect(shown.has(n), `${q.quiz.question}: ${n}`).toBe(true);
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
        ...explains.flatMap((x) => x.step.body),
        ...ALL_QUIZZES.flatMap((q) => [q.quiz.question, q.quiz.explain]),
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
