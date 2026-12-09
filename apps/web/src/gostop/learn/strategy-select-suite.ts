// 시험 도우미(bench·단위 시험에서만 불러 쓴다): 고스톱 「기본 전략」 장면 고르기 도구(docs/60-curriculum-gostop.md 4절).
//
// 1. 고정 씨앗으로 맞고를 컴퓨터 중수 둘이 둬 보고, 내 자리(0번)가 손패를 낼 차례마다 내 자리에서 보이는 것을 장면으로 옮긴다.
//    판 흐름이 장면 꼴로 다 담기지 않는 차례(고를 부름, 흔들기·폭탄, 뻑이 쌓인 바닥, 둘째 판부터)는 건너뛴다.
// 2. 화투 공용 판정(`hwatu/learn/realism.ts`)과 판의 흐름 조건을 지나는 장면만 남긴다.
// 3. 개념마다 「모든 개념을 아는 판정」과 「그 개념만 모르는 판정」이 다른 수를 고르는 장면을 찾는다(판정 가름 폭이 넉넉할 때만).
// 4. 보기 셋(아는 판정의 수, 그 개념만 모르는 판정의 수, 아는 판정 값이 다음으로 큰 수, 손패가 둘이면 앞의 둘)을 정한다.
//    그 개념 말고 다른 개념만 모르는 판정은 정답을 골라야 한다(문제는 이름 붙인 개념 하나로만 갈린다).
//    단원의 지름길 풀이(카드 종류를 고른다·피한다, 같은 카드를 피한다)가 다 골랐을 때 3분의 1 넘게 틀리도록 고른다.
// 5. 그 장면의 모든 수를 컴퓨터 비교로 굴려, 아는 판정이 고른 수가 모든 수 가운데 평균 1등이고 다른 보기보다 기준 넘게 나은
//    장면만 남긴다. 박 개념은 그 개념만 모르는 수보다 피박·광박을 쓰는 판도 적어야 한다.
// 6. 고수 컴퓨터가 같은 장면에서 그 수를 고르는지 본다. 고르지 않으면 버린다.

import { createRng } from "@game/core/rng";
import { greedyDecide } from "@game/gostop-ai";
import {
  createMatch,
  decisionFor,
  type GostopState,
  goThreshold,
  MATGO_RULES,
  scoreCaptured,
  step,
  viewOf,
} from "@game/gostop-engine";
import { cardOf, type Month, monthOf } from "@game/hwatu";

import { boardProblems, gostopMovable } from "@/hwatu/learn/realism";

import { DEFAULT_GUKJIN } from "../settings";

import { type CountScene, countDeal, ME, OPP } from "./count-quiz";
import {
  answerAt,
  clearGap,
  FULL,
  knowingWithout,
  LESSON_CONCEPTS,
  lessonOf,
  type Move,
  movesOf,
  pickMargin,
  pickWith,
  STRATEGY_CONCEPTS,
  type StrategyConcept,
  sameMove,
  shortcutHits,
  shortcutOk,
  splittingConcepts,
  valueWith,
} from "./strategy-quiz";
import {
  type Comparison,
  compareMoves,
  worldOf,
} from "./strategy-rollout-suite";

