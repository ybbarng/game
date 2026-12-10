// 시험 도우미(bench·단위 시험에서만 불러 쓴다): 민화투 「광 먼저냐 약 먼저냐」 장면 고르기(docs/60-curriculum-minhwatu.md M11).
// 굴려 보기·고수 컴퓨터·후보 모으기는 「무엇을 먹을까」·「바닥에 둘 때」와 같은 화투 공용 틀이다. 이 파일은 판정(order-quiz.ts)의
// 갈림과 보기 꼴, 같은 단원 다른 개념과 부딪혀 빠지는 장면 세기, 문제 조합 찾기(화투 공용 `pickCombo`)를 넘긴다.

import type { Month } from "@game/hwatu";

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
  greedyPick,
  handIn,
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
  pilesIn,
  splittingConcepts,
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
  concept?: OrderConcept,
): boolean {
  const months = options.map((m) => takenMonth(scene, m));
  if (
    !optionsOk(scene, options) ||
    months.some((m) => m === null) ||
    new Set(months).size !== options.length
  )
    return false;
  // 빼앗길 수 있는지 보지 않고 얻을 값만 보는 풀이(「무엇을 먹을까」 판정)는 틀린다: 이 단원 문제는 모두 미뤄도 되는지로 갈린다
  if (greedyPick(scene, options) === 0) return false;
  if (!concept) return true;
  // 그 개념의 곳(내 손패·먹은 패)에 둘째 보기(모르는 판정의 수)가 먹을 달 카드가 정답 달보다 많다: 풀이가 그 차이를 짚는다
  const [a, n] = months as Month[];
  const count = concept === "hand" ? handIn : pilesIn;
  return count(scene, n as Month) > count(scene, a as Month);
}

/**
 * 같은 단원의 다른 개념과 부딪히는가: 그 개념 말고 이 단원의 다른 개념 하나만 모르는 판정도 정답을 가름 폭 넘게 고르지
 * 못한다(그 오개념이 다른 보기를 가리킨다). 공용 틀은 이런 장면을 개념 짝 검사에서 빼니, 몇 개를 뺐는지 세는 데 쓴다
 */
export function clashes(
  scene: YakScene,
  options: readonly Move[],
  concept: OrderConcept,
): OrderConcept[] {
  return splittingConcepts(scene, options).filter(
    (c): c is OrderConcept =>
      c !== concept && (ORDER_CONCEPTS as readonly string[]).includes(c),
  );
}

/**
 * 판정이 개념으로 가르는 장면 가운데, 같은 단원 다른 개념과 부딪혀 빠지는 장면 수(개념마다). 굴려 보기 없이 판정만으로 센다
 */
export function clashCounts(
  scenes: Iterable<PlayedScene<YakScene>>,
): Record<OrderConcept, { split: number; clashed: number }> {
  const out = Object.fromEntries(
    ORDER_CONCEPTS.map((c) => [c, { split: 0, clashed: 0 }]),
  ) as Record<OrderConcept, { split: number; clashed: number }>;
  for (const s of scenes) {
    if (sceneProblems(s.scene).length > 0) continue;
    for (const split of orderSplitsOf(s.scene)) {
      const options = orderOptionsOf(s.scene, split);
      if (!orderOptionsOk(s.scene, options, split.concept)) continue;
      const tally = out[split.concept];
      tally.split++;
      if (clashes(s.scene, options, split.concept).length > 0) tally.clashed++;
    }
  }
  return out;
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
  perConcept: { hand: 4, piles: 4 },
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
    optionsOk: (options, s, concept) => orderOptionsOk(s, options, concept),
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

/** 문제 조합 찾기: 흔한 지름길을 덜 맞히는 차례(같으면 판·차례)로 공용 `pickCombo` */
export function pickOrder(
  p: OrderSelectParams,
  pool: readonly OrderCandidate[],
  log?: (line: string) => void,
) {
  const score = new Map(pool.map((c) => [c, commonHits(c)]));
  const cands = [...pool].sort(
    (a, b) =>
      (score.get(a) ?? 0) - (score.get(b) ?? 0) ||
      a.game - b.game ||
      a.turn - b.turn,
  );
  return {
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

/** 장면 고르기 전체: 부딪혀 빠지는 장면 세기, 후보 모으기, 문제 조합 */
export function selectOrder(
  p: OrderSelectParams,
  log?: (line: string) => void,
) {
  const clashed = clashCounts(orderScenes(p));
  log?.(`같은 단원 다른 개념과 부딪혀 빠지는 장면 ${JSON.stringify(clashed)}`);
  let seen = 0;
  const pool = collectOrder(p, (line) => {
    if (++seen % 100 === 0)
      log?.(`후보 모으는 중: 굴려 본 장면 ${seen}개, ${line}`);
  });
  log?.(
    `후보 ${pool.length}개 모음(${ORDER_CONCEPTS.map((c) => `${c} ${pool.filter((x) => x.concept === c).length}`).join(", ")})`,
  );
  return { pool, clashed, ...pickOrder(p, pool, log) };
}
