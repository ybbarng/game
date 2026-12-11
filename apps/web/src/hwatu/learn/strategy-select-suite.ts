// 시험 도우미(장면 고르기 도구·bench·단위 시험에서만 불러 쓴다): 화투 「전략」 문제의 컴퓨터 비교와 장면 고르기 틀.
// 고스톱 기본 전략(gostop/learn/strategy-*-suite.ts)과 민화투 약 막기·죽은 약(minhwatu/learn/yak-*-suite.ts)이 함께 쓴다.
//
// 컴퓨터 비교(docs/60-curriculum-gostop.md 1절): 후보 수마다 못 본 카드를 같은 씨앗으로 여러 번 채우고(채움 하나를 「세계」라
// 한다), 그 수를 둔 뒤 판 끝까지 모든 자리를 중수가 수를 고르는 방법으로 둬 본다. 모든 후보가 같은 세계·같은 굴림 씨앗을
// 쓰므로 차이의 표준오차는 세계마다 낸 두 후보의 점수 차이로 잰다. 채우기·두기·굴리기는 게임이 넘긴다.
//
// 장면 고르기: 컴퓨터끼리 둔 판의 장면을 차례로 보며
// 1. 실제 판에서 나올 수 있는 장면만(게임이 넘긴 판정, 화투 공용 판정 `realism.ts`를 거친다)
// 2. 개념마다 「모든 개념을 아는 판정」과 「그 개념만 모르는 판정」이 다른 수를 고르는 곳을 찾고
// 3. 보기를 정해, 그 개념 말고 다른 개념만 모르는 판정은 정답을 고르는 장면만(문제는 이름 붙인 개념 하나로만 갈린다)
// 4. 이 문제를 더해도 단원의 어느 지름길 풀이(고를 수 있는 보기 모두로 센 기대값)도 다 골랐을 때 3분의 1 넘게 틀리고,
//    단원 정답 화면 자리를 공용 셈(`tutorial/answer-slots.ts`)으로 다시 정할 수 있는 장면만(`lessonSlots`, 차례 지름길이
//    가장 덜 맞히는 섞기, 자리는 기록에 남긴다)
// 5. 모든 수를 굴려 아는 판정의 수가 평균 1등이고 다른 보기보다 기준 넘게 나은 장면만
// 6. 고수 컴퓨터가 같은 수를 고르는 장면만 남긴다.

import { createRng, nextInt, type RngState } from "@game/core/rng";

import {
  answerSlotsBest,
  sequenceMaxHits,
  slotFaults,
} from "@/tutorial/answer-slots";

import {
  type CardMove,
  type ShortcutProblem,
  shortcutOk,
} from "./strategy-pick";

/* ───────────────────────── 컴퓨터 비교 ───────────────────────── */

/** 판 한 번의 결과(내 자리) */
export interface Outcome {
  /** 판 정산에서 내 점수 변화 */
  delta: number;
  win: boolean;
  /** 내가 지며 박을 썼다(박이 없는 게임은 늘 false) */
  bak: boolean;
}

/** 후보 하나의 굴려 보기 결과 */
export interface MoveStat<M> {
  move: M;
  /** 굴려 보기 평균(내 점수) */
  mean: number;
  /** 평균의 표준오차 */
  se: number;
  /** 이긴 판의 몫 */
  win: number;
  /** 박을 쓴 판의 몫 */
  bak: number;
}

/** 두 후보의 차이(세계마다 낸 점수 차이) */
export interface Gap {
  /** 평균 차이(1등 − 이 후보) */
  diff: number;
  /** 차이의 표준오차 */
  se: number;
}

export interface Comparison<M> {
  /** 굴린 세계 수와 씨앗 */
  worlds: number;
  seed: number;
  stats: MoveStat<M>[];
  /** 평균이 가장 큰 후보 */
  best: number;
  /** 후보마다 1등과의 차이(1등 자신은 0) */
  gaps: Gap[];
}

/** 게임이 넘기는 굴려 보기 셋: 못 본 카드 채우기, 내 수 두기, 판 끝까지 두기 */
export interface Roller<M, W, S> {
  world: (rng: RngState) => W;
  apply: (world: W, move: M) => S;
  rollout: (state: S, rng: RngState) => Outcome;
}

