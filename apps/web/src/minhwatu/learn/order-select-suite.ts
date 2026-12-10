// 시험 도우미(bench·단위 시험에서만 불러 쓴다): 민화투 「광 먼저냐 약 먼저냐」 장면 고르기(docs/60-curriculum-minhwatu.md M11).
// 굴려 보기·고수 컴퓨터·후보 모으기는 「무엇을 먹을까」·「바닥에 둘 때」와 같은 화투 공용 틀이다. 이 파일은 판정(order-quiz.ts)의
// 갈림과 보기 꼴, 같은 단원 두 개념이 부딪히는 장면 빼기, 문제 조합 찾기(화투 공용 `pickCombo`)를 넘긴다.

import { pickCombo } from "@/hwatu/learn/strategy-combo-suite";
import { collectWith } from "@/hwatu/learn/strategy-pool-suite";
import {
  type PlayedScene,
  passesWith,
  type Selector,
  type Picked as SharedPicked,
  type Split,
} from "@/hwatu/learn/strategy-select-suite";

import {
  FULL,
  gainWith,
  knowingWithout,
  ORDER_CONCEPTS,
  type OrderConcept,
  orderLessonOf,
  orderNaiveAllRight,
  orderShortcutHits,
  orderShortcuts,
  orderSlotSeed,
  PICK_MARGIN,
  pickMargin,
  pickWith,
  splittingConcepts,
  stealChance,
  takenMonth,
  valueWith,
} from "./order-quiz";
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
import {
  expertAgrees,
  optionsOk,
  playedScenes,
  sceneProblems,
} from "./yak-select-suite";

/** 그 수가 바닥 카드를 먹는가 */
const takes = (scene: YakScene, m: Move) =>
  capturesOf(scene, m).some((id) => id !== m.card);

/** 개념마다 아는 판정과 모르는 판정이 갈리는 곳(두 판정 모두 가름 폭이 넉넉하고, 두 수 모두 바닥 카드를 먹을 때만) */
export function orderSplitsOf(scene: YakScene): Split<Move, OrderConcept>[] {
  const moves = movesOf(scene).filter((m) => !m.target && takes(scene, m));
  if (moves.length < 2) return [];
  if (pickMargin(scene, moves, FULL) < PICK_MARGIN) return [];
  const answer = moves[pickWith(scene, moves, FULL)] as Move;
  return ORDER_CONCEPTS.flatMap((concept) => {
    const k = knowingWithout(concept);
    if (pickMargin(scene, moves, k) < PICK_MARGIN) return [];
    const naive = moves[pickWith(scene, moves, k)] as Move;
    if (sameMove(naive, answer)) return [];
    return [{ concept, answer, naive }];
  });
}

/** 보기 수: 셋(바닥 카드를 먹는 수가 둘뿐이면 둘) */
export const ORDER_OPTION_COUNT = 3;

/**
 * 보기: 정답·모르는 판정의 수, 그다음은 바닥 카드를 먹는 다른 수 가운데 아는 판정 값이 큰 차례. 보기마다 먹는 바닥 카드의
 * 달이 달라야 한다(같은 달을 먹는 두 보기는 하나를 미루는 판단이 아니다). 정답·모르는 판정의 수가 같은 달이면 빈 보기
 */
export function orderOptionsOf(
  scene: YakScene,
  split: Split<Move, OrderConcept>,
): Move[] {
  const months = [split.answer, split.naive].map((m) => takenMonth(scene, m));
  if (months[0] === months[1]) return [];
  const rest = movesOf(scene)
    .filter((m) => !m.target && takes(scene, m))
    .map((m) => ({ m, v: valueWith(scene, m, FULL) }))
    .sort((a, b) => b.v - a.v)
    .map(({ m }) => m)
    .filter((m) => {
      const month = takenMonth(scene, m);
      if (months.includes(month)) return false;
      months.push(month);
      return true;
    });
  return [split.answer, split.naive, ...rest].slice(0, ORDER_OPTION_COUNT);
}

