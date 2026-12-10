// 시험 도우미(bench에서만 불러 쓴다): 민화투 기본 전략 「바닥에 둘 때」 장면 찾기(docs/60-curriculum-minhwatu.md M8).
// 고르는 틀은 「무엇을 먹을까」와 같은 화투 공용 `Selector`·후보 모음 틀이고, 판정(strategy-quiz.ts)·굴려 보기·고수 컴퓨터도 같다.
// 이 파일은 바닥에 두는 수만 보기로 쓰는 갈림과 보기 꼴, 둘이서·셋이서·넷이서 장면을 넘긴다.
//
// 지금은 문제를 고르지 못한다. 「내 약 카드 지키기」(keep) 묶음 넷을 만들 수 없음을 bench(floor.strength.ts)가 후보로 다시 센다
// (`keepBound`).

import { collectWith } from "@/hwatu/learn/strategy-pool-suite";
import {
  type PlayedScene,
  passesWith,
  type Selector,
  type Picked as SharedPicked,
  type Split,
} from "@/hwatu/learn/strategy-select-suite";

import {
  FLOOR_CONCEPTS,
  type FloorConcept,
  FULL,
  floorLessonOf,
  floorNaiveAllRight,
  floorShortcutHits,
  floorSlotSeed,
  knowingWithout,
  PICK_MARGIN,
  pickMargin,
  pickWith,
  splittingConcepts,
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

/** 그 수가 바닥에 카드를 두는가(먹을 바닥 카드가 없다) */
export const places = (scene: YakScene, m: Move) =>
  capturesOf(scene, m).length === 0;

/** 개념마다 아는 판정과 모르는 판정이 갈리는 곳(두 판정 모두 가름 폭이 넉넉하고, 두 수 모두 바닥에 둘 때만) */
export function floorSplitsOf(scene: YakScene): Split<Move, FloorConcept>[] {
  const moves = movesOf(scene);
  if (moves.filter((m) => places(scene, m)).length < 2) return [];
  if (pickMargin(scene, moves, FULL) < PICK_MARGIN) return [];
  const answer = moves[pickWith(scene, moves, FULL)] as Move;
  if (!places(scene, answer)) return [];
  return FLOOR_CONCEPTS.flatMap((concept) => {
    const k = knowingWithout(concept);
    if (pickMargin(scene, moves, k) < PICK_MARGIN) return [];
    const naive = moves[pickWith(scene, moves, k)] as Move;
    if (sameMove(naive, answer) || !places(scene, naive)) return [];
    return [{ concept, answer, naive }];
  });
}

/** 보기 수: 셋(바닥에 두는 수가 둘뿐이면 둘) */
export const FLOOR_OPTION_COUNT = 3;
export const FLOOR_MIN_OPTIONS = 2;

/** 보기: 정답·모르는 판정의 수, 그다음은 바닥에 두는 다른 수 가운데 아는 판정 값이 큰 차례 */
export function floorOptionsOf(
  scene: YakScene,
  split: Split<Move, FloorConcept>,
): Move[] {
  const rest = movesOf(scene)
    .filter(
      (m) =>
        m.card !== split.answer.card &&
        m.card !== split.naive.card &&
        places(scene, m),
    )
    .map((m) => ({ m, v: valueWith(scene, m, FULL) }))
    .sort((a, b) => b.v - a.v)
    .map(({ m }) => m);
  return [split.answer, split.naive, ...rest].slice(0, FLOOR_OPTION_COUNT);
}

/** 보기 꼴: 둘 이상, 모두 바닥에 둔다(「어느 카드를 바닥에 둘까」만 묻는다) */
export function floorOptionsOk(
  scene: YakScene,
  options: readonly Move[],
): boolean {
  return (
    options.length >= FLOOR_MIN_OPTIONS &&
    options.every((o) => !o.target && places(scene, o))
  );
}

export type FloorPicked = SharedPicked<YakScene, Move, FloorConcept>;
export type FloorCandidate = Omit<FloorPicked, "at">;

export interface FloorSelectParams {
  /** 인원마다 둬 볼 판 수와 첫 시드(시드가 겹치지 않게) */
  tables: readonly { players: 2 | 3 | 4; games: number; seedStart: number }[];
  worlds: number;
  perConcept: Record<FloorConcept, number>;
}

/**
 * 찾아본 값: 인원마다 둬 볼 판 수와 첫 시드, 굴릴 세계 수, 개념마다 장면 수(단원 여덟 = 개념마다 넷).
 * 첫 시드는 약 막기(70,000부터)·무엇을 먹을까(90,000부터)와 겹치지 않게 인원마다 따로 둔다
 */
export const FLOOR_SELECT: FloorSelectParams = {
  tables: [
    { players: 2, games: 100_000, seedStart: 400_000 },
    { players: 3, games: 100_000, seedStart: 500_000 },
    { players: 4, games: 100_000, seedStart: 600_000 },
  ],
  worlds: 600,
  perConcept: { feed: 4, keep: 4 },
};

/** 인원마다 고정 씨앗으로 둔 판의 선 차례 장면. 판 번호는 그 판의 시드(인원끼리 겹치지 않아 굴려 보기 씨앗으로 쓴다) */
export function* floorScenes(
  tables: FloorSelectParams["tables"],
): Generator<PlayedScene<YakScene>> {
  for (const t of tables)
    for (const p of playedScenes(t.games, t.seedStart, t.players))
      yield { ...p, game: t.seedStart + p.game };
}

/** 화투 공용 고르기 틀에 넘기는 셋. 굴려 보기 씨앗은 판 번호(그 판의 시드) */
export function floorSelector(
  p: FloorSelectParams,
): Selector<YakScene, Move, FloorConcept> {
  return {
    concepts: FLOOR_CONCEPTS,
    perConcept: (c) => p.perConcept[c],
    lessonOf: floorLessonOf,
    lessonTarget: () => FLOOR_CONCEPTS.reduce((n, c) => n + p.perConcept[c], 0),
    sceneProblems,
    splits: floorSplitsOf,
    options: floorOptionsOf,
    optionsOk: (options, s) => floorOptionsOk(s, options),
    splitting: (s, options) => splittingConcepts(s, options) as FloorConcept[],
    shortcutHits: floorShortcutHits,
    slotSeed: floorSlotSeed,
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
    naiveAllRight: floorNaiveAllRight,
    conceptGroups: true,
  };
}

/** 후보 모으기: 판정·개념 짝·보기 꼴·굴려 보기 기준을 지나는 장면 모두(공용 `collectWith`) */
export function collectFloor(
  p: FloorSelectParams,
  log?: (line: string) => void,
): FloorCandidate[] {
  return collectWith(floorSelector(p), floorScenes(p.tables), log);
}

/** keep 묶음이 막히는 두 지름길 */
export const KEEP_BLOCKERS = ["고른다 animal", "피한다 ribbon"] as const;

/**
 * keep 묶음 넷을 만들 수 없음을 보이는 하한. 묶음은 두 개념을 모두 모르는 판정이 반 넘게 틀려야 하니(맞힌 수 < 넷 ÷ 2) 그
 * 판정이 맞히는 후보는 넷 가운데 하나까지다. 후보 하나에서 두 지름길(`KEEP_BLOCKERS`)이 맞힐 기대값의 합을 `sum`이라 하면,
 * 넷의 합은 적어도 (그 판정이 틀리는 후보의 `sum` 최솟값) × 3 + (모든 후보의 최솟값)이다. 두 지름길이 저마다 넷의 3분의 2
 * 미만이려면 합이 8/3 × 2 미만이어야 하니, 하한이 그 이상이면 어떤 넷도 묶음 검사를 지나지 못한다
 */
export function keepBound(pool: readonly FloorCandidate[]): {
  wrongMin: number;
  anyMin: number;
  bound: number;
  limit: number;
} {
  const keep = pool.filter((c) => c.concept === "keep");
  const sum = (c: FloorCandidate) => {
    const h = floorShortcutHits([
      { options: c.options, at: 0, scene: c.scene },
    ]);
    return KEEP_BLOCKERS.reduce((n, k) => n + (h.get(k) ?? 0), 0);
  };
  const wrong = keep.filter((c) => !floorNaiveAllRight(c.scene, c.options));
  const wrongMin = Math.min(...wrong.map(sum));
  const anyMin = Math.min(...keep.map(sum));
  const n = FLOOR_SELECT.perConcept.keep;
  return {
    wrongMin,
    anyMin,
    bound: wrongMin * (n - 1) + anyMin,
    limit: ((n * 2) / 3) * KEEP_BLOCKERS.length,
  };
}
