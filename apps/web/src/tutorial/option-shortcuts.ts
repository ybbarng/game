/*
 * 글 보기(「2장」·「풍약」·「다시 섞어 나눠요」)를 고르는 퀴즈의 지름길 풀이(고정 규칙 1절 「문제는 그 문제가 가르치는 개념 하나 때문에」).
 *
 * 지름길은 개념 없이 보기 겉모습만 보고 고르는 풀이다. 보기마다 보는 겉모습은 넷이다.
 * - 보기 글 자체(같은 글은 같은 종류): 그 보기를 고른다·뺀다. 수가 없는 글은 모두, 수가 든 글(「2장」·「40점」)은 묶음에서
 *   둘 이상의 문제에 나오는 것만 넣는다. 한 문제에만 나오는 수 글(「21장」)을 고르는 것은 그 문제 하나에 맞춘 셈이지만, 여러 문제에
 *   되풀이되는 글은 「늘 2장을 고른다」처럼 실제로 쓸 수 있는 지름길이다
 * - 보기 속 수(「8장」의 8, 수가 없는 보기는 수 셈에서 빠진다): 가장 작은·큰 것, k번째로 작은·큰 것
 * - 화면 자리: 첫·마지막, k번째
 * - 글자 수: 가장 짧은·긴 것
 * 빼기(가장 ○○한 보기를 뺀다, 그 글을 뺀다)를 두 번까지 한 뒤 남은 보기에서 고른다. 고를 것이 여럿 남으면 그 가운데
 * 아무거나 고르니 맞힐 확률은 1 ÷ 남은 수다(숫자야구 `question-quality.ts`와 같은 셈).
 * 묶음 기준: 어느 지름길도 묶음 문제의 3분의 1 넘게 틀린다(맞힌 수 기대값 < 문제 수 × 2/3).
 */

/** 문제 하나: 화면 차례의 보기와 정답 화면 자리 */
export interface OptionProblem {
  options: readonly string[];
  answer: number;
}

interface Facts {
  text: string;
  /** 보기 속 첫 수(없으면 null) */
  num: number | null;
  pos: number;
  len: number;
}

const factsOf = (options: readonly string[]): Facts[] =>
  options.map((text, pos) => {
    const m = /-?\d+/.exec(text);
    return {
      text,
      num: m ? Number(m[0]) : null,
      pos,
      len: [...text].length,
    };
  });

type Key = "num" | "pos" | "len";
const FEATURES: readonly { key: Key; min: string; max: string }[] = [
  { key: "num", min: "수가 가장 작은 보기", max: "수가 가장 큰 보기" },
  { key: "pos", min: "화면 첫 보기", max: "화면 마지막 보기" },
  { key: "len", min: "가장 짧은 보기", max: "가장 긴 보기" },
];

type Chooser = (left: readonly number[], facts: readonly Facts[]) => number[];

/**
 * 값이 있는 보기만 본다(수가 없는 보기는 수 셈에서 빠진다).
 * 그 셈으로 고를 수 없으면(값이 있는 보기가 없거나 k번째가 없으면) 풀이는 그래도 답을 내야 하니 남은 보기 아무거나를 고른다
 * (숫자야구 `question-quality.ts`의 k번째와 같다. 0으로 세면 고를 수 없는 문제를 늘 틀린다고 봐 맞힌 수를 낮게 센다)
 */
const valued = (key: Key, left: readonly number[], facts: readonly Facts[]) =>
  left.filter((i) => (facts[i] as Facts)[key] !== null);
const featureOf = (key: Key, f: Facts) => f[key] as number;

const extreme =
  (key: Key, want: "min" | "max"): Chooser =>
  (left, facts) => {
    const has = valued(key, left, facts);
    if (has.length === 0) return [...left];
    const values = has.map((i) => featureOf(key, facts[i] as Facts));
    const target = want === "min" ? Math.min(...values) : Math.max(...values);
    return has.filter((i) => featureOf(key, facts[i] as Facts) === target);
  };

const kth =
  (key: Key, k: number, want: "small" | "large"): Chooser =>
  (left, facts) => {
    const has = valued(key, left, facts);
    if (has.length < k) return [...left];
    const sorted = [...has].sort(
      (a, b) =>
        (featureOf(key, facts[a] as Facts) -
          featureOf(key, facts[b] as Facts)) *
        (want === "small" ? 1 : -1),
    );
    const v = featureOf(key, facts[sorted[k - 1] as number] as Facts);
    return has.filter((i) => featureOf(key, facts[i] as Facts) === v);
  };

interface Drop {
  name: string;
  apply(left: readonly number[], facts: readonly Facts[]): number[];
}

/** 빼기: 고른 보기들을 뺀다. 다 빠지거나 고른 것이 없으면 빼지 않는다 */
const dropOf = (name: string, choose: Chooser): Drop => ({
  name,
  apply(left, facts) {
    const hit = choose(left, facts);
    const rest = left.filter((i) => !hit.includes(i));
    return rest.length > 0 ? rest : [...left];
  },
});

