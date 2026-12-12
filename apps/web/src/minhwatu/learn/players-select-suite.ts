// 시험 도우미(bench·단위 시험에서만 불러 쓴다): 민화투 「인원에 따라」 판단 장면 조사와 고르기(docs/60-curriculum-minhwatu.md M12).
//
// 굴려 보기·고수 컴퓨터·후보 모으기·조합 찾기는 앞 전략 단원과 같은 화투 공용 틀이다. 이 파일은 판정(players-judge.ts)의 갈림과
// 보기 꼴, 둘이서·넷이서 장면, 판정과 굴려 보기 대조(조사), 문제 조합 찾기를 넘긴다.
//
// 1. 조사(`playersSurvey`): 고르는 판과 겹치지 않는 씨앗으로 둘이서·넷이서 판을 컴퓨터 중수끼리 둬 보고, 내가 선일 때 내 차례마다
//    판정이 「인원」 개념으로 갈리는 장면(아는 판정과 셋이서처럼 보는 판정이 서로 다른 카드를 가름 폭 넘게 고름)을 모두 모은다.
//    두 수를 같은 세계로 굴려 아는 판정의 수가 뚜렷하게 나은지, 셋이서처럼 보는 판정의 수가 뚜렷하게 나은지, 차이가 기준
//    안인지 세고, 고수 컴퓨터가 어느 쪽을 고르는지 센다. 설명 쪽 글 「인원에 따라 고를 카드가 바뀐다」의 근거다.
// 2. 고르기(`selectPlayers`): 다른 씨앗의 판에서 판정이 「인원」 개념 하나로만 갈리고(앞 전략 단원 개념 하나만 모르는 판정은
//    정답을 고름), 정답이 모든 수 가운데 굴려 보기 1등이고 다른 보기보다 기준(5점 넘게, 표준오차 세 배 넘게, 보인 값으로도)
//    넘게 높고, 고수 컴퓨터도 두 씨앗 모두 같은 수를 고르는 장면 후보를 모은 뒤, 묶음 검사(지름길·정답 화면 자리)를 지나는
//    조합을 찾는다(화투 공용 `pickCombo`).

import { createRng } from "@game/core/rng";
import { cardOf } from "@game/hwatu";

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
  JUDGE_FULL,
  judgeMargin,
  judgePick,
  judgeSplitting,
  judgeValue,
  judgeWithout,
  PICK_MARGIN,
  PLAYERS_LESSON_ID,
} from "./players-judge";
import { reviewShortcutHits, reviewShortcuts } from "./review-quiz";
import {
  capturesOf,
  clearGap,
  MIN_GAP,
  type Move,
  movesOf,
  playersOf,
  sameMove,
  type YakScene,
} from "./yak-quiz";
import { compareMoves, expertMove } from "./yak-rollout-suite";
import {
  EXPERT_SEEDS,
  expertAgrees,
  playedScenes,
  sceneProblems,
} from "./yak-select-suite";

/** 이 단원 문제의 개념(판정 묶음에는 앞 전략 단원 개념 여섯도 든다) */
export type PlayersJudgeConcept = "players";
export const playersSlotSeed = (lesson: string) => `minhwatu/${lesson}`;

/** 판정이 「인원」 개념으로 갈리는 곳: 아는 판정과 셋이서처럼 보는 판정 모두 가름 폭이 넉넉하고, 두 수 모두 고르기 칸이 없다 */
export function playersSplitsOf(
  scene: YakScene,
): Split<Move, PlayersJudgeConcept>[] {
  if (playersOf(scene) === 3) return [];
  const moves = movesOf(scene);
  if (moves.length < 2) return [];
  if (judgeMargin(scene, moves, JUDGE_FULL) < PICK_MARGIN) return [];
  const answer = moves[judgePick(scene, moves, JUDGE_FULL)] as Move;
  const k = judgeWithout("players");
  if (judgeMargin(scene, moves, k) < PICK_MARGIN) return [];
  const naive = moves[judgePick(scene, moves, k)] as Move;
  if (answer.target || naive.target || sameMove(answer, naive)) return [];
  return [{ concept: "players", answer, naive }];
}

/** 보기 수: 셋(고르기 칸 없는 수가 둘뿐이면 둘) */
export const PLAYERS_OPTION_COUNT = 3;

/** 보기: 정답·셋이서처럼 보는 판정의 수, 그다음은 고르기 칸 없는 다른 수 가운데 아는 판정 값이 큰 차례 */
export function judgeOptionsOf(
  scene: YakScene,
  split: Split<Move, PlayersJudgeConcept>,
): Move[] {
  const rest = movesOf(scene)
    .filter(
      (m) =>
        !m.target &&
        m.card !== split.answer.card &&
        m.card !== split.naive.card,
    )
    .map((m) => ({ m, v: judgeValue(scene, m, JUDGE_FULL) }))
    .sort((a, b) => b.v - a.v)
    .map(({ m }) => m);
  return [split.answer, split.naive, ...rest].slice(0, PLAYERS_OPTION_COUNT);
}