const meanSe = (xs: readonly number[]) => {
  const n = xs.length;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const varr = xs.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1);
  return { mean, se: Math.sqrt(varr / n) };
};

/** 후보 수마다 세계별 결과: `deltas[i][w]`는 수 i를 세계 w에서 둔 점수, 이기거나 박을 쓴 세계 수 */
export interface WorldResults {
  deltas: number[][];
  wins: number[];
  baks: number[];
}

/**
 * 후보 수들을 같은 세계로 굴린 세계별 결과. 결정적이다(세계 w의 난수는 `seed`와 w로 정하고, 모든 후보가 같은 세계·같은 굴림
 * 씨앗을 쓴다). 두 후보의 차이는 세계마다 낸 점수 차이로 잴 수 있다
 */
export function rollWorlds<M, W, S>(
  roller: Roller<M, W, S>,
  moves: readonly M[],
  worlds: number,
  seed: number,
): WorldResults {
  const deltas: number[][] = moves.map(() => []);
  const wins = moves.map(() => 0);
  const baks = moves.map(() => 0);
  for (let w = 0; w < worlds; w++) {
    const rng = createRng((seed * 7919 + w * 104729) >>> 0);
    const world = roller.world(rng);
    const rollSeed = nextInt(rng, 2 ** 31);
    for (const [i, move] of moves.entries()) {
      const o = roller.rollout(roller.apply(world, move), createRng(rollSeed));
      deltas[i]?.push(o.delta);
      if (o.win) wins[i] = (wins[i] ?? 0) + 1;
      if (o.bak) baks[i] = (baks[i] ?? 0) + 1;
    }
  }
  return { deltas, wins, baks };
}

/** 두 후보의 세계별 점수 차이(a − b)의 평균과 표준오차 */
export const pairGap = (a: readonly number[], b: readonly number[]): Gap => {
  const g = meanSe(a.map((x, w) => x - (b[w] ?? 0)));
  return { diff: g.mean, se: g.se };
};

/** 후보 수들을 같은 세계로 굴려 견준다(`rollWorlds`의 결과를 후보마다 평균과 1등과의 차이로 묶는다) */
export function compareWith<M, W, S>(
  roller: Roller<M, W, S>,
  moves: readonly M[],
  worlds: number,
  seed: number,
): Comparison<M> {
  return summarize(moves, rollWorlds(roller, moves, worlds, seed), seed);
}

/** 세계별 결과를 후보마다 평균·표준오차·이긴 몫과 1등과의 차이로 묶는다 */
export function summarize<M>(
  moves: readonly M[],
  { deltas, wins, baks }: WorldResults,
  seed: number,
): Comparison<M> {
  const worlds = deltas[0]?.length ?? 0;
  const stats = moves.map((move, i) => ({
    move,
    ...meanSe(deltas[i] ?? []),
    win: (wins[i] ?? 0) / worlds,
    bak: (baks[i] ?? 0) / worlds,
  }));
  let best = 0;
  for (const [i, s] of stats.entries())
    if (s.mean > (stats[best] as MoveStat<M>).mean) best = i;
  const top = deltas[best] ?? [];
  return {
    worlds,
    seed,
    stats,
    best,
    gaps: deltas.map((d) => pairGap(top, d)),
  };
}

/** 굴려 보기 기준: 정답(보기 0번)이 모든 수 가운데 1등이고, 보기의 다른 수보다 기준(`clear`) 넘게 낫다 */
export function passesWith<M>(
  c: Comparison<M>,
  options: readonly M[],
  same: (a: M, b: M) => boolean,
  clear: (g: Gap) => boolean,
): boolean {
  const best = c.stats[c.best]?.move;
  if (best === undefined || !options[0] || !same(best, options[0]))
    return false;
  return options.slice(1).every((o) => {
    const i = c.stats.findIndex((s) => same(s.move, o));
    const g = c.gaps[i];
    return g !== undefined && clear(g);
  });
}