const RULES = { ...MATGO_RULES, gukjin: DEFAULT_GUKJIN };
const MONTHS: readonly Month[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/** 둬 본 판의 장면 하나 */
export interface PlayedScene {
  game: number;
  /** 내 몇째 차례인지(0부터) */
  turn: number;
  scene: CountScene;
}

/** 장면 꼴에 판 흐름이 다 담기는 차례인가(내 차례, 첫 판, 고·흔들기·폭탄·뻑 없음) */
function plainTurn(s: GostopState): boolean {
  const d = decisionFor(s, ME);
  return (
    s.roundNumber === 1 &&
    s.stage === "play" &&
    s.turn === ME &&
    d?.kind === "play" &&
    !d.flip &&
    d.shakeable.length === 0 &&
    d.bombs.length === 0 &&
    s.stacks.length === 0 &&
    s.goCount.every((g) => g === 0) &&
    s.shakes.every((x) => x === 0) &&
    s.flipOwed.every((x) => x === 0)
  );
}

/** 고정 씨앗으로 중수 둘이 맞고 첫 판을 두며 내 차례 장면을 하나씩 낸다(판 하나를 다 두고 그 판의 장면을 낸다) */
export function* playedScenes(
  games: number,
  seedStart: number,
): Generator<PlayedScene> {
  for (let g = 0; g < games; g++) {
    const out: PlayedScene[] = [];
    let s = createMatch(RULES, seedStart + g).state;
    const rng = createRng(seedStart + g + 1);
    let turn = 0;
    while (s.phase === "play") {
      const seat = s.turn;
      const d = decisionFor(s, seat);
      if (!d) break;
      if (seat === ME && d.kind === "play" && s.stage === "play") {
        if (plainTurn(s)) {
          const view = viewOf(s, ME);
          out.push({
            game: g,
            turn,
            scene: {
              hand: [...view.hand],
              before: (view.handCounts[OPP] ?? 0) < view.hand.length ? 1 : 0,
              floor: [...view.floor],
              captured: [
                [...(view.captured[ME] ?? [])],
                [...(view.captured[OPP] ?? [])],
              ],
            },
          });
        }
        turn++;
      }
      const r = step(s, seat, greedyDecide(viewOf(s, seat), rng));
      if (!r.ok) throw new Error(r.error);
      s = r.state;
    }
    yield* out;
  }
}

/** 장면이 실제 판에서 나올 수 있는지(맞고, 내 차례를 시작할 때). 문제가 없으면 빈 배열 */
export function sceneProblems(scene: CountScene): string[] {
  const out: string[] = [];
  const deal = countDeal(scene);
  if (deal.extra !== 0) out.push(`장수가 ${deal.extra}장 어긋난다`);
  out.push(
    ...boardProblems({
      captured: scene.captured,
      others: [...scene.floor, ...scene.hand, ...deal.opp, ...deal.deck],
      movable: gostopMovable,
    }),
  );
  for (const [who, cards] of [
    ["내 손패", scene.hand],
    ["바닥", scene.floor],
  ] as const)
    for (const m of MONTHS) {
      const n = cards.filter((id) => monthOf(id) === m).length;
      if (n === 4) out.push(`${who}에 ${m}월 넉 장`);
      if (who === "바닥" && n === 3) out.push(`바닥에 ${m}월 석 장`);
    }
  const threshold = goThreshold(MATGO_RULES);
  for (const [seat, cards] of scene.captured.entries()) {
    const score = scoreCaptured(cards, DEFAULT_GUKJIN).total;
    if (score >= threshold)
      out.push(`${seat}번 자리가 고를 부르지 않고 ${score}점`);
  }
  return out;
}

/** 판정이 그 개념으로 가르는 장면: 보기(정답 + 그 개념만 모르는 판정이 고른 수 + 나머지) */
export interface Split {
  concept: StrategyConcept;
  /** 아는 판정이 고른 수 */
  answer: Move;
  /** 그 개념만 모르는 판정이 고른 수 */
  naive: Move;
}

/** 판정 가름 폭이 이보다 작으면 쓰지 않는다(값이 거의 같은 두 수) */
export const PICK_MARGIN = 0.15;

/** 개념마다 아는 판정과 모르는 판정이 갈리는 곳 */
export function splitsOf(scene: CountScene): Split[] {
  const moves = movesOf(scene);
  if (moves.length < 2) return [];
  if (pickMargin(scene, moves, FULL) < PICK_MARGIN) return [];
  const answer = moves[pickWith(scene, moves, FULL)] as Move;
  return STRATEGY_CONCEPTS.flatMap((concept) => {
    const naiveKnows = knowingWithout(concept);
    if (pickMargin(scene, moves, naiveKnows) < PICK_MARGIN) return [];
    const naive = moves[pickWith(scene, moves, naiveKnows)] as Move;
    return sameMove(naive, answer) ? [] : [{ concept, answer, naive }];
  });
}

/** 고수 컴퓨터가 그 판에서 고르는 수(고르기까지). 고수는 자기 화면만 보니 못 본 카드를 어떻게 채웠든 같다 */
export function expertMove(world: GostopState): Move {
  const rng = createRng(1);
  const a = greedyDecide(viewOf(world, ME), rng, true);
  if (a.type !== "play") throw new Error(`손패를 내지 않았다: ${a.type}`);
  const r = step(world, ME, a);
  if (!r.ok) throw new Error(r.error);
  if (r.state.stage !== "chooseHand") return { card: a.card };
  const c = greedyDecide(viewOf(r.state, ME), rng, true);
  if (c.type !== "choose") throw new Error(`고르지 않았다: ${c.type}`);
  return { card: a.card, take: c.card };
}

/** 고른 장면 */
export interface Picked {
  game: number;
  turn: number;
  concept: StrategyConcept;
  scene: CountScene;
  /** 보기(정답, 그 개념만 모르는 판정이 고른 수, 나머지는 판정 값 차례) */
  options: Move[];
  /** 그 장면의 모든 수와 굴려 보기 결과(1등이 정답) */
  comparison: Comparison;
}

/** 보기 수: 손패가 셋 이상이면 셋, 둘이면 둘(판 끝 무렵 장면) */
export const OPTION_COUNT = 3;
export const MIN_OPTIONS = 2;

/** 보기: 정답·모르는 판정의 수, 그다음은 아는 판정 값이 큰 차례(보기 차례는 고른 뒤 섞는다) */
function optionsOf(scene: CountScene, split: Split): Move[] {
  const moves = movesOf(scene);
  const rest = moves
    .filter((m) => !sameMove(m, split.answer) && !sameMove(m, split.naive))
    // 같은 카드를 두 가지로 먹는 수는 한 보기로만
    .filter((m) => m.card !== split.answer.card && m.card !== split.naive.card);
  const ranked = rest
    .map((m) => ({ m, v: valueWith(scene, m, FULL) }))
    .sort((a, b) => b.v - a.v)
    .map(({ m }) => m);
  return [split.answer, split.naive, ...ranked].slice(0, OPTION_COUNT);
}

/** 굴려 보기 기준: 정답이 모든 수 가운데 1등이고, 보기의 다른 수보다 기준 넘게 낫다 */
export function passes(c: Comparison, options: readonly Move[]): boolean {
  const best = c.stats[c.best]?.move;
  if (!best || !options[0] || !sameMove(best, options[0])) return false;
  return options.slice(1).every((o) => {
    const i = c.stats.findIndex((s) => sameMove(s.move, o));
    const g = c.gaps[i];
    return g !== undefined && clearGap(g);
  });
}

/** 박 개념: 정답 수가 그 개념만 모르는 수보다 피박·광박을 쓰는 판이 적어야 한다 */
export const BAK_CONCEPTS: ReadonlySet<StrategyConcept> = new Set([
  "pibak",
  "gwangbak",
]);

export function lessBak(c: Comparison, answer: Move, naive: Move): boolean {
  const of = (m: Move) => c.stats.find((s) => sameMove(s.move, m))?.bak ?? 0;
  return of(answer) < of(naive);
}

export interface SelectParams {
  games: number;
  seedStart: number;
  worlds: number;
  /** 개념마다 고를 장면 수 */
  perConcept: number;
}

/**
 * 기록(strategy-bench.json)을 만든 값: 판 수 상한·첫 시드·굴릴 세계 수·개념마다 장면 수.
 * 개념 다섯 × 여섯 = 문제 서른(커리큘럼 「문제 30 안팎」). 판은 개념마다 다 고르면 멈춘다
 */
export const STRATEGY_SELECT: SelectParams = {
  games: 150_000,
  seedStart: 50_000,
  worlds: 600,
  perConcept: 6,
};

/** 장면 고르기: 개념마다 기준을 넘는 장면을 앞에서부터 `perConcept`개(한 판에서 하나만) */
export function selectProblems(
  p: SelectParams,
  log?: (line: string) => void,
): Picked[] {
  const out: Picked[] = [];
  const usedGames = new Set<number>();
  const tally = new Map<StrategyConcept, number>();
  /** 단원마다 지금까지 고른 문제(보기와 정답 화면 자리) */
  const lessons = new Map<string, { options: Move[]; at: number }[]>();
  for (const played of playedScenes(p.games, p.seedStart)) {
    if (usedGames.has(played.game)) continue;
    if (sceneProblems(played.scene).length > 0) continue;
    const splits = splitsOf(played.scene).filter(
      (s) => (tally.get(s.concept) ?? 0) < p.perConcept,
    );
    const split = splits[0];
    if (!split) continue;
    const options = optionsOf(played.scene, split);
    // 보기는 「어느 카드를 낼까」만 묻는다: 먹을 바닥 카드까지 골라야 하는 수가 보기에 있으면 쓰지 않는다
    if (options.length < MIN_OPTIONS || options.some((o) => o.take)) continue;
    // 문제는 이름 붙인 개념 하나로만 갈린다: 다른 개념(같은 단원이든 아니든)만 모르는 판정은 정답을 고른다
    const splitting = splittingConcepts(played.scene, options);
    if (splitting.length !== 1 || splitting[0] !== split.concept) continue;
    // 지름길로 풀리지 않게: 이 문제를 더해도 단원의 어느 지름길(종류를 고른다·피한다, 카드를 피한다)도
    // 다 골랐을 때 3분의 1 넘게 틀릴 수 있는 만큼만 맞힌다
    const lesson = lessonOf(split.concept);
    const mine = lessons.get(lesson) ?? [];
    const candidate = { options, at: answerAt(mine.length, options.length) };
    const target = p.perConcept * (LESSON_CONCEPTS[lesson]?.length ?? 0);
    const hits = shortcutHits([...mine, candidate]);
    if ([...hits.values()].some((h) => !shortcutOk(h, target))) continue;
    const moves = movesOf(played.scene);
    const comparison = compareMoves(
      played.scene,
      moves,
      p.worlds,
      p.seedStart + played.game,
    );
    const ok =
      passes(comparison, options) &&
      (!BAK_CONCEPTS.has(split.concept) ||
        lessBak(comparison, options[0] as Move, options[1] as Move));
    const expert = ok ? expertMove(worldOf(played.scene, createRng(1))) : null;
    const agree = expert !== null && sameMove(expert, options[0] as Move);
    log?.(
      `${split.concept} game ${played.game} turn ${played.turn}: ${ok ? "통과" : "기준 못 넘음"}${ok ? (agree ? ", 고수 같음" : ", 고수 다름") : ""}`,
    );
    if (!ok || !agree) continue;
    usedGames.add(played.game);
    tally.set(split.concept, (tally.get(split.concept) ?? 0) + 1);
    lessons.set(lesson, [...mine, candidate]);
    out.push({
      game: played.game,
      turn: played.turn,
      concept: split.concept,
      scene: played.scene,
      options,
      comparison,
    });
    if (STRATEGY_CONCEPTS.every((c) => (tally.get(c) ?? 0) >= p.perConcept))
      break;
  }
  return out;
}