/** 보기 꼴: 둘 이상, 모두 고르기 칸 없이 카드 한 장으로 정해진다 */
export const playersOptionsOk = (options: readonly Move[]) =>
  options.length >= 2 && options.every((o) => !o.target);

/**
 * 지름길: 「복기」와 같은 민화투 공용 목록(낼 카드 종류·달·카드, 먹는·가져오는 카드 종류와 점수, 약 카드를 먹는·가져오는·바닥에
 * 두는 보기, 내 약 카드를 가져오는 보기, 바닥 카드를 먹는(먹지 않는) 보기, 낼 카드 달, 점수가 가장 작은·큰 보기). 같은 달 빼고
 * 고르기와 화면 자리·앞 문제 정답 자리는 화투 공용 셈이 늘 더한다
 */
export const playersShortcuts = reviewShortcuts;
export const playersShortcutHits = reviewShortcutHits;

export type PlayersPicked = SharedPicked<YakScene, Move, PlayersJudgeConcept>;
export type PlayersCandidate = Omit<PlayersPicked, "at">;

export interface PlayersTable {
  players: 2 | 4;
  games: number;
  seedStart: number;
}

export interface PlayersSelectParams {
  /** 인원마다 둬 볼 판 수와 첫 시드 */
  tables: readonly PlayersTable[];
  worlds: number;
  /** 문제 수 */
  problems: number;
  /** 조합 찾기 상한(부분 조합 수) */
  searchLimit: number;
}

/**
 * 기록(players-bench.json)을 만든 값. 첫 시드는 앞 민화투 단원(70,000·90,000·400,000~600,000·700,000·800,000·860,000부터)과
 * 겹치지 않고, 조사(`PLAYERS_SURVEY`)와도 겹치지 않게 둔다
 */
export const PLAYERS_SELECT: PlayersSelectParams = {
  tables: [
    { players: 2, games: 100_000, seedStart: 1_400_000 },
    { players: 4, games: 20_000, seedStart: 1_500_000 },
  ],
  worlds: 600,
  problems: 4,
  searchLimit: 200_000_000,
};

/** 인원마다 고정 씨앗으로 둔 판의 선 차례 장면. 판 번호는 그 판의 시드 */
export function* playersScenes(
  tables: readonly PlayersTable[],
): Generator<PlayedScene<YakScene>> {
  for (const t of tables)
    for (const p of playedScenes(t.games, t.seedStart, t.players))
      yield { ...p, game: t.seedStart + p.game };
}

/** 이 단원 개념을 모르는(셋이서처럼 보는) 판정이 정답(보기 0번)을 고르는가 */
export const playersNaiveAllRight = (
  scene: YakScene,
  options: readonly Move[],
) => judgePick(scene, options, judgeWithout("players")) === 0;

/** 굴려 보기 기준: 정답이 모든 수 가운데 1등이고, 다른 보기보다 5점 넘게·표준오차 세 배 넘게, 보인 값으로도 5점 넘게 높다 */
const clearShown = (g: { diff: number; se: number }) =>
  clearGap(g) && Math.round(g.diff * 10) / 10 > MIN_GAP;

/** 화투 공용 고르기 틀에 넘기는 셋 */
export function playersSelector(
  p: PlayersSelectParams,
): Selector<YakScene, Move, PlayersJudgeConcept> {
  return {
    concepts: ["players"],
    perConcept: () => p.problems,
    lessonOf: () => PLAYERS_LESSON_ID,
    lessonTarget: () => p.problems,
    sceneProblems,
    splits: playersSplitsOf,
    options: judgeOptionsOf,
    optionsOk: (options) => playersOptionsOk(options),
    // 앞 전략 단원 개념도 함께 낸다: 공용 틀은 이 목록이 「인원」 하나뿐인 장면만 쓴다
    splitting: (s, options) =>
      judgeSplitting(s, options) as unknown as PlayersJudgeConcept[],
    shortcutHits: playersShortcutHits,
    slotSeed: playersSlotSeed,
    moves: movesOf,
    compare: (s, moves, game) => compareMoves(s, moves, p.worlds, game),
    passes: (c, options) => passesWith(c, options, sameMove, clearShown),
    expertAgrees,
    naiveAllRight: (s, options) => playersNaiveAllRight(s, options),
    conceptGroups: false,
  };
}