/* ───────────────────────── 장면 고르기 ───────────────────────── */

/** 둬 본 판의 장면 하나 */
export interface PlayedScene<S> {
  game: number;
  /** 내 몇째 차례인지(0부터) */
  turn: number;
  scene: S;
}

/** 판정이 그 개념으로 가르는 곳: 아는 판정의 수와 그 개념만 모르는 판정의 수 */
export interface Split<M, C> {
  concept: C;
  answer: M;
  naive: M;
}

/** 고른 장면 */
export interface Picked<S, M, C> {
  game: number;
  turn: number;
  concept: C;
  scene: S;
  /** 보기(0번 정답, 1번 그 개념만 모르는 판정이 고른 수, 나머지는 판정 값 차례) */
  options: M[];
  /** 정답(0번 보기)을 둘 화면 자리(`lessonSlots`가 단원마다 정한다) */
  at: number;
  /** 그 장면의 모든 수와 굴려 보기 결과(1등이 정답) */
  comparison: Comparison<M>;
}

/** 게임이 넘기는 장면 고르기 셋 */
export interface Selector<S, M extends CardMove, C extends string> {
  concepts: readonly C[];
  /** 개념마다 고를 장면 수 */
  perConcept: (c: C) => number;
  /** 개념을 가르치는 단원과 그 단원 문제 수(지름길 셈의 분모) */
  lessonOf: (c: C) => string;
  lessonTarget: (lesson: string) => number;
  /** 실제 판에서 나올 수 없는 곳(없으면 빈 배열) */
  sceneProblems: (scene: S) => string[];
  /** 개념마다 아는 판정과 모르는 판정이 갈리는 곳(판정 가름 폭이 넉넉할 때만) */
  splits: (scene: S) => Split<M, C>[];
  /** 보기: 정답·모르는 판정의 수, 그다음은 아는 판정 값이 큰 차례 */
  options: (scene: S, split: Split<M, C>) => M[];
  /** 보기 꼴이 문제로 쓸 만한가(보기 수, 고르기 칸 없음, 개념마다 더 보는 것 등) */
  optionsOk: (options: readonly M[], scene: S, concept: C) => boolean;
  /** 그 보기에서 판정을 정답 아닌 보기로 돌리는 개념 모두 */
  splitting: (scene: S, options: readonly M[]) => C[];
  /** 단원 문제에서 지름길마다 맞힌 수 */
  shortcutHits: (
    problems: readonly ShortcutProblem<M, S>[],
  ) => Map<string, number>;
  /** 그 장면의 모든 수 */
  moves: (scene: S) => M[];
  /** 모든 수를 굴려 견준다 */
  compare: (scene: S, moves: readonly M[], game: number) => Comparison<M>;
  /** 굴려 보기 기준(개념마다 더 보는 것이 있으면 함께) */
  passes: (c: Comparison<M>, options: readonly M[], concept: C) => boolean;
  /** 고수 컴퓨터가 정답과 같은 수를 고르는가 */
  expertAgrees: (scene: S, answer: M) => boolean;
  /**
   * 그 문제(개념 `concept`)를 가르치는 단원의 개념을 모두 모르는 판정이 정답(보기 0번)을 고르는가.
   * 주면 묶음마다 이 판정이 반 넘게 틀리게 고른다
   */
  naiveAllRight?: (scene: S, options: readonly M[], concept: C) => boolean;
  /** 단원 묶음에 더해 개념마다의 문제 묶음에도 지름길·모두 모르는 판정 검사를 한다 */
  conceptGroups?: boolean;
  /** 단원의 정답 화면 자리를 정하는 씨앗(공용 `answerSlotsWhere`) */
  slotSeed: (lesson: string) => string;
}

/* ───────────────────────── 문제 묶음 검사 ───────────────────────── */

/** 묶음 검사에 넣는 문제 하나(기록 보기, 정답 화면 자리, 장면, 개념) */
export interface GroupProblem<M extends CardMove, S, C>
  extends ShortcutProblem<M, S> {
  concept: C;
}

