// 시험 도우미(bench·단위 시험에서만 불러 쓴다): 고스톱 「복기」 「나쁜 수 찾기」 장면 고르기(docs/60-curriculum-gostop.md 4절 ⑦,
// G15). 민화투 복기(minhwatu/learn/review-select-suite.ts)와 같은 화투 공용 틀이다: 판정의 갈림과 보기(`reviewSplitsOf`·
// `reviewOptionsOf`), 꼴찌를 보는 굴려 보기(`compareReview`·`reviewPasses`), 적은 세계로 먼저 거르기(`rollCandidates`),
// 조합 찾기(`pickCombo`). 이 파일은 고스톱 장면(기본 전략과 같은 둬 본 판·채움·두기)과 보기 꼴, 고수 확인을 넘긴다.

import { createRng } from "@game/core/rng";
import { gostopExpertBot } from "@game/gostop-ai";
import { viewOf } from "@game/gostop-engine";

import {
  type ReviewComparison as SharedReviewComparison,
  compareReview as sharedCompareReview,
  reviewOptionsOf as sharedOptionsOf,
  reviewPasses as sharedPasses,
  rollCandidates as sharedRollCandidates,
  reviewSplitsOf as sharedSplitsOf,
} from "@/hwatu/learn/review-select-suite";
import { pickCombo } from "@/hwatu/learn/strategy-combo-suite";
import type {
  PlayedScene,
  Selector,
  Picked as SharedPicked,
  Split,
} from "@/hwatu/learn/strategy-select-suite";

import { type CountScene, ME } from "./count-quiz";
import {
  plainMoves,
  REVIEW_CONCEPTS,
  REVIEW_OPTION_COUNT,
  REVIEW_RULES,
  type ReviewConcept,
  reviewLessonOf,
  reviewNaiveAllRight,
  reviewShortcutHits,
  reviewShortcuts,
  reviewSlotSeed,
  reviewSplitting,
  takenBy,
} from "./review-quiz";
import {
  capturesOf,
  clearGap,
  MIN_GAP,
  type Move,
  sameMove,
  setOf,
} from "./strategy-quiz";
import { applyMove, rollout, worldOf } from "./strategy-rollout-suite";
import { playedScenes, sceneProblems } from "./strategy-select-suite";

/** 개념마다 판정이 가장 나쁘다고 보는 수가 그 개념 하나만 모르면 바뀌는 곳(화투 공용 셈) */
export const reviewSplitsOf = (
  scene: CountScene,
): Split<Move, ReviewConcept>[] => sharedSplitsOf(REVIEW_RULES, scene);

/**
 * 보기(화투 공용 셈). 셋째 보기는 약 카드를 바닥에 두는 수를 먼저 본다: 정답이 늘 상대가 모으는 약 카드를 바닥에 두는 수라,
 * 다른 보기에 약 카드가 없으면 「약 카드를 바닥에 두는 보기」 지름길이 다 맞힌다(HQ 리뷰에서 처음 기록이 5.5/6)
 */
export const reviewOptionsOf = (
  scene: CountScene,
  split: Split<Move, ReviewConcept>,
): Move[] =>
  sharedOptionsOf(REVIEW_RULES, scene, split, (s, m) =>
    takenBy(s, m).length === 0 && setOf(m.card) !== undefined ? 0 : 1,
  );

/** 보기 꼴: 셋, 모두 먹을 카드를 고르지 않는 수, 정답은 바닥에 내려놓는 수 */
export function reviewOptionsOk(
  scene: CountScene,
  options: readonly Move[],
): boolean {
  const plain = plainMoves(scene);
  return (
    options.length === REVIEW_OPTION_COUNT &&
    options.every((o) => plain.some((m) => sameMove(m, o))) &&
    takenBy(scene, options[0] as Move).length === 0
  );
}

/* ───────────────────────── 굴려 보기 ───────────────────────── */

export type ReviewComparison = SharedReviewComparison<Move>;

/** 수들을 같은 세계로 굴려 꼴찌와의 차이를 더한다(기본 전략과 같은 채움·두기, 결정적) */
export const compareReview = (
  scene: CountScene,
  moves: readonly Move[],
  worlds: number,
  seed: number,
): ReviewComparison =>
  sharedCompareReview(
    { world: (rng) => worldOf(scene, rng), apply: applyMove, rollout },
    moves,
    worlds,
    seed,
  );

/** 굴려 보기 기준: 정답이 손패의 모든 수 가운데 평균 꼴찌이고, 다른 보기가 기준 넘게 높다(보인 값으로도) */
export const reviewPasses = (c: ReviewComparison, options: readonly Move[]) =>
  sharedPasses(c, options, sameMove, clearGap, MIN_GAP);

/** 다시 보기 해설이 고수를 돌리는 씨앗(걸음 번호 0~20에 1을 더한 1~21) */
export const EXPERT_SEEDS = Array.from({ length: 21 }, (_, i) => i + 1);

/** 고수 컴퓨터가 그 씨앗으로 그 장면에서 내는 카드(고수는 자기 화면만 보니 못 본 카드를 어떻게 채웠든 같다) */
export function expertCard(scene: CountScene, seed: number): string | null {
  const a = gostopExpertBot.decide(
    viewOf(worldOf(scene, createRng(1)), ME),
    createRng(seed),
  );
  return a.type === "play" ? a.card : null;
}

/** 고수 컴퓨터가 어느 씨앗에서도 그 나쁜 수를 내지 않는가 */
export const expertAvoids = (scene: CountScene, bad: Move) =>
  EXPERT_SEEDS.every((seed) => expertCard(scene, seed) !== bad.card);

