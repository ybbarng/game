// 시험 도우미(장면 고르기 도구·bench·단위 시험에서만 불러 쓴다): 민화투 「약 막기와 죽은 약」 문제의 컴퓨터 비교
// (docs/60-curriculum-gostop.md 1절 「컴퓨터 비교」, 화투 공용 `hwatu/learn/strategy-select-suite.ts`).
//
// 후보 수마다 못 본 카드를 같은 씨앗으로 여러 번 채우고, 그 수를 둔 뒤 판 끝까지 모든 자리를 민화투 중수가 수를 고르는
// 방법(`minhwatuIntermediateBot`)으로 둬 본다. 채움은 내 자리에서 보이는 정보만 쓴다: 못 본 카드(내 손패·바닥·모두의 먹은 패를
// 뺀 나머지, 컴퓨터의 `unseenCards`와 같다)를 고르게 섞어 남의 손패와 더미에 나눈다. 판 결과는 내 판 점수(엔진 `scoreRound`).

import { type RngState, shuffleInPlace } from "@game/core/rng";
import { HWATU_DECK } from "@game/hwatu";
import {
  createMinhwatuExpertBot,
  minhwatuIntermediateBot,
} from "@game/minhwatu-ai";
import {
  createMinhwatuScenario,
  type MinhwatuState,
  pendingSeats,
  step,
  viewOf,
} from "@game/minhwatu-engine";

import {
  compareWith,
  type Outcome,
  type Comparison as SharedComparison,
} from "@/hwatu/learn/strategy-select-suite";

import {
  countsOf,
  ME,
  type Move,
  playersOf,
  rulesOf,
  type YakScene,
} from "./yak-quiz";

export type Comparison = SharedComparison<Move>;

const ALL_IDS = HWATU_DECK.map((c) => c.id);

/** 내 자리에서 못 본 카드: 남의 손패와 더미 */
export function unseenIds(scene: YakScene): string[] {
  const seen = new Set([
    ...scene.hand,
    ...scene.floor,
    ...scene.captured.flat(),
  ]);
  return ALL_IDS.filter((id) => !seen.has(id));
}

/** 못 본 카드를 고르게 섞어 남의 손패(내 손패와 같은 장수)와 더미에 나눈 판(내 차례) */
export function worldOf(scene: YakScene, rng: RngState): MinhwatuState {
  const pool = shuffleInPlace(rng, unseenIds(scene));
  const { hand, deck } = countsOf(scene);
  const others = playersOf(scene) - 1;
  if (pool.length !== hand * others + deck)
    throw new Error("못 본 카드 장수가 남의 손패·더미와 맞지 않는다");
  const hands = [
    [...scene.hand],
    ...Array.from({ length: others }, (_, i) =>
      pool.slice(i * hand, (i + 1) * hand),
    ),
  ];
  return createMinhwatuScenario({
    rules: rulesOf(scene),
    hands,
    floor: scene.floor,
    deck: pool.slice(hand * others),
    captured: scene.captured,
  });
}

/** 내 수를 둔다 */
export function applyMove(s: MinhwatuState, move: Move): MinhwatuState {
  const r = step(s, ME, {
    type: "play",
    card: move.card,
    ...(move.target ? { target: move.target } : {}),
  });
  if (!r.ok) throw new Error(r.error);
  return r.state;
}

/** 판이 끝날 때까지 모든 자리를 중수 방법으로 둔다. 결과는 내 판 점수 */
export function rollout(state: MinhwatuState, rng: RngState): Outcome {
  let s = state;
  for (let guard = 0; guard < 200 && s.result === null; guard++) {
    const seat = pendingSeats(s)[0];
    if (seat === undefined) break;
    const r = step(
      s,
      seat,
      minhwatuIntermediateBot.decide(viewOf(s, seat), rng),
    );
    if (!r.ok) throw new Error(r.error);
    s = r.state;
  }
  const result = s.result;
  if (!result) throw new Error("판이 끝나지 않았다");
  return {
    delta: result.scores[ME]?.total ?? 0,
    win: result.winners.includes(ME),
    bak: false,
  };
}

/** 후보 수들을 같은 세계로 굴려 견준다(결정적) */
export function compareMoves(
  scene: YakScene,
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

/** 고수 컴퓨터(한 수에 1,000판 둬 보기)가 그 장면에서 고르는 수. 고수는 자기 화면만 보니 못 본 카드 채움과 상관없다 */
const EXPERT = createMinhwatuExpertBot();
export function expertMove(scene: YakScene, rng: RngState): Move {
  const view = viewOf(worldOf(scene, rng), ME);
  const a = EXPERT.decide(view, rng);
  if (a.type !== "play") throw new Error(`손패를 내지 않았다: ${a.type}`);
  return a.target ? { card: a.card, target: a.target } : { card: a.card };
}
