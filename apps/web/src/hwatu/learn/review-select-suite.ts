// 시험 도우미(bench·단위 시험에서만 불러 쓴다): 화투 「복기」 「나쁜 수 찾기」 공용 틀. 민화투 복기(M13, minhwatu/learn/review-*)와
// 고스톱 복기(G15, gostop/learn/review-*)가 함께 쓴다(docs/60-curriculum-minhwatu.md M13, docs/60-curriculum-gostop.md G15).
//
// 「나쁜 수 찾기」는 앞 전략 단원의 어림 셈(게임마다 `value`)을 거꾸로 쓴다: 그 앎으로 값이 가장 작은 수가 가장 나쁘다.
// - 판정·가름 폭·문제를 실제로 가르는 개념은 화면 코드도 쓰는 `review-pick.ts`에 있다
// - 개념마다 판정이 가장 나쁘다고 보는 수가 그 개념 하나만 모르면 바뀌는 곳(`reviewSplitsOf`)과 보기(`reviewOptionsOf`)
// - 굴려 보기(공용 `rollWorlds`)에 꼴찌 수와 꼴찌보다 높은 평균 차이를 더한 결과(`compareReview`), 굴려 보기 기준(`reviewPasses`)
// - 적은 세계로 먼저 거르고 남은 후보만 다 굴리는 거르기(`rollCandidates`)
// 장면·수·판정 값·굴리기·보기 꼴·지름길은 게임이 넘긴다.

import { badMargin, badWith, type ReviewRules } from "./review-pick";
import { type CardMove, cardKind } from "./strategy-pick";
import {
  type Comparison,
  type Gap,
  pairGap,
  type Roller,
  rollWorlds,
  type Split,
  summarize,
} from "./strategy-select-suite";

/**
 * 개념마다 판정이 가장 나쁘다고 보는 수가, 그 개념 하나만 모르면 다른 수로 바뀌는 곳(고르기 칸 없는 모든 수 가운데 바닥에
 * 내려놓는 수가 있을 때만, 두 판정 모두 가름 폭이 넉넉할 때만)
 */
export function reviewSplitsOf<S, M extends CardMove, C extends string>(
  r: ReviewRules<S, M, C>,
  scene: S,
): Split<M, C>[] {
  const moves = r.plainMoves(scene);
  if (moves.length < r.optionCount) return [];
  if (moves.every((m) => r.taken(scene, m).length > 0)) return [];
  if (badMargin(r, scene, moves, r.full) < r.margin) return [];
  const answer = moves[badWith(r, scene, moves, r.full)] as M;
  return r.concepts.flatMap((concept) => {
    const k = r.knowingWithout(concept);
    if (badMargin(r, scene, moves, k) < r.margin) return [];
    const naive = moves[badWith(r, scene, moves, k)] as M;
    if (r.same(naive, answer)) return [];
    return [{ concept, answer, naive }];
  });
}

/**
 * 보기: 정답(가장 나쁜 수)·그 개념만 모르는 판정이 가장 나쁘다고 보는 수, 셋째부터는 나머지 수 가운데 정답과 같은 종류 카드를
 * 내는 수를 먼저, 그다음 아는 판정 값이 정답 다음으로 작은 수(정답보다 가름 폭 넘게 큰 것만). 쉬운 보기(값이 아주 큰 수)를
 * 넣지 않아 「점수가 가장 작은 보기」 같은 풀이가 덜 맞힌다. 게임이 `prefer`(작을수록 먼저)를 넘기면 그 차례를 가장 먼저 본다
 * (고스톱: 정답처럼 약 카드를 바닥에 두는 수를 먼저, 「약 카드를 바닥에 두는 보기」 지름길이 덜 맞히게)
 */
export function reviewOptionsOf<S, M extends CardMove, C extends string>(
  r: ReviewRules<S, M, C>,
  scene: S,
  split: Split<M, C>,
  prefer?: (scene: S, m: M) => number,
): M[] {
  const value = (m: M) => r.value(scene, m, r.full);
  const a = value(split.answer);
  const kind = cardKind(split.answer.card);
  const rest = r
    .plainMoves(scene)
    .filter((m) => m.card !== split.answer.card && m.card !== split.naive.card)
    .map((m) => ({
      m,
      v: value(m),
      p: prefer ? prefer(scene, m) : 0,
      same: cardKind(m.card) === kind ? 0 : 1,
    }))
    .filter(({ v }) => v - a >= r.margin)
    .sort((x, y) => x.p - y.p || x.same - y.same || x.v - y.v)
    .map(({ m }) => m);
  return [split.answer, split.naive, ...rest].slice(0, r.optionCount);
}

/* ───────────────────────── 굴려 보기 ───────────────────────── */