/** 묶음 검사에 쓰는 셋(장면 고르기 도구와 단원 시험이 함께 쓴다) */
export type GroupRules<S, M extends CardMove, C extends string> = Pick<
  Selector<S, M, C>,
  | "lessonOf"
  | "lessonTarget"
  | "perConcept"
  | "shortcutHits"
  | "naiveAllRight"
  | "conceptGroups"
  | "slotSeed"
>;

/**
 * 문제 묶음(단원, `conceptGroups`면 개념마다의 묶음도)에서 걸리는 곳. 없으면 빈 배열.
 * - 어느 지름길 풀이도 묶음 문제 수의 3분의 1 넘게 틀린다(맞힌 수 < 문제 수 × 2/3)
 * - 단원 개념을 모두 모르는 판정은 묶음 문제의 반 넘게 틀린다(맞힌 수 < 문제 수 / 2)
 * - 단원의 정답 화면 자리는 고르고 차례 지름길(앞 문제 정답 자리와 같음, 일정한 칸 이동)로 찍어도 3분의 1 넘게 틀린다(공용 `slotFaults`)
 * 분모는 묶음이 다 찼을 때의 문제 수다(차례 지름길은 지금 문제 수 − 1)
 */
export function groupFaults<S, M extends CardMove, C extends string>(
  problems: readonly GroupProblem<M, S, C>[],
  rules: GroupRules<S, M, C>,
  /** 정답 화면 자리 검사도 한다(자리를 아직 정하지 않았으면 false) */
  slots = true,
): string[] {
  const groups = new Map<
    string,
    { target: number; members: GroupProblem<M, S, C>[] }
  >();
  const add = (name: string, target: number, p: GroupProblem<M, S, C>) => {
    const g = groups.get(name) ?? { target, members: [] };
    g.members.push(p);
    groups.set(name, g);
  };
  for (const p of problems) {
    const lesson = rules.lessonOf(p.concept);
    add(`단원 ${lesson}`, rules.lessonTarget(lesson), p);
    if (rules.conceptGroups)
      add(`개념 ${p.concept}`, rules.perConcept(p.concept), p);
  }
  const out: string[] = [];
  for (const [name, { target, members }] of groups) {
    for (const [s, h] of rules.shortcutHits(members))
      if (!shortcutOk(h, target)) out.push(`${name}: ${s} ${h}/${target}`);
    if (rules.naiveAllRight) {
      const right = members.filter((p) =>
        rules.naiveAllRight?.(p.scene as S, p.options, p.concept),
      ).length;
      if (right >= target / 2)
        out.push(`${name}: 개념을 모두 모르는 판정 ${right}/${target}`);
    }
    // 화면 차례는 단원 안에서 이어진다(개념 묶음은 단원 안을 건너뛰며 고른 것이라 차례를 보지 않는다)
    if (slots && name.startsWith("단원 "))
      out.push(
        ...slotFaults(
          name,
          members.map((p) => p.at),
          members.map((p) => p.options.length),
        ),
      );
  }
  return out;
}

/** 장면 고르기와 단원 시험이 정답 자리를 찾아볼 섞기 수 */
const SLOT_TRIES = 600;

/**
 * 한 단원 문제(기록 차례)의 정답 화면 자리(없으면 null). 카드 지름길과 개념을 모두 모르는 판정은 고를 수 있는 보기
 * 모두로 세어 자리와 상관없으니 한 번만 보고(걸리면 null), 공용 셈(`answerSlotsBest`, 씨앗은 `slotSeed(단원)`)의 섞기 앞
 * `SLOT_TRIES`개 가운데 단원 묶음 검사를 넘고 차례 지름길이 가장 덜 맞히는 것을 고른다. 단원 묶음끼리는 문제를 나누지 않아
 * 단원마다 따로 정한다. 장면 고르기가 문제를 더할 때마다 다시 정하고, 단원 시험이 같은 셈으로 기록의 자리를 확인한다
 */