/** 후보 모으기: 판정·개념 짝·보기 꼴·굴려 보기 기준을 지나는 장면 모두(공용 `collectWith`) */
export function collectPlayers(
  p: PlayersSelectParams,
  log?: (line: string) => void,
): PlayersCandidate[] {
  return collectWith(playersSelector(p), playersScenes(p.tables), log);
}

/** 후보를 찾아보는 차례를 정하는 흔한 지름길(덜 맞히는 후보부터 보면 묶음 검사를 지나는 조합에 빨리 닿는다) */
export const PLAYERS_COMMON_SHORTCUTS = [
  "약 카드를 먹는 보기",
  "내 약 카드를 가져오는 보기",
  "먹는 카드 점수가 가장 큰 보기",
  "가져오는 카드 점수가 가장 큰 보기",
] as const;

const commonHits = (c: PlayersCandidate) => {
  const h = playersShortcutHits([
    { options: c.options, at: 0, scene: c.scene },
  ]);
  return PLAYERS_COMMON_SHORTCUTS.reduce((n, k) => n + (h.get(k) ?? 0), 0);
};

/** 문제 조합 찾기: 흔한 지름길을 덜 맞히는 차례(같으면 판·차례)로 공용 `pickCombo` */
export function pickPlayers(
  p: PlayersSelectParams,
  pool: readonly PlayersCandidate[],
  log?: (line: string) => void,
) {
  const score = new Map(pool.map((c) => [c, commonHits(c)]));
  const cands = [...pool].sort(
    (a, b) =>
      (score.get(a) ?? 0) - (score.get(b) ?? 0) ||
      a.game - b.game ||
      a.turn - b.turn,
  );
  return pickCombo(
    playersSelector(p),
    cands,
    { searchLimit: p.searchLimit, more: playersShortcuts, brought: capturesOf },
    log,
  );
}

/**
 * 후보 꼴 세기: 지름길마다 후보 하나만 문제로 냈을 때 맞힐 기대값을 모든 후보에서 더한 값(많이 맞히는 다섯), 모든 후보를 다
 * 맞히는 지름길(있으면 어느 넷을 골라도 넷 모두 맞혀 묶음 검사를 지나지 못한다), 정답이 「먹는 카드 점수가 가장 큰 보기」 하나뿐인
 * 후보 수, 정답이 광을 가져오는(내거나 먹는) 후보 수. 판단 문제를 만들 수 없는 까닭의 근거다
 */
export const TOP_SCORE = "먹는 카드 점수가 가장 큰 보기";
export function candidateShapes(pool: readonly PlayersCandidate[]) {
  const hits = pool.map((c) =>
    playersShortcutHits([{ options: c.options, at: 0, scene: c.scene }]),
  );
  const names = [...new Set(hits.flatMap((h) => [...h.keys()]))];
  const sums = names
    .map((name) => ({
      name,
      hits: hits.reduce((n, h) => n + (h.get(name) ?? 0), 0),
    }))
    .sort((a, b) => b.hits - a.hits || (a.name < b.name ? -1 : 1));
  return {
    strongest: sums
      .slice(0, 5)
      .map((s) => ({ name: s.name, hits: Math.round(s.hits * 100) / 100 })),
    alwaysHit: names
      .filter((name) => hits.every((h) => h.get(name) === 1))
      .sort(),
    topScore: hits.filter((h) => h.get(TOP_SCORE) === 1).length,
    bringsGwang: pool.filter((c) =>
      capturesOf(c.scene, c.options[0] as Move).some(
        (id) => cardOf(id).kind === "gwang",
      ),
    ).length,
  };
}

/** 장면 고르기 전체: 후보 모으기, 문제 조합 */
export function selectPlayers(
  p: PlayersSelectParams,
  log?: (line: string) => void,
) {
  let seen = 0;
  const pool = collectPlayers(p, (line) => {
    if (++seen % 50 === 0)
      log?.(`후보 모으는 중: 굴려 본 장면 ${seen}개, ${line}`);
  });
  log?.(
    `후보 ${pool.length}개 모음(둘이서 ${pool.filter((c) => playersOf(c.scene) === 2).length}, 넷이서 ${pool.filter((c) => playersOf(c.scene) === 4).length})`,
  );
  return { pool, ...pickPlayers(p, pool, log) };
}

/* ───────────────────────── 조사: 판정과 굴려 보기 대조 ───────────────────────── */

/** 굴려 보기 결과: 아는 판정의 수가 뚜렷하게 나음, 셋이서처럼 보는 판정의 수가 뚜렷하게 나음, 차이가 기준 안 */
export interface SurveyTally {
  knowing: number;
  naive: number;
  unclear: number;
}
/** 고수 컴퓨터(두 씨앗 모두)가 고른 수: 아는 판정의 수, 셋이서처럼 보는 판정의 수, 다른 수, 씨앗마다 다름 */
export interface ExpertTally {
  knowing: number;
  naive: number;
  other: number;
  split: number;
}