/** 보기 꼴: 둘 이상, 모두 고르기 칸 없이 바닥 카드를 먹고(약 막기 단원과 같은 꼴), 먹는 바닥 카드의 달이 모두 다르다 */
export function orderOptionsOk(
  scene: YakScene,
  options: readonly Move[],
): boolean {
  const months = options.map((m) => takenMonth(scene, m));
  return (
    optionsOk(scene, options) &&
    months.every((m) => m !== null) &&
    new Set(months).size === options.length
  );
}

/** 그 수의 바닥 카드를 미뤄도 안전한가(아는 판정의 빼앗길 확률이 0) */
export const safeToDefer = (scene: YakScene, m: Move) =>
  stealChance(scene, m, FULL) < 1e-12;

/**
 * 같은 단원 두 개념이 서로 다른 보기를 가리키는가. 설명 쪽의 두 규칙을 따로 쓴 풀이로 본다.
 * - 「미뤄도 안전한 카드는 미룬다」: 미뤄도 안전한 보기는 고르지 않는다. 안전하지 않은 보기가 하나뿐이면 그 보기를 가리킨다
 * - 「빼앗길 확률」: 빼앗길 수 있는 보기 가운데 미루면 잃을 값(얻을 값 × 확률)이 가장 큰 보기를 가리킨다
 * 둘이 가리키는 보기가 있고 서로 다르거나, 어느 하나라도 정답이 아닌 보기를 가리키면 부딪힌다
 */
export function conflicts(scene: YakScene, options: readonly Move[]): boolean {
  const atRisk = options.flatMap((m, i) => (safeToDefer(scene, m) ? [] : [i]));
  const safePoint = atRisk.length === 1 ? atRisk[0] : undefined;
  let oddsPoint: number | undefined;
  let best = -Infinity;
  for (const i of atRisk) {
    const m = options[i] as Move;
    const v = gainWith(scene, m, FULL) * stealChance(scene, m, FULL);
    if (v > best + 1e-9) {
      best = v;
      oddsPoint = i;
    }
  }
  const points = [safePoint, oddsPoint].filter(
    (x): x is number => x !== undefined,
  );
  return points.some((x) => x !== 0);
}

export type OrderPicked = SharedPicked<YakScene, Move, OrderConcept>;
export type OrderCandidate = Omit<OrderPicked, "at">;

export interface OrderSelectParams {
  /** 둬 볼 판 수와 첫 시드(셋이서, 다른 단원과 겹치지 않게) */
  games: number;
  seedStart: number;
  worlds: number;
  /** 개념마다 문제 수 */
  perConcept: Record<OrderConcept, number>;
  /** 문제 조합 찾기에서 볼 부분 조합 수의 상한 */
  searchLimit: number;
}

/**
 * 기록(order-bench.json)을 만든 값. 첫 시드는 약 막기(70,000)·무엇을 먹을까(90,000)·바닥에 둘 때(400,000~)와 겹치지 않게 둔다
 */
export const ORDER_SELECT: OrderSelectParams = {
  games: 40_000,
  seedStart: 700_000,
  worlds: 600,
  perConcept: { safe: 4, odds: 4 },
  searchLimit: 200_000_000,
};

/** 셋이서 고정 씨앗으로 둔 판의 선 차례 장면. 판 번호는 그 판의 시드(굴려 보기 씨앗으로 쓴다) */
export function* orderScenes(
  p: Pick<OrderSelectParams, "games" | "seedStart">,
): Generator<PlayedScene<YakScene>> {
  for (const s of playedScenes(p.games, p.seedStart))
    yield { ...s, game: p.seedStart + s.game };
}

