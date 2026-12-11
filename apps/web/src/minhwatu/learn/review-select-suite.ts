// 시험 도우미(bench·단위 시험에서만 불러 쓴다): 민화투 「복기」 「나쁜 수 찾기」 장면 고르기(docs/60-curriculum-minhwatu.md M13).
// 굴려 보기·고수 컴퓨터·조합 찾기는 앞 전략 단원과 같은 화투 공용 틀이다(`rollWorlds`, `pickCombo`). 이 파일은 「나쁜 수 찾기」에
// 맞춘 셋을 넘긴다: 판정(review-quiz.ts `badWith`)의 갈림과 보기 꼴, 정답(보기 0번)이 손패의 모든 수 가운데 굴려 본 평균
// 꼴찌이고 다른 보기보다 기준 넘게 낮은지 보는 굴려 보기 기준, 고수 컴퓨터가 그 수를 고르지 않는지.
//
// 판정이 가르는 장면은 4만 판에 수천 개라 모두 600번씩 굴려 보면 몇 시간이 걸린다. 그래서 적은 세계로 먼저 거르고 남은 후보만
// 600번 굴린다(`rollCandidates`). 고수 컴퓨터는 조합 찾기가 다 찬 조합을 볼 때만 돌린다(공용 `pickCombo`, 후보마다 한 번).

import { createRng } from "@game/core/rng";

import { pickCombo } from "@/hwatu/learn/strategy-combo-suite";
import { cardKind } from "@/hwatu/learn/strategy-pick";
import {
  type Comparison,
  type Gap,
  type PlayedScene,
  pairGap,
  rollWorlds,
  type Selector,
  type Picked as SharedPicked,
  type Split,
  summarize,
} from "@/hwatu/learn/strategy-select-suite";

import {
  badMargin,
  badWith,
  FULL,
  knowingWithout,
  PICK_MARGIN,
  REVIEW_CONCEPTS,
  type ReviewConcept,
  reviewLessonOf,
  reviewNaiveAllRight,
  reviewShortcutHits,
  reviewShortcuts,
  reviewSlotSeed,
  reviewSplitting,
  takenBy,
} from "./review-quiz";
import { feedTarget, keepYaks, valueWith } from "./strategy-quiz";
import {
  capturesOf,
  clearGap,
  MIN_GAP,
  type Move,
  movesOf,
  sameMove,
  type YakScene,
} from "./yak-quiz";
import { applyMove, expertMove, rollout, worldOf } from "./yak-rollout-suite";
import { EXPERT_SEEDS, playedScenes, sceneProblems } from "./yak-select-suite";

/** 보기로 쓸 수 있는 수: 고르기 칸 없이 카드 한 장으로 정해지는 수(바닥에 같은 달이 둘인 카드는 고르기 칸이 붙어 빠진다) */
export function plainMoves(scene: YakScene): Move[] {
  return movesOf(scene).filter((m) => !m.target);
}

/**
 * 개념마다 판정이 가장 나쁘다고 보는 수가, 그 개념 하나만 모르면 다른 수로 바뀌는 곳(고르기 칸 없는 모든 수 가운데 바닥에
 * 내려놓는 수가 있을 때만, 두 판정 모두 가름 폭이 넉넉할 때만)
 */
export function reviewSplitsOf(scene: YakScene): Split<Move, ReviewConcept>[] {
  const moves = plainMoves(scene);
  if (moves.length < REVIEW_OPTION_COUNT) return [];
  if (moves.every((m) => takenBy(scene, m).length > 0)) return [];
  if (badMargin(scene, moves, FULL) < PICK_MARGIN) return [];
  const answer = moves[badWith(scene, moves, FULL)] as Move;
  return REVIEW_CONCEPTS.flatMap((concept) => {
    const k = knowingWithout(concept);
    if (badMargin(scene, moves, k) < PICK_MARGIN) return [];
    const naive = moves[badWith(scene, moves, k)] as Move;
    if (sameMove(naive, answer)) return [];
    return [{ concept, answer, naive }];
  });
}

/** 보기 수: 셋(둘이면 반을 찍어 맞힌다) */
export const REVIEW_OPTION_COUNT = 3;

/**
 * 보기: 정답(가장 나쁜 수)·그 개념만 모르는 판정이 가장 나쁘다고 보는 수, 셋째는 나머지 수 가운데 정답과 같은 종류 카드를 내는
 * 수를 먼저, 그다음 아는 판정 값이 정답 다음으로 작은 수(정답보다 가름 폭 넘게 큰 것만). 쉬운 보기(값이 아주 큰 수)를 넣지 않아
 * 「점수가 가장 작은 보기」·「띠를 고른다」 같은 풀이가 덜 맞힌다
 */