export interface PlayersSurvey {
  tables: readonly PlayersTable[];
  worlds: number;
  /** 인원마다 둔 장면(선 차례) 수 */
  scenes: Record<"2" | "4", number>;
  /** 조건 없이 아는 판정과 셋이서처럼 보는 판정이 다른 카드(수)를 고르는 장면 수(장면 검사·가름 폭·고르기 칸 조건 없음) */
  differs: Record<"2" | "4", number>;
  /**
   * 「인원」으로 갈린 장면 수: 실제 판에서 나올 수 있고, 두 판정 모두 어림 값 차이가 가름 폭(2.5점) 이상이며, 두 수 모두 고르기
   * 칸이 없는 장면(`playersSplitsOf`)
   */
  splits: Record<"2" | "4", number>;
  /** 인원마다 굴려 보기 결과 */
  rollout: Record<"2" | "4", SurveyTally>;
  /** 인원마다 고수 컴퓨터의 수 */
  expert: Record<"2" | "4", ExpertTally>;
  /** 인원마다 굴려 보기와 고수가 함께 아는 판정의 수를 가리킨 장면 수 */
  agreed: Record<"2" | "4", number>;
}

/** 조사 값. 고르기(`PLAYERS_SELECT`)와 겹치지 않는 씨앗 */
export const PLAYERS_SURVEY: Pick<PlayersSelectParams, "tables" | "worlds"> = {
  tables: [
    { players: 2, games: 20_000, seedStart: 1_600_000 },
    { players: 4, games: 20_000, seedStart: 1_700_000 },
  ],
  worlds: 600,
};

/**
 * 판정이 「인원」 개념으로 갈리는 장면 모두를 굴려 보고, 아는 판정의 수와 셋이서처럼 보는 판정의 수 가운데 어느 쪽이 뚜렷하게
 * 나은지, 고수 컴퓨터는 어느 쪽을 고르는지 센다. 실제 판에서 나올 수 없는 장면은 건너뛴다
 */
export function playersSurvey(
  p: typeof PLAYERS_SURVEY,
  log?: (line: string) => void,
): PlayersSurvey {
  const tally = (): SurveyTally => ({ knowing: 0, naive: 0, unclear: 0 });
  const etally = (): ExpertTally => ({
    knowing: 0,
    naive: 0,
    other: 0,
    split: 0,
  });
  const out: PlayersSurvey = {
    tables: p.tables,
    worlds: p.worlds,
    scenes: { "2": 0, "4": 0 },
    differs: { "2": 0, "4": 0 },
    splits: { "2": 0, "4": 0 },
    rollout: { "2": tally(), "4": tally() },
    expert: { "2": etally(), "4": etally() },
    agreed: { "2": 0, "4": 0 },
  };
  for (const s of playersScenes(p.tables)) {
    const key = String(playersOf(s.scene)) as "2" | "4";
    out.scenes[key]++;
    const moves = movesOf(s.scene);
    const a = moves[judgePick(s.scene, moves, JUDGE_FULL)] as Move;
    const b = moves[judgePick(s.scene, moves, judgeWithout("players"))] as Move;
    if (!sameMove(a, b)) out.differs[key]++;
    if (sceneProblems(s.scene).length > 0) continue;
    const split = playersSplitsOf(s.scene)[0];
    if (!split) continue;
    out.splits[key]++;
    const c = compareMoves(
      s.scene,
      [split.answer, split.naive],
      p.worlds,
      s.game,
    );
    const g = c.gaps[c.best === 0 ? 1 : 0] ?? { diff: 0, se: 0 };
    const result: keyof SurveyTally = !clearShown(g)
      ? "unclear"
      : c.best === 0
        ? "knowing"
        : "naive";
    out.rollout[key][result]++;
    const picks = EXPERT_SEEDS.map((seed) =>
      expertMove(s.scene, createRng(seed)),
    );
    const same = picks.every((m) => sameMove(m, picks[0] as Move));
    const e: keyof ExpertTally = !same
      ? "split"
      : sameMove(picks[0] as Move, split.answer)
        ? "knowing"
        : sameMove(picks[0] as Move, split.naive)
          ? "naive"
          : "other";
    out.expert[key][e]++;
    if (result === "knowing" && e === "knowing") out.agreed[key]++;
    log?.(
      `${key}인 판 ${s.game} 차례 ${s.turn}: 굴려 보기 ${result}(차이 ${g.diff.toFixed(1)}), 고수 ${e}`,
    );
  }
  return out;
}