/** 화투 공용 고르기 틀에 넘기는 셋 */
export function orderSelector(
  p: OrderSelectParams,
): Selector<YakScene, Move, OrderConcept> {
  const total = ORDER_CONCEPTS.reduce((n, c) => n + p.perConcept[c], 0);
  return {
    concepts: ORDER_CONCEPTS,
    perConcept: (c) => p.perConcept[c],
    lessonOf: orderLessonOf,
    lessonTarget: () => total,
    sceneProblems,
    splits: orderSplitsOf,
    options: orderOptionsOf,
    optionsOk: (options, s) => orderOptionsOk(s, options),
    // 앞 단원 개념도 함께 낸다: 공용 틀은 이 목록이 그 문제의 개념 하나뿐인 장면만 쓴다
    splitting: (s, options) => splittingConcepts(s, options) as OrderConcept[],
    shortcutHits: orderShortcutHits,
    slotSeed: orderSlotSeed,
    moves: movesOf,
    compare: (s, moves, game) => compareMoves(s, moves, p.worlds, game),
    passes: (c, options) =>
      passesWith(
        c,
        options,
        sameMove,
        (g) => clearGap(g) && Math.round(g.diff * 10) / 10 > MIN_GAP,
      ),
    expertAgrees,
    naiveAllRight: (s, options) => orderNaiveAllRight(s, options),
    conceptGroups: true,
  };
}

/** 후보 모으기: 판정·개념 짝·보기 꼴·굴려 보기 기준을 지나는 장면 모두(공용 `collectWith`) */
export function collectOrder(
  p: OrderSelectParams,
  log?: (line: string) => void,
): OrderCandidate[] {
  return collectWith(orderSelector(p), orderScenes(p), log);
}

/** 후보를 찾아보는 차례를 정하는 흔한 지름길(덜 맞히는 후보부터 보면 묶음 검사를 지나는 조합에 빨리 닿는다) */
export const ORDER_COMMON_SHORTCUTS = [
  "먹는 카드 점수가 가장 큰 보기",
  "가져오는 카드 점수가 가장 큰 보기",
  "약 카드를 먹는 보기",
  "가져오는 카드 종류 고른다 gwang",
] as const;

const commonHits = (c: OrderCandidate) => {
  const h = orderShortcutHits([{ options: c.options, at: 0, scene: c.scene }]);
  return ORDER_COMMON_SHORTCUTS.reduce((n, k) => n + (h.get(k) ?? 0), 0);
};

/** 문제 조합 찾기: 부딪히는 장면을 빼고, 흔한 지름길을 덜 맞히는 차례(같으면 판·차례)로 공용 `pickCombo` */
export function pickOrder(
  p: OrderSelectParams,
  pool: readonly OrderCandidate[],
  log?: (line: string) => void,
) {
  const kept = pool.filter((c) => !conflicts(c.scene, c.options));
  log?.(
    `후보 ${pool.length}개 가운데 두 개념이 부딪히는 장면 ${pool.length - kept.length}개를 뺌`,
  );
  const score = new Map(kept.map((c) => [c, commonHits(c)]));
  const cands = [...kept].sort(
    (a, b) =>
      (score.get(a) ?? 0) - (score.get(b) ?? 0) ||
      a.game - b.game ||
      a.turn - b.turn,
  );
  return {
    conflicted: pool.length - kept.length,
    ...pickCombo(
      orderSelector(p),
      cands,
      {
        searchLimit: p.searchLimit,
        more: orderShortcuts,
        brought: capturesOf,
      },
      log,
    ),
  };
}

/** 장면 고르기 전체: 후보 모으기, 문제 조합 */
export function selectOrder(
  p: OrderSelectParams,
  log?: (line: string) => void,
) {
  let seen = 0;
  const pool = collectOrder(p, (line) => {
    if (++seen % 100 === 0)
      log?.(`후보 모으는 중: 굴려 본 장면 ${seen}개, ${line}`);
  });
  log?.(
    `후보 ${pool.length}개 모음(${ORDER_CONCEPTS.map((c) => `${c} ${pool.filter((x) => x.concept === c).length}`).join(", ")})`,
  );
  return { pool, ...pickOrder(p, pool, log) };
}
