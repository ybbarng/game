// 시험 도우미(bench·단위 시험에서만 불러 쓴다): 민화투 「약 막기와 죽은 약」 장면 고르기 도구(docs/60-curriculum-minhwatu.md 4절 ③).
// 고르는 틀은 고스톱 기본 전략과 함께 쓰는 화투 공용 `selectWith`(hwatu/learn/strategy-select-suite.ts)다.
//
// 1. 고정 씨앗으로 셋이서 민화투를 컴퓨터 중수 셋이 둬 보고, 첫 판 선의 차례마다 선 자리에서 보이는 것을 장면으로 옮긴다
//    (선을 「나」로, 그다음 차례를 지우·하준으로 다시 부른다. 선이라 모두 손패 장수가 같다).
// 2. 화투 공용 판정(`hwatu/learn/realism.ts`)과 민화투 판 흐름(장수, 먹은 달 수)을 지나는 장면만 남긴다.
// 3~6. 개념 짝·보기·지름길·굴려 보기·고수 컴퓨터는 공용 틀이 차례로 본다.
// 퀴즈 장면(약이 살았나)도 같은 판들의 장면에서 고른다.

import { createRng } from "@game/core/rng";
import { cardOf, type Month } from "@game/hwatu";
import { minhwatuIntermediateBot } from "@game/minhwatu-ai";
import {
  createMatch,
  DEAL_SIZES,
  type MinhwatuState,
  type PlayerCount,
  pendingSeats,
  step,
  viewOf,
  type YakId,
} from "@game/minhwatu-engine";

import { boardProblems, monthCountProblems } from "@/hwatu/learn/realism";
import {
  type PlayedScene,
  passesWith,
  type SelectParams,
  type Picked as SharedPicked,
  type Split,
  selectWith,
} from "@/hwatu/learn/strategy-select-suite";

import {
  capturesOf,
  clearGap,
  deadYaksIn,
  FULL,
  knowingWithout,
  LESSON_CONCEPTS,
  lessonOf,
  MIN_GAP,
  type Move,
  movesOf,
  othersCanTake,
  PICK_MARGIN,
  pickMargin,
  pickWith,
  playersOf,
  sameMove,
  shortcutHits,
  slotSeed,
  splittingConcepts,
  statusOf,
  valueWith,
  YAK_CONCEPTS,
  YAK_RULES,
  YAKS,
  type YakConcept,
  type YakScene,
  yakHave,
} from "./yak-quiz";
import { compareMoves, expertMove } from "./yak-rollout-suite";