export function reviewOptionsOf(
  scene: YakScene,
  split: Split<Move, ReviewConcept>,
): Move[] {
  const value = (m: Move) => valueWith(scene, m, FULL);
  const a = value(split.answer);
  const kind = cardKind(split.answer.card);
  const rest = plainMoves(scene)
    .filter((m) => m.card !== split.answer.card && m.card !== split.naive.card)
    .map((m) => ({ m, v: value(m), same: cardKind(m.card) === kind ? 0 : 1 }))
    .filter(({ v }) => v - a >= PICK_MARGIN)
    .sort((x, y) => x.same - y.same || x.v - y.v)
    .map(({ m }) => m);
  return [split.answer, split.naive, ...rest].slice(0, REVIEW_OPTION_COUNT);
}

/**
 * 보기 꼴: 셋, 모두 고르기 칸 없는 수. 정답은 바닥에 내려놓는 수이고, 그 카드가 그 개념의 약 카드다(남이 혼자 모으는 약 · 내가
 * 아직 이룰 수 있는 약). 다른 개념은 문제로 내지 않는다(풀이 글이 없다)
 */
export function reviewOptionsOk(
  scene: YakScene,
  options: readonly Move[],
  concept: ReviewConcept,
): boolean {
  const plain = plainMoves(scene);
  if (
    options.length !== REVIEW_OPTION_COUNT ||
    !options.every((o) => plain.some((m) => sameMove(m, o)))
  )
    return false;
  const answer = options[0] as Move;
  if (takenBy(scene, answer).length > 0) return false;
  if (concept === "feed") return feedTarget(scene, answer.card, true) !== null;
  if (concept === "keep") return keepYaks(scene, answer.card, true).length > 0;
  return false;
}

/* ───────────────────────── 굴려 보기 ───────────────────────── */

/** 복기 문제의 굴려 보기: 공용 결과에 꼴찌 수와, 수마다 꼴찌보다 높은 평균 차이(세계마다 낸 차이로 잰 표준오차)를 더한다 */
export interface ReviewComparison extends Comparison<Move> {
  /** 평균이 가장 작은 수 */
  worst: number;
  /** 수마다 꼴찌와의 차이(이 수 − 꼴찌, 꼴찌 자신은 0) */
  above: Gap[];
}

