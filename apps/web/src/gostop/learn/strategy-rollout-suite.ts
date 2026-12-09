// 시험 도우미(장면 고르기 도구·bench·단위 시험에서만 불러 쓴다): 고스톱 「기본 전략」 문제의 컴퓨터 비교
// (docs/60-curriculum-gostop.md 1절 「컴퓨터 비교」).
//
// 후보 수마다 못 본 카드를 같은 씨앗으로 여러 번 채우고(채움 하나를 「세계」라 한다), 그 수를 둔 뒤 판 끝까지 모든 자리를
// 고스톱 중수가 수를 고르는 방법(`greedyDecide`)으로 둬 본다. 채움은 내 자리에서 보이는 정보만 쓴다: 못 본 카드(남은 패
// 세기의 셈, `visibleOf`로 보이는 카드를 뺀 나머지)를 고르게 섞어 상대 손패의 모르는 자리와 더미에 나눈다. 모든 후보가
// 같은 세계·같은 굴림 씨앗을 쓰므로 차이의 표준오차는 세계마다 낸 두 후보의 점수 차이로 잰다.

import {
  createRng,
  nextInt,
  type RngState,
  shuffleInPlace,
} from "@game/core/rng";
import { greedyDecide } from "@game/gostop-ai";
import {
  createGostopScenario,
  type GostopState,
  MATGO_RULES,
  pendingSeats,
  step,
  viewOf,
} from "@game/gostop-engine";
import { HWATU_DECK } from "@game/hwatu";

import { DEFAULT_GUKJIN } from "../settings";

import {
  type CountScene,
  countsFor,
  countWith,
  FULL,
  ME,
  OPP,
  visibleOf,
} from "./count-quiz";
import type { Move } from "./strategy-quiz";

const ALL_IDS = HWATU_DECK.map((c) => c.id);

/** 내 자리에서 못 본 카드(남은 패 세기와 같은 셈). 장수는 `countWith`의 못 본 카드 장수와 같다 */
export function unseenIds(scene: CountScene): string[] {
  const seen = new Set(visibleOf(scene));
  const out = ALL_IDS.filter((id) => !seen.has(id));
  if (out.length !== countWith(scene, FULL).unseen)
    throw new Error("못 본 카드 장수가 남은 패 세기와 다르다");
  return out;
}

/** 못 본 카드를 고르게 섞어 상대 손패의 모르는 자리와 더미에 나눈 판(내 차례, 상대가 흔들었으면 그 기록) */
export function worldOf(scene: CountScene, rng: RngState): GostopState {
  const pool = shuffleInPlace(rng, unseenIds(scene));
  const counts = countsFor(scene);
  const revealed = scene.revealed ?? [];
  const hidden = counts.opp - revealed.length;
  if (pool.length !== hidden + counts.deck)
    throw new Error("못 본 카드 장수가 상대 손패·더미와 맞지 않는다");
  const base = createGostopScenario({
    rules: { ...MATGO_RULES, gukjin: DEFAULT_GUKJIN },
    hands: [[...scene.hand], [...revealed, ...pool.slice(0, hidden)]],
    floor: scene.floor,
    deck: pool.slice(hidden),
    captured: [[...scene.captured[ME]], [...scene.captured[OPP]]],
  });
  return {
    ...base,
    shakes: [0, revealed.length > 0 ? 1 : 0],
    revealed: [[], [...revealed]],
  };
}

/** 내 수를 둔다(먹을 카드를 고르는 수면 고르기까지) */
export function applyMove(s: GostopState, move: Move): GostopState {
  const r = step(s, ME, { type: "play", card: move.card });
  if (!r.ok) throw new Error(r.error);
  if (r.state.stage !== "chooseHand") return r.state;
  if (!move.take) throw new Error(`먹을 카드를 고르지 않았다: ${move.card}`);
  const c = step(r.state, ME, { type: "choose", card: move.take });
  if (!c.ok) throw new Error(c.error);
  return c.state;
}

/** 판 한 번의 결과(내 자리) */
export interface Outcome {
  /** 판 정산에서 내 점수 변화 */
  delta: number;
  win: boolean;
  /** 내가 지며 피박이나 광박을 썼다 */
  bak: boolean;
}

/** 판이 끝날 때까지 모든 자리를 중수 방법으로 둔다 */
export function rollout(state: GostopState, rng: RngState): Outcome {
  let s = state;
  for (let guard = 0; guard < 400 && s.phase === "play"; guard++) {
    const seat = pendingSeats(s)[0];
    if (seat === undefined) break;
    const r = step(s, seat, greedyDecide(viewOf(s, seat), rng));
    if (!r.ok) throw new Error(r.error);
    s = r.state;
  }
  const result = s.result;
  if (!result) throw new Error("판이 끝나지 않았다");
  return {
    delta: result.deltas[ME] ?? 0,
    win: result.winner === ME,
    bak: (result.baks[ME] ?? []).some((b) => b === "pi" || b === "gwang"),
  };
}

/** 후보 하나의 굴려 보기 결과 */
export interface MoveStat {
  move: Move;
  /** 굴려 보기 평균(내 점수) */
  mean: number;
  /** 평균의 표준오차 */
  se: number;
  /** 이긴 판의 몫 */
  win: number;
  /** 피박·광박을 쓴 판의 몫 */
  bak: number;
}

/** 두 후보의 차이(세계마다 낸 점수 차이) */
export interface Gap {
  /** 평균 차이(1등 − 이 후보) */
  diff: number;
  /** 차이의 표준오차 */
  se: number;
}

export interface Comparison {
  /** 굴린 세계 수와 씨앗 */
  worlds: number;
  seed: number;
  stats: MoveStat[];
  /** 평균이 가장 큰 후보 */
  best: number;
  /** 후보마다 1등과의 차이(1등 자신은 0) */
  gaps: Gap[];
}

const meanSe = (xs: readonly number[]) => {
  const n = xs.length;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const varr = xs.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1);
  return { mean, se: Math.sqrt(varr / n) };
};

/** 후보 수들을 같은 세계로 굴려 견준다. 결정적이다(세계 w의 난수는 `seed`와 w로 정한다) */
export function compareMoves(
  scene: CountScene,
  moves: readonly Move[],
  worlds: number,
  seed: number,
): Comparison {
  const deltas: number[][] = moves.map(() => []);
  const wins = moves.map(() => 0);
  const baks = moves.map(() => 0);
  for (let w = 0; w < worlds; w++) {
    const rng = createRng((seed * 7919 + w * 104729) >>> 0);
    const world = worldOf(scene, rng);
    const rollSeed = nextInt(rng, 2 ** 31);
    for (const [i, move] of moves.entries()) {
      const o = rollout(applyMove(world, move), createRng(rollSeed));
      deltas[i]?.push(o.delta);
      if (o.win) wins[i] = (wins[i] ?? 0) + 1;
      if (o.bak) baks[i] = (baks[i] ?? 0) + 1;
    }
  }
  const stats = moves.map((move, i) => ({
    move,
    ...meanSe(deltas[i] ?? []),
    win: (wins[i] ?? 0) / worlds,
    bak: (baks[i] ?? 0) / worlds,
  }));
  let best = 0;
  for (const [i, s] of stats.entries())
    if (s.mean > (stats[best] as MoveStat).mean) best = i;
  const top = deltas[best] ?? [];
  const gaps = deltas.map((d) => meanSe(top.map((x, w) => x - (d[w] ?? 0))));
  return {
    worlds,
    seed,
    stats,
    best,
    gaps: gaps.map((g) => ({ diff: g.mean, se: g.se })),
  };
}