const MONTHS: readonly Month[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/** 선 자리를 0번(나)으로, 차례대로 1·2…번으로 돌린다 */
const fromDealer = <T>(xs: readonly T[], dealer: number): T[] =>
  xs.map((_, i) => xs[(dealer + i) % xs.length] as T);

/** 고정 씨앗으로 중수들이 첫 판을 두며 선의 차례 장면을 낸다(판 하나를 다 두고 그 판의 장면을 낸다). 인원은 기본 셋 */
export function* playedScenes(
  games: number,
  seedStart: number,
  players: PlayerCount = YAK_RULES.players,
): Generator<PlayedScene<YakScene>> {
  const rules = { ...YAK_RULES, players };
  for (let g = 0; g < games; g++) {
    const out: PlayedScene<YakScene>[] = [];
    let s: MinhwatuState = createMatch(rules, seedStart + g).state;
    const rng = createRng(seedStart + g + 1);
    const dealer = s.dealer;
    let turn = 0;
    while (s.result === null) {
      const seat = pendingSeats(s)[0];
      if (seat === undefined) break;
      if (seat === dealer && s.phase === "play") {
        out.push({
          game: g,
          turn,
          scene: {
            hand: [...(s.hands[seat] ?? [])],
            floor: [...s.floor],
            captured: fromDealer(s.captured, dealer).map((c) => [...c]),
          },
        });
        turn++;
      }
      const r = step(
        s,
        seat,
        minhwatuIntermediateBot.decide(viewOf(s, seat), rng),
      );
      if (!r.ok) throw new Error(r.error);
      s = r.state;
    }
    yield* out;
  }
}

/**
 * 장면이 실제 판에서 나올 수 있는지(인원은 먹은 패 줄 수, 선인 내가 차례를 시작할 때). 문제가 없으면 빈 배열.
 * - 화투 공용 판정: 48장, 겹친 카드 없음, 달마다 먹은 패 0·2·4장(민화투는 옮겨 가는 카드가 없다)
 * - 장수: 손패는 처음 장수에서 둔 차례만큼 줄고, 더미는 손패 × 인원, 바닥은 그 나머지
 * - 한 차례에 먹을 기회는 두 번(낸 패, 뒤집은 패)이고 한 번에 한 달만 가져오니, 먹은 달 수는 둔 차례 × 2를 넘지 못한다
 * - 바닥에 같은 달 넉 장은 없다(처음 깔릴 때 넉 장이면 다시 섞고, 그 뒤로는 셋째 장이 오면 넷을 다 먹는다)
 */
export function sceneProblems(scene: YakScene): string[] {
  const out: string[] = [];
  const players = playersOf(scene);
  const start = DEAL_SIZES[players]?.hand ?? 0;
  if (!(players in DEAL_SIZES)) out.push(`인원 ${players}명`);
  const k = scene.hand.length;
  const played = start - k;
  if (k < 1 || played < 0) out.push(`손패 ${k}장`);
  const deck = k * players;
  const othersHands = k * (players - 1);
  const total =
    scene.captured.flat().length +
    scene.floor.length +
    scene.hand.length +
    othersHands +
    deck;
  if (total !== 48) out.push(`판 전체 ${total}장`);
  out.push(...boardProblems({ captured: scene.captured }));
  // 화투 공용 달 수 판정: 모두 같은 차례 수만큼 뒀으니 먹을 기회는 둔 차례 × 2
  out.push(
    ...monthCountProblems(
      scene.captured,
      scene.captured.map(() => played * 2),
    ),
  );
  for (const m of MONTHS) {
    const n = scene.floor.filter((id) => cardOf(id).month === m).length;
    if (n >= 4) out.push(`바닥에 ${m}월 ${n}장`);
  }
  return out;
}

/**
 * 개념마다 아는 판정과 모르는 판정이 갈리는 곳(두 판정 모두 가름 폭이 넉넉할 때만).
 * 죽은 약 개념은 모르는 판정의 수가 실제로 아무도 못 이루는 약 카드를 먹을 때만(남이 혼자 모으는 약은 막기의 일이다)
 */
export function splitsOf(scene: YakScene): Split<Move, YakConcept>[] {
  const moves = movesOf(scene);
  if (moves.length < 2) return [];
  if (pickMargin(scene, moves, FULL) < PICK_MARGIN) return [];
  const answer = moves[pickWith(scene, moves, FULL)] as Move;
  return YAK_CONCEPTS.flatMap((concept) => {
    const naiveKnows = knowingWithout(concept);
    if (pickMargin(scene, moves, naiveKnows) < PICK_MARGIN) return [];
    const naive = moves[pickWith(scene, moves, naiveKnows)] as Move;
    if (sameMove(naive, answer)) return [];
    if (
      concept === "dead" &&
      deadYaksIn(scene, capturesOf(scene, naive)).length === 0
    )
      return [];
    return [{ concept, answer, naive }];
  });
}

/** 보기 수: 손패가 셋 이상이면 셋, 둘이면 둘 */
export const OPTION_COUNT = 3;
export const MIN_OPTIONS = 2;

/** 보기: 정답·모르는 판정의 수, 그다음은 아는 판정 값이 큰 차례(같은 카드를 두 가지로 먹는 수는 한 보기로만) */
export function optionsOf(
  scene: YakScene,
  split: Split<Move, YakConcept>,
): Move[] {
  const rest = movesOf(scene)
    .filter((m) => m.card !== split.answer.card && m.card !== split.naive.card)
    .map((m) => ({ m, v: valueWith(scene, m, FULL) }))
    .sort((a, b) => b.v - a.v)
    .map(({ m }) => m)
    .filter((m, i, all) => all.findIndex((x) => x.card === m.card) === i);
  return [split.answer, split.naive, ...rest].slice(0, OPTION_COUNT);
}

/**
 * 막기 문제의 보기: 다른 보기로 먹을 바닥 카드는 지금 먹지 않으면 남이 가져갈 수 있어야 한다(풀이가 「막느라 그 카드를
 * 먹지 못한다」고 읽히니, 다음 차례에도 나만 먹을 수 있는 카드면 쓰지 않는다). 아니면 빈 보기(쓰지 않음)
 */
export function blockOptionsOf(
  scene: YakScene,
  split: Split<Move, YakConcept>,
): Move[] {
  const options = optionsOf(scene, split);
  if (
    split.concept === "block" &&
    !options.slice(1).every((o) => othersCanTake(scene, o))
  )
    return [];
  return options;
}

/** 두 개념을 모두 모르는 판정(카드 점수와 내 약 진행만 본다)이 정답을 고르는가 */
export const naiveAllRight = (scene: YakScene, options: readonly Move[]) =>
  pickWith(scene, options, knowingWithout(...YAK_CONCEPTS)) === 0;

/** 고른 장면 */
export type Picked = SharedPicked<YakScene, Move, YakConcept>;

export interface YakSelectParams extends SelectParams {
  /** 개념마다 고를 장면 수 */
  perConcept: Record<YakConcept, number>;
}

/**
 * 기록(yak-bench.json)을 만든 값: 판 수 상한·첫 시드·굴릴 세계 수·개념마다 장면 수.
 * 막기 여덟 + 죽은 약 일곱 = 문제 열다섯(커리큘럼 「문제 15 안팎」). 판은 개념마다 다 고르면 멈춘다. 「약 카드를 먹는 보기」
 * 지름길을 피하는 막기 장면이 드물어 상한을 넉넉히 둔다. 「같은 달 빼고 고르기」 지름길을 넣은 뒤(2026-12-10) 12만 판으로는
 * 막기 일곱만 차서 40만 판으로 올렸다
 */
export const YAK_SELECT: YakSelectParams = {
  games: 400_000,
  seedStart: 70_000,
  worlds: 600,
  perConcept: { block: 8, dead: 7 },
};

/** 보기는 「어느 카드를 낼까」만 묻고, 모든 보기가 바닥 카드를 먹는다(먹어서 막거나 먹을 카드를 고르는 판단) */
export function optionsOk(scene: YakScene, options: readonly Move[]): boolean {
  return (
    options.length >= MIN_OPTIONS &&
    options.every(
      (o) =>
        !o.target &&
        movesOf(scene).filter((m) => m.card === o.card).length === 1 &&
        scene.floor.some((f) => cardOf(f).month === cardOf(o.card).month),
    )
  );
}

/** 고수 컴퓨터를 두 씨앗으로 돌려 둘 다 정답과 같은 수를 고르는가 */
export const EXPERT_SEEDS = [1, 2] as const;
export const expertAgrees = (scene: YakScene, answer: Move) =>
  EXPERT_SEEDS.every((seed) =>
    sameMove(expertMove(scene, createRng(seed)), answer),
  );

/** 장면 고르기(화투 공용 `selectWith`): 개념마다 기준을 넘는 장면을 앞에서부터, 한 판에서 하나만 */
export function selectProblems(
  p: YakSelectParams,
  log?: (line: string) => void,
): Picked[] {
  return selectWith<YakScene, Move, YakConcept>(
    {
      concepts: YAK_CONCEPTS,
      perConcept: (c) => p.perConcept[c],
      lessonOf,
      lessonTarget: (lesson) =>
        (LESSON_CONCEPTS[lesson] ?? []).reduce(
          (n, c) => n + p.perConcept[c],
          0,
        ),
      sceneProblems,
      splits: splitsOf,
      options: blockOptionsOf,
      optionsOk: (options, s) => optionsOk(s, options),
      splitting: splittingConcepts,
      shortcutHits,
      slotSeed,
      moves: movesOf,
      compare: (s, moves, game) =>
        compareMoves(s, moves, p.worlds, p.seedStart + game),
      // 풀이는 차이를 소수 첫째 자리로 보이니, 보인 값으로도 기준 점수를 넘어야 한다(「5.0점」이 「5점 넘게」와 어긋나지 않게)
      passes: (c, options) =>
        passesWith(
          c,
          options,
          sameMove,
          (g) => clearGap(g) && Math.round(g.diff * 10) / 10 > MIN_GAP,
        ),
      expertAgrees,
      // 단원과 개념마다의 묶음 모두: 두 개념을 다 모르는 판정은 반 넘게, 어느 지름길도 3분의 1 넘게 틀린다
      naiveAllRight,
      conceptGroups: true,
    },
    playedScenes(p.games, p.seedStart),
    log,
  );
}

/* ───────────────────────── 퀴즈 장면: 약이 살았나 ───────────────────────── */

/** 퀴즈 하나: 장면(먹은 패만 본다)과 묻는 약 */
export interface StatusPicked {
  game: number;
  turn: number;
  yak: YakId;
  captured: string[][];
}

/**
 * 퀴즈 장면 고르기: 같은 판들에서, 남이 먹은 카드를 몰라서는 틀리는 약(아무도 못 이룸, 한 사람만 이룸)을 고른다.
 * 퀴즈마다 다른 약, 한 판에서 하나만. 답은 `pattern` 차례(none·only)로 돌려 한 답으로 쏠리지 않게 한다
 */
export const STATUS_PATTERN = ["none", "only", "none", "only", "none"] as const;
/** 퀴즈 장면을 찾는 판 수 상한(문제와 같은 첫 시드부터) */
export const QUIZ_GAMES = 2_000;
export function selectStatusQuizzes(
  games: number,
  seedStart: number,
): StatusPicked[] {
  const out: StatusPicked[] = [];
  const usedGames = new Set<number>();
  for (const p of playedScenes(games, seedStart)) {
    const want = STATUS_PATTERN[out.length];
    if (!want) break;
    if (usedGames.has(p.game) || sceneProblems(p.scene).length > 0) continue;
    for (const { id } of YAKS) {
      if (out.some((q) => q.yak === id)) continue;
      const known = statusOf(p.scene.captured, id, true);
      const naive = statusOf(p.scene.captured, id, false);
      if (known.kind !== want || naive.kind === known.kind) continue;
      // 한 사람만이면 그 사람이 약 카드를 두 장 이상 모은 장면(모으는 중인 약), 죽은 약이면 두 사람 이상이 그 약 카드를 먹은 장면
      const holders = p.scene.captured.filter((c) => yakHave(c, id) > 0);
      if (want === "only" && holders.some((c) => yakHave(c, id) < 2)) continue;
      if (want === "none" && holders.length < 2) continue;
      out.push({
        game: p.game,
        turn: p.turn,
        yak: id,
        captured: p.scene.captured,
      });
      usedGames.add(p.game);
      break;
    }
  }
  return out;
}
