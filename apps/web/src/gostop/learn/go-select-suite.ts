// 시험 도우미(bench·단위 시험에서만 불러 쓴다): 고스톱 「고 할까 스톱할까」 장면 고르기(docs/60-curriculum-gostop.md 4절 ⑦, G13).
//
// 1. 고정 씨앗으로 맞고를 컴퓨터 중수 둘이 둬 보고, 내 자리(0번)가 고·스톱을 고를 차례마다 내 자리에서 보이는 것을 장면으로 옮긴다.
//    판 흐름이 장면 꼴로 다 담기지 않는 차례(둘째 판부터, 흔들기·폭탄, 뻑이 쌓인 바닥, 상대가 고를 부름)는 건너뛴다.
// 2. 실제 판에서 나올 수 있는 장면만 남긴다(화투 공용 판정 `realism.ts`와 맞고 흐름 조건).
// 3. 판정이 개념 하나로만 갈리는 장면(`goSplitting`이 그 개념 하나)을 찾는다.
// 4. 고와 스톱을 같은 세계로 굴려, 판정의 답이 평균이 더 높고 그 차이가 기준(0.5점 넘게, 표준오차 세 배 넘게, 보인 값으로도)을
//    넘는 장면만 남긴다.
// 5. 고수 컴퓨터(고·스톱을 120번 굴려 정한다)가 씨앗 1~21 모두에서 같은 답을 고르는 장면만 남긴다.
// 6. 단원 묶음 검사: 보기 글 지름길(「고」·「스톱」 고르기·빼기, 가장 짧은·긴 보기)이 3분의 1 넘게 틀리고, 한 정답 글이 반을 넘지
//    않고, 개념을 모두 모르는 판정은 반 넘게 틀린다. 묶음이 다 찼을 때의 문제 수를 분모로 문제를 더할 때마다 본다.
//    화면 정답 자리는 배우기 틀(`tutorial/answer-slots.ts`)이 정하고 `tutorial-answer-slots.test.ts`가 본다.
//
// 개념 묶음마다의 보기 글 지름길은 보지 않는다. 보기가 「고」·「스톱」 둘뿐이고, 판정에서 개념 하나를 모르면 한쪽으로만 기운다
// (남은 차례를 모르면 스톱 쪽, 상대 점수를 모르면 고 쪽). 그래서 한 개념 묶음 안의 정답은 늘 같은 글이다. 물음은 개념을
// 말하지 않으니 푸는 사람은 문제가 어느 묶음인지 모른다. 단원 묶음에서는 두 쪽이 섞인다.

import { createRng, shuffleInPlace } from "@game/core/rng";
import { gostopExpertBot, greedyDecide } from "@game/gostop-ai";
import {
  createMatch,
  decisionFor,
  type GostopState,
  MATGO_RULES,
  step,
  viewOf,
} from "@game/gostop-engine";
import { type Month, monthOf } from "@game/hwatu";

import { boardProblems, gostopMovable } from "@/hwatu/learn/realism";
import {
  type Comparison,
  compareWith,
} from "@/hwatu/learn/strategy-select-suite";
import {
  guessMissesEnough,
  optionShortcutHits,
} from "@/tutorial/option-shortcuts";

import { DEFAULT_GUKJIN } from "../settings";
import type { GoTally } from "./go-facts";
import {
  FULL,
  GO_CONCEPTS,
  GO_MOVES,
  GO_OPTIONS,
  type GoConcept,
  type GoMove,
  type GoScene,
  goSplitting,
  goState,
  goWith,
  ME,
  NONE,
  OPP,
  oppNear,
  scoreOf,
  stopBaks,
  threshold,
  unseenOf,
} from "./go-quiz";
import { clearGap, MIN_GAP } from "./strategy-quiz";
import { rollout } from "./strategy-rollout-suite";