/** 수들을 같은 세계로 굴려(공용 `rollWorlds`) 공용 묶음에 꼴찌와의 차이를 더한다(결정적) */
export function compareReview(
  scene: YakScene,
  moves: readonly Move[],
  worlds: number,
  seed: number,
): ReviewComparison {
  const results = rollWorlds(
    { world: (rng) => worldOf(scene, rng), apply: applyMove, rollout },
    moves,
    worlds,
    seed,
  );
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
 * 굴려 보기 기준: 정답(보기 0번)이 손패의 모든 수 가운데 평균 꼴찌이고, 다른 보기가 그보다 기준 넘게 높다(앞 전략 단원과 같은
 * 기준, 보인 값으로도: 소수 첫째 자리로 반올림한 차이도 기준을 넘는다)
 */
export function reviewPasses(
  c: ReviewComparison,
  options: readonly Move[],
): boolean {
  const worst = c.stats[c.worst]?.move;
  if (!worst || !options[0] || !sameMove(worst, options[0])) return false;
  return options.slice(1).every((o) => {
    const i = c.stats.findIndex((s) => sameMove(s.move, o));
    const g = c.above[i];
    return (
      g !== undefined && clearGap(g) && Math.round(g.diff * 10) / 10 > MIN_GAP
    );
  });
}

/** 고수 컴퓨터(한 수에 1,000판 둬 보기)가 두 씨앗 모두 그 나쁜 수를 고르지 않는가 */
export const expertAvoids = (scene: YakScene, bad: Move) =>
  EXPERT_SEEDS.every(
    (seed) => !sameMove(expertMove(scene, createRng(seed)), bad),
  );

/* ───────────────────────── 고르기 ───────────────────────── */

export type ReviewPicked = SharedPicked<YakScene, Move, ReviewConcept> & {
  comparison: ReviewComparison;
};
/** 굴려 보기 전의 후보(굴려 보면 `comparison`을 채운다) */
export type ReviewCandidate = Omit<ReviewPicked, "at" | "comparison"> & {
  comparison?: ReviewComparison;
};

export interface ReviewSelectParams {
  /** 둬 볼 판 수와 첫 시드(셋이서, 다른 단원과 겹치지 않게) */
  games: number;
  seedStart: number;
  worlds: number;
  /** 거르기(`rollCandidates`)에서 굴려 볼 세계 수 */
  screenWorlds: number;
  /** 개념마다 문제 수(0이면 그 개념 문제는 내지 않는다) */
  perConcept: Record<ReviewConcept, number>;
  /** 문제 조합 찾기에서 볼 부분 조합 수의 상한 */
  searchLimit: number;
}

/**
 * 기록(review-bench.json)을 만든 값. 첫 시드는 약 막기(70,000)·무엇을 먹을까(90,000)·바닥에 둘 때(400,000~)·광 먼저냐 약
 * 먼저냐(700,000)와 겹치지 않게 둔다. 죽은 약은 판정이 가르는 장면이 모두 카드 점수만 보는 판정으로도 풀려 문제로 내지 않는다
 */
export const REVIEW_SELECT: ReviewSelectParams = {
  games: 40_000,
  seedStart: 800_000,
  worlds: 600,
  screenWorlds: 100,
  perConcept: {
    finish: 0,
    progress: 0,
    feed: 6,
    keep: 6,
    block: 0,
    dead: 0,
  },
  searchLimit: 200_000_000,
};

/** 셋이서 고정 씨앗으로 둔 판의 선 차례 장면. 판 번호는 그 판의 시드(굴려 보기 씨앗으로 쓴다) */
export function* reviewScenes(
  p: Pick<ReviewSelectParams, "games" | "seedStart">,
): Generator<PlayedScene<YakScene>> {
  for (const s of playedScenes(p.games, p.seedStart))
    yield { ...s, game: p.seedStart + s.game };
}

/** 화투 공용 고르기 틀에 넘기는 셋. 「정답」 자리에는 가장 나쁜 수를, 고수 확인에는 그 수를 고르지 않는지를 넘긴다 */
export function reviewSelector(
  p: ReviewSelectParams,
): Selector<YakScene, Move, ReviewConcept> {
  const total = REVIEW_CONCEPTS.reduce((n, c) => n + p.perConcept[c], 0);
  return {
    concepts: REVIEW_CONCEPTS.filter((c) => p.perConcept[c] > 0),
    perConcept: (c) => p.perConcept[c],
    lessonOf: reviewLessonOf,
    lessonTarget: () => total,
    sceneProblems,
    splits: reviewSplitsOf,
    options: reviewOptionsOf,
    optionsOk: (options, s, concept) => reviewOptionsOk(s, options, concept),
    splitting: reviewSplitting,
    shortcutHits: reviewShortcutHits,
    slotSeed: reviewSlotSeed,
    moves: plainMoves,
    compare: (s, moves, game) => compareReview(s, moves, p.worlds, game),
    passes: (c, options) => reviewPasses(c as ReviewComparison, options),
    expertAgrees: expertAvoids,
    naiveAllRight: (s, options) => reviewNaiveAllRight(s, options),
    conceptGroups: true,
  };
}

/** 후보 모으기(굴려 보기 없이): 판정·개념 짝·보기 꼴을 지나는 장면 모두. 한 장면에서 개념 여럿이 갈리면 모두 */
export function collectReview(
  p: ReviewSelectParams,
  log?: (line: string) => void,
): ReviewCandidate[] {
  const out: ReviewCandidate[] = [];
  for (const s of reviewScenes(p)) {
    if (sceneProblems(s.scene).length > 0) continue;
    for (const split of reviewSplitsOf(s.scene)) {
      const options = reviewOptionsOf(s.scene, split);
      if (!reviewOptionsOk(s.scene, options, split.concept)) continue;
      const splitting = reviewSplitting(s.scene, options);
      if (splitting.length !== 1 || splitting[0] !== split.concept) continue;
      out.push({ ...s, concept: split.concept, options });
    }
    if (s.turn === 0 && (s.game - p.seedStart) % 10_000 === 9_999)
      log?.(
        `장면 모으는 중: ${s.game - p.seedStart + 1}판, 후보 ${out.length}`,
      );
  }
  return out;
}

/**
 * 굴려 보기로 후보 거르기. 모두를 600번씩 굴리면 몇 시간이 걸려 두 번에 나눈다.
 * 1. 거르기: 후보마다 적은 세계(`screenWorlds`)로 굴려, 정답이 평균 꼴찌이고 다른 보기가 거르기 폭(`SCREEN_GAP`) 넘게 높은
 *    후보만 남긴다(표준오차는 보지 않는다).
 * 2. 기준: 남은 후보를 `worlds`번 굴려 기록 기준(`reviewPasses`)을 넘는 후보만 문제 후보로 둔다. 기록에는 이 굴려 보기만 남는다.
 * 거르기는 판정이 아니라 시간을 줄이는 셈이라, 기준을 넘을 후보를 놓칠 수 있다(그만큼 문제 후보가 줄 뿐 틀린 문제는 생기지 않는다)
 */
export const SCREEN_GAP = 3;
export function rollCandidates(
  p: ReviewSelectParams,
  pool: readonly ReviewCandidate[],
  log?: (line: string) => void,
) {
  const counts = { screened: 0, rolled: 0, passed: 0 };
  const out: ReviewCandidate[] = [];
  const seen = new Map<YakScene, ReviewComparison>();
  for (const [i, c] of pool.entries()) {
    const quick = compareReview(
      c.scene,
      plainMoves(c.scene),
      p.screenWorlds,
      c.game,
    );
    const worst = quick.stats[quick.worst]?.move;
    const near =
      !!worst &&
      sameMove(worst, c.options[0] as Move) &&
      c.options.slice(1).every((o) => {
        const k = quick.stats.findIndex((s) => sameMove(s.move, o));
        return (quick.above[k]?.diff ?? 0) > SCREEN_GAP;
      });
    if (near) {
      counts.screened++;
      let full = seen.get(c.scene);
      if (!full) {
        // 한 장면에서 판정 후보가 여럿 나와도 600번 굴려 보기는 장면마다 한 번만 한다
        full = compareReview(c.scene, plainMoves(c.scene), p.worlds, c.game);
        seen.set(c.scene, full);
        counts.rolled++;
      }
      if (reviewPasses(full, c.options)) {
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

/** 후보를 찾아보는 차례를 정하는 흔한 지름길(덜 맞히는 후보부터 보면 묶음 검사를 지나는 조합에 빨리 닿는다) */
export const REVIEW_COMMON_SHORTCUTS = [
  "먹는 카드 점수가 가장 작은 보기",
  "바닥 카드를 먹지 않는 보기",
  "약 카드를 바닥에 두는 보기",
  "고른다 ribbon",
] as const;

const commonHits = (c: ReviewCandidate) => {
  const h = reviewShortcutHits([{ options: c.options, at: 0, scene: c.scene }]);
  return REVIEW_COMMON_SHORTCUTS.reduce((n, k) => n + (h.get(k) ?? 0), 0);
};

/** 문제 조합 찾기: 흔한 지름길을 덜 맞히는 차례(같으면 판·차례)로 공용 `pickCombo`, 굴려 보기는 다 찬 조합에서 */
export function pickReview(
  p: ReviewSelectParams,
  pool: readonly ReviewCandidate[],
  log?: (line: string) => void,
) {
  const score = new Map(pool.map((c) => [c, commonHits(c)]));
  const cands = pool
    .filter((c) => p.perConcept[c.concept] > 0)
    .sort(
      (a, b) =>
        (score.get(a) ?? 0) - (score.get(b) ?? 0) ||
        a.game - b.game ||
        a.turn - b.turn,
    );
  return pickCombo(
    reviewSelector(p),
    cands as Omit<ReviewPicked, "at">[],
    { searchLimit: p.searchLimit, more: reviewShortcuts, brought: capturesOf },
    log,
  );
}

/** 장면 고르기 전체: 후보 모으기, 굴려 보기로 거르기, 문제 조합 */
export function selectReview(
  p: ReviewSelectParams,
  log?: (line: string) => void,
) {
  const pool = collectReview(p, log);
  const byConcept = (xs: readonly ReviewCandidate[]) =>
    REVIEW_CONCEPTS.map(
      (c) => `${c} ${xs.filter((x) => x.concept === c).length}`,
    ).join(", ");
  log?.(`판정 후보 ${pool.length}개 모음(${byConcept(pool)})`);
  const rolled = rollCandidates(
    p,
    pool.filter((c) => p.perConcept[c.concept] > 0),
    log,
  );
  log?.(
    `굴려 보기 기준을 넘은 후보 ${rolled.candidates.length}개(${byConcept(rolled.candidates)})`,
  );
  return {
    pool,
    passing: rolled.candidates,
    ...rolled.counts,
    ...pickReview(p, rolled.candidates, log),
  };
}