/** 복기 문제의 굴려 보기: 공용 결과에 꼴찌 수와, 수마다 꼴찌보다 높은 평균 차이(세계마다 낸 차이로 잰 표준오차)를 더한다 */
export interface ReviewComparison<M> extends Comparison<M> {
  /** 평균이 가장 작은 수 */
  worst: number;
  /** 수마다 꼴찌와의 차이(이 수 − 꼴찌, 꼴찌 자신은 0) */
  above: Gap[];
}

/** 수들을 같은 세계로 굴려(공용 `rollWorlds`) 공용 묶음에 꼴찌와의 차이를 더한다(결정적) */
export function compareReview<M, W, St>(
  roller: Roller<M, W, St>,
  moves: readonly M[],
  worlds: number,
  seed: number,
): ReviewComparison<M> {
  const results = rollWorlds(roller, moves, worlds, seed);
  const base = summarize(moves, results, seed);
  let worst = 0;
  for (const [i, s] of base.stats.entries())
    if (s.mean < (base.stats[worst]?.mean ?? Infinity)) worst = i;
  const low = results.deltas[worst] ?? [];
  return {
    ...base,
    worst,
    above: results.deltas.map((d) => pairGap(d, low)),
  };
}

/**
 * 굴려 보기 기준: 정답(보기 0번)이 모든 수 가운데 평균 꼴찌이고, 다른 보기가 그보다 기준(`clear`) 넘게 높다(보인 값으로도:
 * 소수 첫째 자리로 반올림한 차이도 `minGap`을 넘는다)
 */
export function reviewPasses<M>(
  c: ReviewComparison<M>,
  options: readonly M[],
  same: (a: M, b: M) => boolean,
  clear: (g: Gap) => boolean,
  minGap: number,
): boolean {
  const worst = c.stats[c.worst]?.move;
  if (worst === undefined || !options[0] || !same(worst, options[0]))
    return false;
  return options.slice(1).every((o) => {
    const i = c.stats.findIndex((s) => same(s.move, o));
    const g = c.above[i];
    return g !== undefined && clear(g) && Math.round(g.diff * 10) / 10 > minGap;
  });
}

/** 거르기에서 다른 보기가 정답보다 이만큼 넘게 높아야 다 굴려 본다(표준오차는 보지 않는다) */
export const SCREEN_GAP = 3;

/** 거르기에 넘기는 후보(판·장면·보기) */
export interface ReviewCandidateBase<S, M> {
  game: number;
  scene: S;
  options: M[];
}

/**
 * 굴려 보기로 후보 거르기. 모두를 다 굴리면 몇 시간이 걸려 두 번에 나눈다.
 * 1. 거르기: 후보마다 적은 세계(`screenWorlds`)로 굴려, 정답이 평균 꼴찌이고 다른 보기가 `SCREEN_GAP` 넘게 높은 후보만 남긴다.
 * 2. 기준: 남은 후보를 `worlds`번 굴려 기준(`passes`)을 넘는 후보만 문제 후보로 둔다. 한 장면은 한 번만 굴린다.
 * 거르기는 판정이 아니라 시간을 줄이는 셈이라, 기준을 넘을 후보를 놓칠 수 있다(그만큼 문제 후보가 줄 뿐 틀린 문제는 생기지 않는다)
 */
export function rollCandidates<S, M, X extends ReviewCandidateBase<S, M>>(
  p: { worlds: number; screenWorlds: number },
  pool: readonly X[],
  compare: (scene: S, worlds: number, seed: number) => ReviewComparison<M>,
  same: (a: M, b: M) => boolean,
  passes: (c: ReviewComparison<M>, options: readonly M[]) => boolean,
  log?: (line: string) => void,
) {
  const counts = { screened: 0, rolled: 0, passed: 0 };
  const out: (X & { comparison: ReviewComparison<M> })[] = [];
  const seen = new Map<S, ReviewComparison<M>>();
  for (const [i, c] of pool.entries()) {
    const quick = compare(c.scene, p.screenWorlds, c.game);
    const worst = quick.stats[quick.worst]?.move;
    const near =
      worst !== undefined &&
      same(worst, c.options[0] as M) &&
      c.options.slice(1).every((o) => {
        const k = quick.stats.findIndex((s) => same(s.move, o));
        return (quick.above[k]?.diff ?? 0) > SCREEN_GAP;
      });
    if (near) {
      counts.screened++;
      let full = seen.get(c.scene);
      if (!full) {
        full = compare(c.scene, p.worlds, c.game);
        seen.set(c.scene, full);
        counts.rolled++;
      }
      if (passes(full, c.options)) {
        counts.passed++;
        out.push({ ...c, comparison: full });
      }
    }
    if ((i + 1) % 100 === 0)
      log?.(
        `굴려 보는 중: ${i + 1}/${pool.length}, 거르기 지남 ${counts.screened}, 기준 넘음 ${counts.passed}`,
      );
  }
  return { candidates: out, counts };
}