const RULES = { ...MATGO_RULES, gukjin: DEFAULT_GUKJIN };
const MONTHS: readonly Month[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/** 둬 본 판의 장면 하나 */
export interface PlayedGo {
  /** 판 시드 */
  game: number;
  scene: GoScene;
}

/** 장면 꼴에 판 흐름이 다 담기는 고·스톱 차례인가(내 차례, 첫 판, 흔들기·폭탄·뻑 없음, 상대 고 없음) */
function plainGoStop(s: GostopState): boolean {
  return (
    s.roundNumber === 1 &&
    s.stage === "goStop" &&
    s.turn === ME &&
    s.stacks.length === 0 &&
    s.shakes.every((x) => x === 0) &&
    s.flipOwed.every((x) => x === 0) &&
    (s.goCount[OPP] ?? 0) === 0
  );
}

/** 고정 씨앗으로 중수 둘이 맞고 첫 판을 두며 내 고·스톱 장면을 낸다 */
export function* playedGoScenes(
  games: number,
  seedStart: number,
): Generator<PlayedGo> {
  for (let g = 0; g < games; g++) {
    const seed = seedStart + g;
    let s = createMatch(RULES, seed).state;
    const rng = createRng(seed + 1);
    while (s.phase === "play" && s.roundNumber === 1) {
      const seat = s.turn;
      if (!decisionFor(s, seat)) break;
      if (plainGoStop(s)) {
        const view = viewOf(s, ME);
        yield {
          game: seed,
          scene: {
            hand: [...view.hand],
            floor: [...view.floor],
            captured: [
              [...(view.captured[ME] ?? [])],
              [...(view.captured[OPP] ?? [])],
            ],
            oppHand: view.handCounts[OPP] ?? 0,
            goCount: view.goCount[ME] ?? 0,
            lastGoScore: view.lastGoScore[ME] ?? 0,
          },
        };
      }
      const r = step(s, seat, greedyDecide(viewOf(s, seat), rng));
      if (!r.ok) throw new Error(r.error);
      s = r.state;
    }
  }
}

/** 장면이 실제 판에서 나올 수 있는지(맞고, 흔들기·폭탄·뻑 없이 내가 고·스톱을 고를 때). 문제가 없으면 빈 배열 */
export function goSceneProblems(scene: GoScene): string[] {
  const out: string[] = [];
  const unseen = unseenOf(scene);
  const hand = scene.hand.length;
  if (unseen.length !== scene.oppHand + hand + scene.oppHand)
    out.push(
      `못 본 카드 ${unseen.length}장이 상대 손패·더미 장수와 맞지 않는다`,
    );
  if (scene.oppHand !== hand && scene.oppHand !== hand + 1)
    out.push(`손패 ${hand}장에 상대 손패 ${scene.oppHand}장`);
  if (hand === 0 && scene.oppHand === 0)
    out.push("마지막 차례에는 고·스톱을 묻지 않는다");
  out.push(
    ...boardProblems({
      captured: scene.captured,
      others: [...scene.floor, ...scene.hand, ...unseen],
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
  const mine = scoreOf(scene.captured[ME]);
  const theirs = scoreOf(scene.captured[OPP]);
  if (mine < threshold()) out.push(`내 점수 ${mine}점은 기준 아래`);
  if (theirs >= threshold()) out.push(`상대가 고를 부르지 않고 ${theirs}점`);
  if (scene.goCount === 0 && scene.lastGoScore !== 0)
    out.push("고 없이 마지막 고 점수가 있다");
  if (
    scene.goCount > 0 &&
    (scene.lastGoScore < threshold() || scene.lastGoScore >= mine)
  )
    out.push(
      `마지막 고 점수 ${scene.lastGoScore}점이 지금 ${mine}점과 맞지 않는다`,
    );
  return out;
}

/* ───────────────────────── 굴려 보기 ───────────────────────── */

/** 못 본 카드를 고르게 섞어 상대 손패와 더미에 나눈 판 */
export const goWorld = (scene: GoScene, rng: ReturnType<typeof createRng>) =>
  goState(scene, shuffleInPlace(rng, unseenOf(scene)));

const applyGo = (s: GostopState, m: GoMove): GostopState => {
  const r = step(s, ME, { type: m });
  if (!r.ok) throw new Error(r.error);
  return r.state;
};

/** 고와 스톱을 같은 세계로 굴려 견준다(화투 공용 `compareWith`, 결정적). 스톱은 판이 바로 끝나 세계마다 같은 값이다 */
export function compareGo(
  scene: GoScene,
  worlds: number,
  seed: number,
): Comparison<GoMove> {
  return compareWith(
    { world: (rng) => goWorld(scene, rng), apply: applyGo, rollout },
    GO_MOVES,
    worlds,
    seed,
  );
}

/** 두 수의 평균 차이(정답 − 다른 쪽)와 그 표준오차 */
export function goGap(c: Comparison<GoMove>, answer: GoMove) {
  const a = c.stats.findIndex((s) => s.move === answer);
  const o = c.stats.findIndex((s) => s.move !== answer);
  const diff = (c.stats[a]?.mean ?? 0) - (c.stats[o]?.mean ?? 0);
  return { diff, se: c.gaps[c.best === a ? o : a]?.se ?? 0 };
}

/** 굴려 보기 기준: 정답의 평균이 더 높고, 차이가 기준(0.5점 넘게, 표준오차 세 배 넘게)을 넘고, 소수 첫째 자리로 보인 차이도 기준을 넘는다 */
export function goPasses(c: Comparison<GoMove>, answer: GoMove): boolean {
  const g = goGap(c, answer);
  return g.diff > 0 && clearGap(g) && Math.round(g.diff * 10) / 10 > MIN_GAP;
}

/** 고수 컴퓨터를 돌려 보는 씨앗(다시 보기 해설이 걸음 번호 + 1을 씨앗으로 쓰는 범위와 같은 1~21) */
export const EXPERT_SEEDS = Array.from({ length: 21 }, (_, i) => i + 1);

/** 고수 컴퓨터가 그 장면에서 고르는 것(고수는 자기 화면만 보니 못 본 카드를 어떻게 채웠든 같다) */
export function expertGo(scene: GoScene, seed: number): GoMove {
  const view = viewOf(goState(scene, unseenOf(scene)), ME);
  const a = gostopExpertBot.decide(view, createRng(seed));
  if (a.type !== "go" && a.type !== "stop")
    throw new Error(`고·스톱이 아니다: ${a.type}`);
  return a.type;
}

/** 고수 컴퓨터가 모든 씨앗에서 그 답을 고르는가 */
export const expertAgrees = (scene: GoScene, answer: GoMove) =>
  EXPERT_SEEDS.every((seed) => expertGo(scene, seed) === answer);

/* ───────────────────────── 묶음 검사 ───────────────────────── */

/** 묶음 검사에 넣는 문제 하나 */
export interface GoGroupProblem {
  scene: GoScene;
  answer: GoMove;
}

/**
 * 단원 묶음에서 걸리는 곳(없으면 빈 배열). 분모 `target`은 묶음이 다 찼을 때의 문제 수다.
 * - 보기 글 지름길(「고」·「스톱」 고르기·빼기, 수·글자 수로 고르기): 맞힌 수 < target × 2/3
 * - 한 정답 글: target의 반 이하
 * - 개념을 모두 모르는 판정: 맞힌 수 < target / 2
 * 화면 자리로 찍는 지름길은 배우기 틀이 정한 자리에서 `tutorial-answer-slots.test.ts`가 본다
 */
export function goGroupFaults(
  problems: readonly GoGroupProblem[],
  target: number,
): string[] {
  const out: string[] = [];
  const asked = problems.map((p) => ({
    options: GO_OPTIONS,
    answer: GO_MOVES.indexOf(p.answer),
  }));
  for (const [name, hits] of optionShortcutHits(asked))
    if (/^(pos |화면 )/.test(name)) continue;
    else if (!guessMissesEnough(hits, target))
      out.push(`${name} ${hits.toFixed(2)}/${target}`);
  for (const move of GO_MOVES) {
    const n = problems.filter((p) => p.answer === move).length;
    if (n > target / 2) out.push(`정답 「${move}」 ${n}/${target}`);
  }
  const right = problems.filter((p) => goWith(p.scene, NONE) === p.answer);
  if (right.length >= target / 2)
    out.push(`개념을 모두 모르는 판정 ${right.length}/${target}`);
  return out;
}

/* ───────────────────────── 판정 규칙이 맞는 정도 ───────────────────────── */

/**
 * 장면을 나누는 규칙: 손패 없음 → 상대가 가까움 → 지금 스톱하면 상대가 박을 씀 → 그 밖. 판정(`goWith`)은 앞의 둘만 스톱으로
 * 보고, 박 칸은 개념에서 뺀 「박 받기」가 맞았는지 보려고 따로 센다
 */
export type GoRule = "noHand" | "near" | "bak" | "go";
export function goRuleOf(scene: GoScene): GoRule {
  if (scene.hand.length === 0) return "noHand";
  if (oppNear(scene)) return "near";
  if (stopBaks(scene).length > 0) return "bak";
  return "go";
}

/** 굴려 보기 결과: 스톱이 뚜렷하게 나음, 고가 뚜렷하게 나음, 차이가 기준 안 */
export type { GoTally };

export interface GoAgreement {
  games: number;
  seedStart: number;
  worlds: number;
  /** 판정 규칙마다 굴려 보기 결과 */
  byRule: Record<GoRule, GoTally>;
  /** 손패가 있고 박이 없는 장면을 상대 점수마다(「가깝다」 경계를 정한 근거) */
  byOpp: Record<number, GoTally>;
  /** 상대가 멀고 박이 없는 장면을 내 손패 장수마다(1·2·3장 이상, 「남은 차례」 개념의 근거) */
  byHand: Record<"1" | "2" | "3+", GoTally>;
}

/** 조사 값. 첫 시드는 장면 고르기와 같다(고르기는 기록 `go.gamesUsed`판까지만 썼다) */
export const GO_AGREEMENT = { games: 2_000, seedStart: 1_200_000, worlds: 600 };

/**
 * 실제 판에서 나올 수 있는 고·스톱 장면 모두를 굴려 보고, 판정 규칙마다 굴려 보기가 뚜렷하게 스톱·고를 가리킨 수를 센다.
 * 설명 쪽의 어림 규칙(손패가 없으면, 상대가 기준까지 4점 이하면 스톱, 손패가 남고 상대가 멀면 고)이 얼마나 맞는지와, 개념에서
 * 뺀 「박을 쓰면 스톱」이 왜 틀렸는지 보이는 근거다
 */
export function goAgreement(
  p: typeof GO_AGREEMENT,
  log?: (line: string) => void,
): GoAgreement {
  const empty = (): GoTally => ({ stop: 0, go: 0, unclear: 0 });
  const byRule: Record<GoRule, GoTally> = {
    noHand: empty(),
    near: empty(),
    bak: empty(),
    go: empty(),
  };
  const byOpp: Record<number, GoTally> = {};
  const byHand: Record<"1" | "2" | "3+", GoTally> = {
    "1": empty(),
    "2": empty(),
    "3+": empty(),
  };
  let n = 0;
  for (const s of playedGoScenes(p.games, p.seedStart)) {
    if (goSceneProblems(s.scene).length > 0) continue;
    const c = compareGo(s.scene, p.worlds, s.game);
    const result: keyof GoTally = goPasses(c, "stop")
      ? "stop"
      : goPasses(c, "go")
        ? "go"
        : "unclear";
    const rule = goRuleOf(s.scene);
    byRule[rule][result]++;
    if (s.scene.hand.length > 0 && stopBaks(s.scene).length === 0) {
      const opp = scoreOf(s.scene.captured[OPP]);
      byOpp[opp] ??= empty();
      (byOpp[opp] as GoTally)[result]++;
      if (!oppNear(s.scene)) {
        const h = s.scene.hand.length;
        byHand[h >= 3 ? "3+" : h === 2 ? "2" : "1"][result]++;
      }
    }
    if (++n % 100 === 0) log?.(`고·스톱 장면 ${n}개 굴림`);
  }
  return { ...p, byRule, byOpp, byHand };
}

/* ───────────────────────── 고르기 ───────────────────────── */

/** 고른 문제 */
export interface GoPicked {
  game: number;
  concept: GoConcept;
  scene: GoScene;
  answer: GoMove;
  comparison: Comparison<GoMove>;
}

export interface GoSelectParams {
  games: number;
  seedStart: number;
  worlds: number;
  /** 개념마다 문제 수 */
  perConcept: Record<GoConcept, number>;
}

/**
 * 기록(go-bench.json)을 만든 값. 첫 시드는 기본 전략(50,000부터)·남은 패 세기와 겹치지 않게 둔다.
 * 남은 차례 넷(정답 고), 상대 점수 넷(정답 스톱). 「고」·「스톱」이 반씩이라 보기 글 지름길이 4/8에 머문다. 개념을 모두 모르는
 * 판정이 반 넘게 틀리려면 상대 점수 문제 가운데 손패가 셋 이상인 장면이 하나는 있어야 한다(그 판정은 손패가 셋보다 적으면
 * 스톱한다)
 */
export const GO_SELECT: GoSelectParams = {
  games: 20_000,
  seedStart: 1_200_000,
  worlds: 600,
  perConcept: { turns: 4, threat: 4 },
};

/** 장면 고르기: 개념마다 기준을 넘는 장면을 앞에서부터(한 판에서 하나만) */
export function selectGo(
  p: GoSelectParams,
  log?: (line: string) => void,
): { problems: GoPicked[]; gamesUsed: number; scenes: number } {
  const target = GO_CONCEPTS.reduce((n, c) => n + p.perConcept[c], 0);
  const out: GoPicked[] = [];
  const used = new Set<number>();
  let scenes = 0;
  let last = p.seedStart;
  for (const s of playedGoScenes(p.games, p.seedStart)) {
    scenes++;
    last = s.game;
    if (used.has(s.game)) continue;
    if (goSceneProblems(s.scene).length > 0) continue;
    const splitting = goSplitting(s.scene);
    if (splitting.length !== 1) continue;
    const concept = splitting[0] as GoConcept;
    if (
      out.filter((x) => x.concept === concept).length >= p.perConcept[concept]
    )
      continue;
    const answer = goWith(s.scene, FULL);
    if (goGroupFaults([...out, { scene: s.scene, answer }], target).length > 0)
      continue;
    const comparison = compareGo(s.scene, p.worlds, s.game);
    const ok = goPasses(comparison, answer);
    const agree = ok && expertAgrees(s.scene, answer);
    log?.(
      `${concept} 판 ${s.game}: ${answer} ${ok ? "통과" : "기준 못 넘음"}${ok ? (agree ? ", 고수 같음" : ", 고수 다름") : ""}`,
    );
    if (!ok || !agree) continue;
    used.add(s.game);
    out.push({ game: s.game, concept, scene: s.scene, answer, comparison });
    if (out.length === target) break;
  }
  return { problems: out, gamesUsed: last - p.seedStart + 1, scenes };
}