export function lessonSlots<S, M extends CardMove, C extends string>(
  lesson: string,
  members: readonly Omit<GroupProblem<M, S, C>, "at">[],
  rules: GroupRules<S, M, C>,
): number[] | null {
  const counts = members.map((m) => m.options.length);
  // 자리와 상관없는 검사(카드 지름길·개념을 모두 모르는 판정): 자리 없이 한 번
  if (
    groupFaults(
      members.map((m) => ({ ...m, at: 0 })),
      rules,
      false,
    ).length > 0
  )
    return null;
  return answerSlotsBest(
    rules.slotSeed(lesson),
    counts,
    (slots) => {
      if (slotFaults("", slots, counts).length > 0) return null;
      return sequenceMaxHits(slots, counts);
    },
    SLOT_TRIES,
  );
}

export interface SelectParams {
  games: number;
  seedStart: number;
  worlds: number;
}

/** 장면 고르기: 개념마다 기준을 넘는 장면을 앞에서부터 `perConcept`개(한 판에서 하나만) */
export function selectWith<S, M extends CardMove, C extends string>(
  sel: Selector<S, M, C>,
  played: Iterable<PlayedScene<S>>,
  log?: (line: string) => void,
): Picked<S, M, C>[] {
  const out: Picked<S, M, C>[] = [];
  const usedGames = new Set<number>();
  const tally = new Map<C, number>();
  /** 지금까지 고른 문제(보기와 정답 화면 자리, 개념) */
  const chosen: GroupProblem<M, S, C>[] = [];
  for (const p of played) {
    if (usedGames.has(p.game)) continue;
    if (sel.sceneProblems(p.scene).length > 0) continue;
    const split = sel
      .splits(p.scene)
      .find((s) => (tally.get(s.concept) ?? 0) < sel.perConcept(s.concept));
    if (!split) continue;
    const options = sel.options(p.scene, split);
    if (!sel.optionsOk(options, p.scene, split.concept)) continue;
    // 문제는 이름 붙인 개념 하나로만 갈린다: 다른 개념(같은 단원이든 아니든)만 모르는 판정은 정답을 고른다
    const splitting = sel.splitting(p.scene, options);
    if (splitting.length !== 1 || splitting[0] !== split.concept) continue;
    // 지름길로 풀리지 않게: 이 문제를 더해 단원 정답 자리를 다시 정했을 때 묶음(단원, 개념마다)의 어느 지름길도
    // 다 골랐을 때 3분의 1 넘게, 개념을 모두 모르는 판정은 반 넘게 틀릴 수 있는 만큼만 맞히고, 차례 지름길에도 걸리지 않는다
    const lesson = sel.lessonOf(split.concept);
    const members = [
      ...chosen.filter((c) => sel.lessonOf(c.concept) === lesson),
      { options, scene: p.scene, concept: split.concept },
    ];
    const slots = lessonSlots(lesson, members, sel);
    if (!slots) continue;
    const comparison = sel.compare(p.scene, sel.moves(p.scene), p.game);
    const ok = sel.passes(comparison, options, split.concept);
    const agree = ok && sel.expertAgrees(p.scene, options[0] as M);
    log?.(
      `${split.concept} game ${p.game} turn ${p.turn}: ${ok ? "통과" : "기준 못 넘음"}${ok ? (agree ? ", 고수 같음" : ", 고수 다름") : ""}`,
    );
    if (!ok || !agree) continue;
    usedGames.add(p.game);
    tally.set(split.concept, (tally.get(split.concept) ?? 0) + 1);
    chosen.push({
      options,
      at: slots[slots.length - 1] as number,
      scene: p.scene,
      concept: split.concept,
    });
    out.push({
      game: p.game,
      turn: p.turn,
      concept: split.concept,
      scene: p.scene,
      options,
      at: slots[slots.length - 1] as number,
      comparison,
    });
    // 그 단원 문제의 자리를 새로 정한 대로 바꾼다(기록 차례 그대로)
    let k = 0;
    chosen.forEach((c, i) => {
      if (sel.lessonOf(c.concept) !== lesson) return;
      const at = slots[k++] as number;
      c.at = at;
      (out[i] as Picked<S, M, C>).at = at;
    });
    if (sel.concepts.every((c) => (tally.get(c) ?? 0) >= sel.perConcept(c)))
      break;
  }
  return out;
}