/* ───────────────────────── 고르기 ───────────────────────── */

export type ReviewPicked = SharedPicked<CountScene, Move, ReviewConcept> & {
  comparison: ReviewComparison;
};
export type ReviewCandidate = Omit<ReviewPicked, "at" | "comparison"> & {
  comparison?: ReviewComparison;
};

export interface ReviewSelectParams {
  /** 둬 볼 판 수와 첫 시드(다른 단원과 겹치지 않게) */
  games: number;
  seedStart: number;
  worlds: number;
  /** 거르기에서 굴려 볼 세계 수 */
  screenWorlds: number;
  /** 개념마다 문제 수(0이면 그 개념 문제는 내지 않는다) */
  perConcept: Record<ReviewConcept, number>;
  /** 문제 조합 찾기에서 볼 부분 조합 수의 상한 */
  searchLimit: number;
}

/**
 * 기록(review-bench.json)을 만든 값. 첫 시드는 기본 전략(50,000부터 80만 판)·고 할까 스톱할까(1,200,000)·흔들기 조사
 * (1,400,000·1,500,000)와 겹치지 않게 둔다
 */
export const REVIEW_SELECT: ReviewSelectParams = {
  games: 20_000,
  seedStart: 1_600_000,
  worlds: 600,
  screenWorlds: 100,
  perConcept: { finish: 0, block: 0, feed: 6, pibak: 0, gwangbak: 0 },
  searchLimit: 200_000_000,
};

/** 고정 씨앗으로 둔 판의 내 차례 장면. 판 번호는 그 판의 시드(굴려 보기 씨앗으로 쓴다) */
export function* reviewScenes(
  p: Pick<ReviewSelectParams, "games" | "seedStart">,
): Generator<PlayedScene<CountScene>> {
  for (const s of playedScenes(p.games, p.seedStart))
    yield { ...s, game: p.seedStart + s.game };
}

/** 화투 공용 고르기 틀에 넘기는 셋. 「정답」 자리에는 가장 나쁜 수를, 고수 확인에는 그 수를 내지 않는지를 넘긴다 */
export function reviewSelector(
  p: ReviewSelectParams,
): Selector<CountScene, Move, ReviewConcept> {
  const total = REVIEW_CONCEPTS.reduce((n, c) => n + p.perConcept[c], 0);
  return {
    concepts: REVIEW_CONCEPTS.filter((c) => p.perConcept[c] > 0),
    perConcept: (c) => p.perConcept[c],
    lessonOf: reviewLessonOf,
    lessonTarget: () => total,
    sceneProblems,
    splits: reviewSplitsOf,
    options: reviewOptionsOf,
    optionsOk: (options, s) => reviewOptionsOk(s, options),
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
      if (!reviewOptionsOk(s.scene, options)) continue;
      const splitting = reviewSplitting(s.scene, options);
      if (splitting.length !== 1 || splitting[0] !== split.concept) continue;
      out.push({ ...s, concept: split.concept, options });
    }
    if (s.turn === 0 && (s.game - p.seedStart) % 5_000 === 4_999)
      log?.(
        `장면 모으는 중: ${s.game - p.seedStart + 1}판, 후보 ${out.length}`,
      );
  }
  return out;
}

/** 굴려 보기로 후보 거르기(화투 공용 `rollCandidates`) */
export const rollCandidates = (
  p: ReviewSelectParams,
  pool: readonly ReviewCandidate[],
  log?: (line: string) => void,
) =>
  sharedRollCandidates<CountScene, Move, ReviewCandidate>(
    p,
    pool,
    (scene, worlds, seed) =>
      compareReview(scene, plainMoves(scene), worlds, seed),
    sameMove,
    reviewPasses,
    log,
  );

/** 문제 조합 찾기: 판·차례 차례로 공용 `pickCombo`(고수 확인은 다 찬 조합에서) */
export function pickReview(
  p: ReviewSelectParams,
  pool: readonly ReviewCandidate[],
  log?: (line: string) => void,
) {
  const cands = pool
    .filter((c) => p.perConcept[c.concept] > 0)
    .sort((a, b) => a.game - b.game || a.turn - b.turn);
  return pickCombo(
    reviewSelector(p),
    cands as Omit<ReviewPicked, "at">[],
    { searchLimit: p.searchLimit, more: reviewShortcuts, brought: capturesOf },
    log,
  );
}

/** 개념마다 후보 수(문서·보고에 적는다) */
export const byConcept = (xs: readonly { concept: ReviewConcept }[]) =>
  Object.fromEntries(
    REVIEW_CONCEPTS.map((c) => [c, xs.filter((x) => x.concept === c).length]),
  ) as Record<ReviewConcept, number>;

/** 장면 고르기 전체: 후보 모으기, 굴려 보기로 거르기, 문제 조합 */
export function selectReview(
  p: ReviewSelectParams,
  log?: (line: string) => void,
) {
  const pool = collectReview(p, log);
  log?.(`판정 후보 ${pool.length}개 모음(${JSON.stringify(byConcept(pool))})`);
  const rolled = rollCandidates(
    p,
    pool.filter((c) => p.perConcept[c.concept] > 0),
    log,
  );
  log?.(
    `굴려 보기 기준을 넘은 후보 ${rolled.candidates.length}개(${JSON.stringify(byConcept(rolled.candidates))})`,
  );
  return {
    pool,
    passing: rolled.candidates,
    ...rolled.counts,
    ...pickReview(p, rolled.candidates, log),
  };
}
