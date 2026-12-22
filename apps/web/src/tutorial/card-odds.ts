/*
 * 카드 확률 도우미: 못 본 카드가 어느 자리에 있을지를 정확한 분수로 셈한다. 확률 단원(마이티 `odds-quiz.ts`, 앞으로 하트)이 함께 쓴다.
 *
 * 카드가 놓일 자리를 묶음으로 본다. 묶음은 한 사람의 손이나 엎어 둔 카드이고, `piles`는 묶음마다 남은 장수다. 못 본 카드는 모든
 * 자리에 똑같이 놓일 수 있다고 본다. 그 무늬가 없는 사람의 손처럼 그 카드가 갈 수 없는 묶음은 부르는 쪽이 미리 뺀다.
 * 곱하는 수가 커서 셈은 bigint로 하고, 끝에 `oddsValue`로 소수를 낸다.
 */

/** 기약 분수. 0은 0/1 */
export interface Odds {
  readonly n: bigint;
  readonly d: bigint;
}

const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? a : gcd(b, a % b));

export function odds(n: number | bigint, d: number | bigint): Odds {
  const [top, bottom] = [BigInt(n), BigInt(d)];
  if (bottom <= 0n || top < 0n) throw new Error(`확률이 아닌 분수 ${n}/${d}`);
  const g = gcd(top, bottom);
  return { n: top / g, d: bottom / g };
}

export const NEVER = odds(0, 1);
export const SURE = odds(1, 1);

export const times = (...all: readonly Odds[]): Odds =>
  all.reduce((a, b) => odds(a.n * b.n, a.d * b.d), SURE);
export const plus = (...all: readonly Odds[]): Odds =>
  all.reduce((a, b) => odds(a.n * b.d + b.n * a.d, a.d * b.d), NEVER);
/** 그렇게 되지 않을 확률 */
export const not = (o: Odds): Odds => odds(o.d - o.n, o.d);
export const sameOdds = (a: Odds, b: Odds) => a.n === b.n && a.d === b.d;
export const oddsValue = (o: Odds): number => Number(o.n) / Number(o.d);

/** `all`장에서 `k`장을 고르는 가짓수(차례는 가리지 않는다) */
export function choose(all: number, k: number): bigint {
  if (k < 0 || k > all) return 0n;
  let ways = 1n;
  for (let i = 1; i <= k; i++) ways = (ways * BigInt(all - k + i)) / BigInt(i);
  return ways;
}

const sum = (ns: readonly number[]) => ns.reduce((a, b) => a + b, 0);

/** 못 본 `all`장 가운데 `slots`장인 묶음에, 찾는 `wanted`장이 하나도 없을 확률 */
export const noneIn = (slots: number, all: number, wanted: number): Odds =>
  odds(choose(all - slots, wanted), choose(all, wanted));

/** 그 묶음에 찾는 카드가 하나라도 있을 확률 */
export const anyIn = (slots: number, all: number, wanted: number): Odds =>
  not(noneIn(slots, all, wanted));

/** 찾는 카드가 묶음마다 꼭 `counts`장씩 갈렸을 확률. `piles`는 갈 수 있는 묶음 모두 */
export function splitAs(
  piles: readonly number[],
  counts: readonly number[],
): Odds {
  const ways = piles.reduce(
    (n, size, i) => n * choose(size, counts[i] ?? 0),
    1n,
  );
  return odds(ways, choose(sum(piles), sum(counts)));
}

/** 장수 나눔을 묶음에 놓는 서로 다른 차례 모두. [2, 1, 0]은 여섯 가지, [1, 1, 0]은 세 가지 */
function arrangements(counts: readonly number[]): number[][] {
  if (counts.length === 0) return [[]];
  return [...new Set(counts)].flatMap((c) => {
    const at = counts.indexOf(c);
    const rest = counts.filter((_, i) => i !== at);
    return arrangements(rest).map((tail) => [c, ...tail]);
  });
}

/**
 * 찾는 카드가 `shape` 모양으로 갈렸을 확률. 누가 몇 장을 쥐었는지는 가리지 않는다. [1, 1]은 두 장이 따로, [2]는 한 사람에게,
 * [2, 1]은 두 장과 한 장
 */
export function splitShape(
  piles: readonly number[],
  shape: readonly number[],
): Odds {
  if (shape.length > piles.length) return NEVER;
  const counts = piles.map((_, i) => shape[i] ?? 0);
  return plus(...arrangements(counts).map((c) => splitAs(piles, c)));
}

/** 퍼센트 글. 1%가 넘으면 반올림한 정수, 아니면 소수 한 자리 */
export function percentText(value: number): string {
  const percent = value * 100;
  return `${percent >= 1 || percent === 0 ? Math.round(percent) : percent.toFixed(1)}%`;
}
