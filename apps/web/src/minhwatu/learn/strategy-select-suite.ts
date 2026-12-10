// 시험 도우미(bench·단위 시험에서만 불러 쓴다): 민화투 기본 전략 「무엇을 먹을까」 장면 고르기 도구
// (docs/60-curriculum-minhwatu.md 4절 ⑥). 고르는 틀은 화투 공용 `Selector`(hwatu/learn/strategy-select-suite.ts)와 후보 모음에서
// 고르는 공용 틀(hwatu/learn/strategy-pool-suite.ts)이고, 장면(셋이서 첫 판 선의 차례)·판 흐름 판정·굴려 보기·고수 컴퓨터는
// 약 막기 단원 것(yak-select-suite.ts·yak-rollout-suite.ts)을 그대로 쓴다. 이 파일은 판정(strategy-quiz.ts)과 보기 꼴만 넘긴다.

import { collectWith, pickFromPool } from "@/hwatu/learn/strategy-pool-suite";
import {
  passesWith,
  type Selector,
  type SelectParams,
  type Picked as SharedPicked,
  type Split,
} from "@/hwatu/learn/strategy-select-suite";

import {
  FULL,
  knowingWithout,
  LESSON_CONCEPTS,
  lessonOf,
  naiveAllRight,
  PICK_MARGIN,
  pickMargin,
  pickWith,
  shortcutHits,
  slotSeed,
  splittingConcepts,
  TAUGHT_CONCEPTS,
  type TaughtConcept,
  valueWith,
} from "./strategy-quiz";
import {
  capturesOf,
  clearGap,
  MIN_GAP,
  type Move,
  movesOf,
  sameMove,
  type YakScene,
} from "./yak-quiz";
import { compareMoves } from "./yak-rollout-suite";
import { expertAgrees, playedScenes, sceneProblems } from "./yak-select-suite";

/** 그 수가 바닥 카드를 먹는가 */
export const takes = (scene: YakScene, m: Move) =>
  capturesOf(scene, m).length > 0;

/** 개념마다 아는 판정과 모르는 판정이 갈리는 곳(두 판정 모두 가름 폭이 넉넉하고, 두 수 모두 바닥 카드를 먹을 때만) */
export function splitsOf(scene: YakScene): Split<Move, TaughtConcept>[] {
  const moves = movesOf(scene);
  if (moves.length < 2) return [];
  if (pickMargin(scene, moves, FULL) < PICK_MARGIN) return [];
  const answer = moves[pickWith(scene, moves, FULL)] as Move;
  if (!takes(scene, answer)) return [];
  return TAUGHT_CONCEPTS.flatMap((concept) => {
    const k = knowingWithout(concept);
    if (pickMargin(scene, moves, k) < PICK_MARGIN) return [];
    const naive = moves[pickWith(scene, moves, k)] as Move;
    if (sameMove(naive, answer) || !takes(scene, naive)) return [];
    return [{ concept, answer, naive }];
  });
}

/** 보기 수: 셋(바닥 카드를 먹는 수가 둘뿐이면 둘) */
export const OPTION_COUNT = 3;
export const MIN_OPTIONS = 2;

/** 보기: 정답·모르는 판정의 수, 그다음은 바닥 카드를 먹는 다른 수 가운데 아는 판정 값이 큰 차례 */
export function optionsOf(
  scene: YakScene,
  split: Split<Move, TaughtConcept>,
): Move[] {
  const rest = movesOf(scene)
    .filter(
      (m) =>
        m.card !== split.answer.card &&
        m.card !== split.naive.card &&
        takes(scene, m),
    )
    .map((m) => ({ m, v: valueWith(scene, m, FULL) }))
    .sort((a, b) => b.v - a.v)
    .map(({ m }) => m)
    .filter((m, i, all) => all.findIndex((x) => x.card === m.card) === i);
  return [split.answer, split.naive, ...rest].slice(0, OPTION_COUNT);
}

/** 보기 꼴: 둘 이상, 모두 바닥 카드를 먹고, 먹을 바닥 카드를 고르는 수가 없다(「어느 카드를 낼까」만 묻는다) */
export function optionsOk(scene: YakScene, options: readonly Move[]): boolean {
  return (
    options.length >= MIN_OPTIONS &&
    options.every(
      (o) =>
        !o.target &&
        movesOf(scene).filter((m) => m.card === o.card).length === 1 &&
        takes(scene, o),
    )
  );
}

