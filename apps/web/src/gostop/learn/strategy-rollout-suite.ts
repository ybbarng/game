// 시험 도우미(장면 고르기 도구·bench·단위 시험에서만 불러 쓴다): 고스톱 「기본 전략」 문제의 컴퓨터 비교
// (docs/60-curriculum-gostop.md 1절 「컴퓨터 비교」).
//
// 후보 수마다 못 본 카드를 같은 씨앗으로 여러 번 채우고(채움 하나를 「세계」라 한다), 그 수를 둔 뒤 판 끝까지 모든 자리를
// 고스톱 중수가 수를 고르는 방법(`greedyDecide`)으로 둬 본다. 채움은 내 자리에서 보이는 정보만 쓴다: 못 본 카드(남은 패
// 세기의 셈, `visibleOf`로 보이는 카드를 뺀 나머지)를 고르게 섞어 상대 손패의 모르는 자리와 더미에 나눈다. 견주는 셈
// (같은 세계·같은 굴림 씨앗, 세계마다 낸 차이의 표준오차)은 화투 공용 `hwatu/learn/strategy-select-suite.ts`가 한다.

import { type RngState, shuffleInPlace } from "@game/core/rng";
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

import {
  compareWith,
  type Gap,
  type Outcome,
  type Comparison as SharedComparison,
  type MoveStat as SharedMoveStat,
} from "@/hwatu/learn/strategy-select-suite";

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

/** 판이 끝날 때까지 모든 자리를 중수 방법으로 둔다. 박은 피박이나 광박을 쓴 판 */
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

export type MoveStat = SharedMoveStat<Move>;
export type Comparison = SharedComparison<Move>;
export type { Gap, Outcome };

/** 후보 수들을 같은 세계로 굴려 견준다(화투 공용 `compareWith`). 결정적이다 */
export function compareMoves(
  scene: CountScene,
  moves: readonly Move[],
  worlds: number,
  seed: number,
): Comparison {
  return compareWith(
    { world: (rng) => worldOf(scene, rng), apply: applyMove, rollout },
    moves,
    worlds,
    seed,
  );
}