/** 그 글인 보기(남은 보기에 없으면 남은 보기 아무거나, 위와 같다) */
const textIs =
  (text: string): Chooser =>
  (left, facts) => {
    const hit = left.filter((i) => (facts[i] as Facts).text === text);
    return hit.length > 0 ? hit : [...left];
  };

/** 「그 글 고르기·빼기」에 쓰는 글: 수가 없는 글 모두와, 묶음에서 둘 이상의 문제에 나오는 글 */
export function shortcutTexts(problems: readonly OptionProblem[]): string[] {
  const seen = new Map<string, number>();
  for (const p of problems)
    for (const o of new Set(p.options)) seen.set(o, (seen.get(o) ?? 0) + 1);
  return [...seen].flatMap(([text, n]) =>
    !/\d/.test(text) || n >= 2 ? [text] : [],
  );
}

/** 묶음 문제들에 나온 보기 글로 지름길 목록을 만든다 */
function shortcutsFor(problems: readonly OptionProblem[]) {
  const texts = shortcutTexts(problems);
  const drops: Drop[] = [
    ...FEATURES.flatMap((f) => [
      dropOf(`${f.min} 빼기`, extreme(f.key, "min")),
      dropOf(`${f.max} 빼기`, extreme(f.key, "max")),
    ]),
    ...texts.map((t) => dropOf(`「${t}」 빼기`, textIs(t))),
  ];
  const picks: { name: string; pick: Chooser }[] = [
    { name: "아무거나", pick: (left) => [...left] },
    ...FEATURES.flatMap((f) => [
      { name: f.min, pick: extreme(f.key, "min") },
      { name: f.max, pick: extreme(f.key, "max") },
    ]),
    ...[2, 3].flatMap((k) =>
      (["num", "pos"] as const).flatMap((key) => [
        { name: `${key} ${k}째로 작은`, pick: kth(key, k, "small") },
        { name: `${key} ${k}째로 큰`, pick: kth(key, k, "large") },
      ]),
    ),
    ...texts.map((t) => ({ name: `「${t}」 고르기`, pick: textIs(t) })),
  ];
  const chains: Drop[][] = [
    [],
    ...drops.map((d) => [d]),
    ...drops.flatMap((a) => drops.filter((b) => b !== a).map((b) => [a, b])),
  ];
  return { picks, chains };
}

/** 고를 수 있는 보기들 가운데 아무거나 고를 때 정답을 맞힐 확률(고를 것이 없으면 0) */
const hitChance = (picks: readonly number[], answer: number) =>
  picks.includes(answer) ? 1 / picks.length : 0;

/** 묶음 문제에서 지름길마다 맞힌 수의 기대값 */
export function optionShortcutHits(
  problems: readonly OptionProblem[],
): Map<string, number> {
  const { picks, chains } = shortcutsFor(problems);
  const out = new Map<string, number>();
  const facts = problems.map((p) => factsOf(p.options));
  for (const chain of chains) {
    const lefts = problems.map((p, n) => {
      let left = p.options.map((_, i) => i);
      for (const d of chain) left = d.apply(left, facts[n] as Facts[]);
      return left;
    });
    for (const p of picks) {
      let sum = 0;
      problems.forEach((q, n) => {
        sum += hitChance(
          p.pick(lefts[n] as number[], facts[n] as Facts[]),
          q.answer,
        );
      });
      out.set([...chain.map((d) => d.name), p.name].join(" → "), sum);
    }
  }
  return out;
}

/** 지름길 기준: 어느 지름길도 묶음 문제의 3분의 1 넘게 틀린다(맞힌 수 기대값 < 문제 수 × 2/3) */
export const optionShortcutOk = (hits: number, total: number) =>
  total - hits > total / 3 + 1e-9;

/**
 * 정답 쏠림: 묶음에서 한 화면 자리나 한 정답 글이 문제의 반을 넘으면 걸린다(없으면 빈 배열).
 * 개념 묶음마다 본다. 지름길 검사와 함께 쓰면 「늘 같은 답」을 문제 고르기 단계에서 미리 막는다
 */
export function answerSpreadFaults(
  problems: readonly OptionProblem[],
): string[] {
  const out: string[] = [];
  const half = problems.length / 2;
  const count = <T>(xs: readonly T[]) => {
    const m = new Map<T, number>();
    for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
    return m;
  };
  for (const [pos, n] of count(problems.map((p) => p.answer)))
    if (n > half) out.push(`화면 ${pos + 1}째 자리 ${n}/${problems.length}`);
  for (const [text, n] of count(
    problems.map((p) => p.options[p.answer] as string),
  ))
    if (n > half) out.push(`정답 「${text}」 ${n}/${problems.length}`);
  return out;
}

/** 묶음에서 기준을 넘는 지름길(없으면 빈 배열) */
export function optionShortcutFaults(
  problems: readonly OptionProblem[],
): string[] {
  const out: string[] = [];
  for (const [name, hits] of optionShortcutHits(problems))
    if (!optionShortcutOk(hits, problems.length))
      out.push(`${name} ${hits.toFixed(2)}/${problems.length}`);
  return out;
}