export type Picked = SharedPicked<YakScene, Move, TaughtConcept>;

export interface StrategySelectParams extends SelectParams {
  perConcept: Record<TaughtConcept, number>;
  /** 조합 고르기에서 후보 차례를 섞는 씨앗 */
  poolSeed: number;
}

/**
 * 기록(strategy-bench.json)을 만든 값: 둬 볼 판 수·첫 시드·굴릴 세계 수·개념마다 장면 수·조합을 섞는 씨앗.
 * 첫 시드는 약 막기 단원(70,000부터)과 겹치지 않게. 끝내기 다섯 + 채우기 다섯 = 문제 열. 「약 카드를 먹는 보기」 지름길을
 * 넣은 뒤로는 오답 보기도 약 카드를 먹는 장면이 섞여야 해 4만 판(후보 81개)으로는 조합이 없었고, 20만 판(후보 447개)을 둔다.
 * 그 뒤 「가져오는 카드」·「낼 카드 달」 지름길(채우기 정답이 모두 5월 띠를 가져왔다)을 더하자 여섯씩은 조합이 없어 다섯씩이다
 */
export const STRATEGY_SELECT: StrategySelectParams = {
  games: 200_000,
  seedStart: 90_000,
  worlds: 600,
  perConcept: { finish: 5, progress: 5 },
  poolSeed: 1,
};

/**
 * 장면 고르기: 화투 공용 틀로 기준을 넘는 장면을 모두 모으고(`collectWith`), 묶음 검사를 지나는 조합을 고른다
 * (`pickFromPool`, 한 판에서 하나만). 앞에서부터 바로 정하는 `selectWith`는 먼저 고른 문제가 한 지름길에 몰리면 뒤에
 * 그 지름길을 피하는 장면이 와도 묶음을 채우지 못한다(처음 4만 판에서 「띠를 고른다」·「낼 카드 점수가 가장 작은 보기」에
 * 몰려 개념마다 넷을 채우지 못했다)
 */
export function selectProblems(
  p: StrategySelectParams,
  log?: (line: string) => void,
): Picked[] {
  const sel = selector(p);
  const pool = collectWith(sel, playedScenes(p.games, p.seedStart), log);
  log?.(
    `후보 ${pool.length}개: ${TAUGHT_CONCEPTS.map((c) => `${c} ${pool.filter((x) => x.concept === c).length}`).join(", ")}`,
  );
  const picked = pickFromPool(sel, pool, p.poolSeed, log);
  if (!picked) throw new Error("묶음 검사를 지나는 조합이 없다");
  return picked;
}

/** 화투 공용 고르기 틀에 넘기는 셋 */
export function selector(
  p: StrategySelectParams,
): Selector<YakScene, Move, TaughtConcept> {
  return {
    concepts: TAUGHT_CONCEPTS,
    perConcept: (c) => p.perConcept[c],
    lessonOf,
    lessonTarget: (lesson) =>
      (LESSON_CONCEPTS[lesson] ?? []).reduce((n, c) => n + p.perConcept[c], 0),
    sceneProblems,
    splits: splitsOf,
    options: optionsOf,
    optionsOk: (options, s) => optionsOk(s, options),
    // 모든 개념(앞 단원 막기·죽은 약, 바닥에 둘 때 둘 포함) 가운데 그 하나만 모르면 정답을 못 고르는 개념
    splitting: (s, options) => splittingConcepts(s, options) as TaughtConcept[],
    shortcutHits,
    slotSeed,
    moves: movesOf,
    compare: (s, moves, game) =>
      compareMoves(s, moves, p.worlds, p.seedStart + game),
    // 풀이는 차이를 소수 첫째 자리로 보이니, 보인 값으로도 기준 점수를 넘어야 한다
    passes: (c, options) =>
      passesWith(
        c,
        options,
        sameMove,
        (g) => clearGap(g) && Math.round(g.diff * 10) / 10 > MIN_GAP,
      ),
    expertAgrees,
    naiveAllRight,
    conceptGroups: true,
  };
}
