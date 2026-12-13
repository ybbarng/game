// 시험 도우미(bench·단위 시험에서만 불러 쓴다): 고스톱 「흔들기·폭탄 할까」의 「폭탄 뒤 더미만 뒤집을까」 장면 고르기
// (docs/60-curriculum-gostop.md 4절 ⑦, G12). 화투 공용 장면 고르기(`hwatu/learn/strategy-select-suite.ts` `selectWith`)를 쓴다.
//
// 1. 고정 씨앗으로 맞고를 컴퓨터 중수 둘이 둬 보고, 내 자리(0번)가 폭탄을 한 뒤 더미만 뒤집는 차례가 남은 채 낼 차례마다 내
//    자리에서 보이는 것을 장면으로 옮긴다. 판 흐름이 장면 꼴로 다 담기지 않는 차례(둘째 판부터, 폭탄 말고 흔들기, 상대의
//    흔들기·폭탄, 뻑이 쌓인 바닥, 고를 부름)는 건너뛴다.
// 2. 실제 판에서 나올 수 있는 장면만 남긴다(화투 공용 판정 `realism.ts`와 폭탄 뒤 맞고 흐름 조건, `flipSceneProblems`).
// 3. 손패가 두 장이고, 짝이 맞는 카드가 하나(바닥 짝 한 장)이거나 없는 장면에서 판정이 개념으로 갈리는 곳을 찾는다.
//    보기는 그 차례의 모든 수(더미만 뒤집기, 손패 두 장)다.
// 4. 지름길(아래)이 단원 묶음에서 다 골랐을 때 3분의 1 넘게 틀리고, 개념을 모르는 판정이 반 넘게 틀리고, 정답 화면 자리를
//    공용 셈으로 정할 수 있는 장면만(공용 `lessonSlots`).
// 5. 모든 수를 같은 세계로 굴려, 정답이 평균 1등이고 다른 두 보기보다 기준(0.5점 넘게, 표준오차 세 배 넘게) 넘게 나은 장면만.
// 6. 고수 컴퓨터가 씨앗 1~21 모두에서 정답과 같은 수를 고르는 장면만.
//
// 지름길은 두 갈래다.
// - 보기 글(「더미만 뒤집기」·「가 카드 내기」): 공용 `optionShortcutHits`(글 고르기·빼기, 글자 수, 빼기 두 번까지).
//   화면 자리로 찍는 지름길은 정답 화면 자리 검사(`groupFaults`의 차례 지름길, `tutorial-answer-slots.test.ts`)와 단원 시험
//   (flip-lessons.test.ts, 실제 화면 차례로 보기 글 지름길 모두)이 본다.
// - 카드 겉모습: 화투 공용 `strategy-pick.ts`의 지름길(낼 카드 종류·카드·달, 가져오는 카드, 같은 달로 한 번 빼고 하나 고르기)
//   과 같은 이름·같은 셈을 뒤집기 보기가 섞인 보기에 넓힌 것(`flipCardShortcuts`). 뒤집기는 카드가 아니라, 카드의 겉모습을
//   「지닌」 보기를 고르는 단서에는 들지 않고 「지니지 않은」 보기를 고르는 단서에는 든다(「피를 피한다」면 뒤집기도 고를 수 있다).
//   달이 없어 다른 보기와 달이 같지 않다. 뒤집기 보기가 없을 때 공용 셈과 같은 값을 내는지 시험이 본다. 여기에 뒤집기 보기가
//   들면 갈리는 수 갈래(뒤집기, 먹는 카드, 바닥에 놓이는 카드)마다 고르기·피하기를 더한다(`FLIP_KIND_CUES`). 그 가운데
//   「바닥에 놓이는 카드를 피한다」는 개념의 정의와 같은 단서라 이름 붙은 예외로 묶음 검사에서 뺀다(`FLIP_DEFINITION_SHORTCUTS`).
//   보기 글의 화면 자리를 섞은 지름길(「「더미만 뒤집기」 빼기 → 화면 첫 보기」 등)은 단원 시험이 실제 화면 차례로 센다.

import { createRng, type RngState, shuffleInPlace } from "@game/core/rng";
import { gostopExpertBot, greedyDecide } from "@game/gostop-ai";
import {
  type Action,
  createMatch,
  decisionFor,
  type GostopState,
  goThreshold,
  step,
  viewOf,
} from "@game/gostop-engine";
import { cardOf, type Month, monthOf } from "@game/hwatu";

import { boardProblems, gostopMovable } from "@/hwatu/learn/realism";
import {
  CARD_KINDS,
  type CardKind,
  cardKind,
  SAME_MONTH_PREFIX,
  type ShortcutProblem,
} from "@/hwatu/learn/strategy-pick";
import {
  type Comparison,
  compareWith,
  type GroupRules,
  type Picked,
  type PlayedScene,
  passesWith,
  type Selector,
  selectWith,
} from "@/hwatu/learn/strategy-select-suite";
import { obj, subj } from "@/lib/josa";
import { optionShortcutHits } from "@/tutorial/option-shortcuts";

import {
  deckOf,
  eatersOf,
  FLIP,
  FLIP_CONCEPTS,
  FLIP_HAND,
  FLIP_RULES,
  type FlipConcept,
  type FlipMove,
  type FlipScene,
  FULL,
  flipMovesOf,
  flipState,
  flipWith,
  floorMatches,
  isFlip,
  knowingWithout,
  ME,
  moveLabel,
  NONE,
  OPP,
  sameFlipMove,
  scoreOf,
  unseenOf,
} from "./flip-quiz";
import { clearGap } from "./strategy-quiz";
import { rollout } from "./strategy-rollout-suite";

const MONTHS: readonly Month[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/** 이 문제를 두는 단원 */
export const FLIP_LESSON = "judge-shake";

/* ───────────────────────── 둬 본 판 ───────────────────────── */

/** 장면 꼴에 판 흐름이 다 담기는 차례인가(첫 판, 내가 낼 차례, 내 폭탄 하나 말고 흔들기 없음, 상대 흔들기·폭탄 없음, 이 판에 뻑·고 없음) */
function flipTurn(s: GostopState): boolean {
  return (
    s.roundNumber === 1 &&
    s.stage === "play" &&
    s.turn === ME &&
    (s.flipOwed[ME] ?? 0) > 0 &&
    (s.flipOwed[OPP] ?? 0) === 0 &&
    s.shakes[ME] === 1 &&
    s.shakes[OPP] === 0 &&
    s.revealed.every((r) => r.length === 0) &&
    s.stacks.length === 0 &&
    s.ppeok.every((n) => n === 0) &&
    s.goCount.every((g) => g === 0)
  );
}

/** 고정 씨앗으로 중수 둘이 맞고 첫 판을 두며, 내가 폭탄을 한 뒤 더미만 뒤집는 차례가 남은 내 차례 장면을 낸다 */
export function* playedFlipScenes(
  games: number,
  seedStart: number,
): Generator<PlayedScene<FlipScene>> {
  for (let g = 0; g < games; g++) {
    const seed = seedStart + g;
    let s = createMatch(FLIP_RULES, seed).state;
    const rng = createRng(seed + 1);
    let turn = 0;
    let bombMonth: Month | null = null;
    while (s.phase === "play" && s.roundNumber === 1) {
      const seat = s.turn;
      const d = decisionFor(s, seat);
      if (!d) break;
      if (seat === ME && d.kind === "play" && s.stage === "play") {
        if (bombMonth !== null && flipTurn(s)) {
          const view = viewOf(s, ME);
          yield {
            game: seed,
            turn,
            scene: {
              hand: [...view.hand],
              floor: [...view.floor],
              captured: [
                [...(view.captured[ME] ?? [])],
                [...(view.captured[OPP] ?? [])],
              ],
              oppHand: view.handCounts[OPP] ?? 0,
              flips: view.flipOwed[ME] ?? 0,
              bombMonth,
            },
          };
        }
        turn++;
      }
      const a = greedyDecide(viewOf(s, seat), rng);
      if (seat === ME && a.type === "bomb") bombMonth = a.month;
      const r = step(s, seat, a);
      if (!r.ok) throw new Error(r.error);
      s = r.state;
    }
  }
}

/** 장면이 실제 판에서 나올 수 있는지(맞고, 내 폭탄 뒤 더미만 뒤집는 차례가 남은 내 차례). 문제가 없으면 빈 배열 */
export function flipSceneProblems(scene: FlipScene): string[] {
  const out: string[] = [];
  const unseen = unseenOf(scene);
  const left = scene.hand.length + scene.flips;
  if (unseen.length !== scene.oppHand + deckOf(scene))
    out.push(
      `못 본 카드 ${unseen.length}장이 상대 손패 ${scene.oppHand}장·더미 ${deckOf(scene)}장과 맞지 않는다`,
    );
  // 내 차례를 시작할 때: 상대가 이번 바퀴에 먼저 냈으면 한 장 적다
  if (scene.oppHand !== left && scene.oppHand !== left - 1)
    out.push(`내 남은 차례 ${left}번에 상대 손패 ${scene.oppHand}장`);
  // 폭탄 한 번이 뒤집기만 하는 차례 둘을 남기고, 쓸 때마다 하나씩 준다
  if (scene.flips < 1 || scene.flips > 2)
    out.push(`더미만 뒤집는 차례 ${scene.flips}번`);
  // 폭탄을 한 달 넉 장은 모두 먹은 패에 있고, 피가 아닌 카드는 내 쪽에 있다(피는 피 받기로 상대에게 갈 수 있다)
  const ofBomb = (ids: readonly string[]) =>
    ids.filter((id) => monthOf(id) === scene.bombMonth);
  const mine = ofBomb(scene.captured[ME]);
  const theirs = ofBomb(scene.captured[OPP]);
  if (
    mine.length + theirs.length !== 4 ||
    theirs.some((id) => !gostopMovable(id))
  )
    out.push(
      `폭탄을 한 ${scene.bombMonth}월 카드가 내 먹은 패에 ${mine.length}장, 상대 먹은 패에 ${theirs.length}장`,
    );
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
  const threshold = goThreshold(FLIP_RULES);
  for (const [seat, cards] of scene.captured.entries()) {
    const score = scoreOf(cards);
    if (score >= threshold)
      out.push(`${seat}번 자리가 고를 부르지 않고 ${score}점`);
  }
  return out;
}

/* ───────────────────────── 굴려 보기 ───────────────────────── */

/** 못 본 카드를 고르게 섞어 상대 손패와 더미에 나눈 판 */
export const flipWorld = (scene: FlipScene, rng: RngState) =>
  flipState(scene, shuffleInPlace(rng, unseenOf(scene)));

/** 내 수를 둔다(짝이 두 장인 카드는 보기로 쓰지 않아 고르기가 생기지 않는다) */
export function applyFlipMove(s: GostopState, m: FlipMove): GostopState {
  const action: Action = isFlip(m)
    ? { type: "flip" }
    : { type: "play", card: m.card };
  const r = step(s, ME, action);
  if (!r.ok) throw new Error(r.error);
  if (r.state.stage === "chooseHand")
    throw new Error(`먹을 카드를 고르는 수다: ${m.card}`);
  return r.state;
}

/** 수들을 같은 세계로 굴려 견준다(화투 공용 `compareWith`, 결정적). 모두를 중수처럼 판 끝까지 둔다 */
export function compareFlip(
  scene: FlipScene,
  moves: readonly FlipMove[],
  worlds: number,
  seed: number,
): Comparison<FlipMove> {
  return compareWith(
    {
      world: (rng) => flipWorld(scene, rng),
      apply: applyFlipMove,
      rollout,
    },
    moves,
    worlds,
    seed,
  );
}

/** 고수 컴퓨터를 돌려 보는 씨앗(고·스톱 문제와 같은 1~21) */
export const EXPERT_SEEDS = Array.from({ length: 21 }, (_, i) => i + 1);

/** 고수 컴퓨터가 그 장면에서 고르는 수(고수는 자기 화면만 보니 못 본 카드를 어떻게 채웠든 같다) */
export function expertFlip(scene: FlipScene, seed: number): FlipMove {
  const view = viewOf(flipState(scene, unseenOf(scene)), ME);
  const a = gostopExpertBot.decide(view, createRng(seed));
  if (a.type === "flip") return FLIP;
  if (a.type !== "play") throw new Error(`낼 차례의 수가 아니다: ${a.type}`);
  return { card: a.card };
}

export const expertAgreesFlip = (scene: FlipScene, answer: FlipMove) =>
  EXPERT_SEEDS.every((seed) => sameFlipMove(expertFlip(scene, seed), answer));

/* ───────────────────────── 지름길 ───────────────────────── */

/** 지름길 하나: 보기와 장면을 받아 고를 수 있는 보기 자리들 */
export interface FlipShortcut {
  name: string;
  pick: (shown: readonly FlipMove[], scene: FlipScene) => number[];
}

/** 조건에 맞는 보기 자리 모두(없으면 모든 보기, 공용 `matching`과 같다) */
function fit(shown: readonly FlipMove[], ok: (m: FlipMove) => boolean) {
  const all = shown.map((_, i) => i);
  const hit = all.filter((i) => ok(shown[i] as FlipMove));
  return hit.length > 0 ? hit : all;
}

/** 카드의 겉 종류(뒤집기는 없다) */
const kindOf = (m: FlipMove): CardKind | null =>
  isFlip(m) ? null : cardKind(m.card);
const monthOfMove = (m: FlipMove): number | null =>
  isFlip(m) ? null : cardOf(m.card).month;

/** 카드 종류의 화면 이름(공용 `strategy-pick.ts`의 지름길 이름과 같게) */
const KIND_NAMES: Record<CardKind, string> = {
  gwang: "광",
  animal: "열끗",
  ribbon: "띠",
  pi: "피",
  ssangpi: "쌍피",
};

/** 같은 달 빼고 고르기에서 남은 보기에서 고르는 겉모습(공용 `pickers`와 같은 차례·이름) */
function flipPickers(): {
  name: string;
  has: (m: FlipMove, scene: FlipScene) => boolean;
}[] {
  const taken = (m: FlipMove, scene: FlipScene) =>
    broughtCards(scene, m).filter((id) => id !== m.card);
  return [
    ...CARD_KINDS.map((k) => ({
      name: `${obj(KIND_NAMES[k])} 고른다`,
      has: (m: FlipMove) => kindOf(m) === k,
    })),
    ...CARD_KINDS.map((k) => ({
      name: `${subj(KIND_NAMES[k])} 아닌 보기를 고른다`,
      has: (m: FlipMove) => kindOf(m) !== k,
    })),
    {
      name: "바닥 카드를 먹는 보기를 고른다",
      has: (m: FlipMove, scene: FlipScene) => taken(m, scene).length > 0,
    },
    ...CARD_KINDS.map((k) => ({
      name: `${obj(KIND_NAMES[k])} 먹는 보기를 고른다`,
      has: (m: FlipMove, scene: FlipScene) =>
        taken(m, scene).some((id) => cardKind(id) === k),
    })),
    ...CARD_KINDS.map((k) => ({
      name: `${obj(KIND_NAMES[k])} 먹지 않는 보기를 고른다`,
      has: (m: FlipMove, scene: FlipScene) =>
        !taken(m, scene).some((id) => cardKind(id) === k),
    })),
  ];
}

/** 그 수로 가져오는 카드(공용 지름길의 `brought`): 낸 카드와 먹는 바닥 카드. 바닥에 놓이거나 뒤집기면 빈 배열 */
export function broughtCards(scene: FlipScene, m: FlipMove): string[] {
  if (isFlip(m)) return [];
  const got = floorMatches(scene, m.card);
  return got.length > 0 ? [m.card, ...got] : [];
}

/**
 * 카드 겉모습 지름길(공용 `strategy-pick.ts`의 `shortcutsFor`·`sameMonthShortcuts`·`broughtShortcuts`와 같은 이름·셈, 뒤집기
 * 보기까지). `problems`는 그 묶음 문제(보기에 나온 카드·달·가져오는 카드로 지름길을 만든다)
 */
export function flipCardShortcuts(
  problems: readonly { options: readonly FlipMove[]; scene: FlipScene }[],
): FlipShortcut[] {
  const out: FlipShortcut[] = [];
  for (const k of CARD_KINDS) {
    out.push({
      name: `고른다 ${k}`,
      pick: (shown) => fit(shown, (m) => kindOf(m) === k),
    });
    out.push({
      name: `피한다 ${k}`,
      pick: (shown) => fit(shown, (m) => kindOf(m) !== k),
    });
  }
  const ids = [
    ...new Set(
      problems.flatMap((p) =>
        p.options.filter((m) => !isFlip(m)).map((m) => m.card),
      ),
    ),
  ];
  for (const id of ids)
    out.push({
      name: `피한다 ${id}`,
      pick: (shown) => fit(shown, (m) => m.card !== id),
    });
  for (const month of new Set(ids.map((id) => cardOf(id).month))) {
    out.push({
      name: `낼 카드 달 고른다 ${month}`,
      pick: (shown) => fit(shown, (m) => monthOfMove(m) === month),
    });
    out.push({
      name: `낼 카드 달 피한다 ${month}`,
      pick: (shown) => fit(shown, (m) => monthOfMove(m) !== month),
    });
  }
  // 같은 달 빼고 고르기(한 번 빼고 하나 고르기)
  const by = flipPickers();
  const sameAs = (m: FlipMove, shown: readonly FlipMove[]) => {
    const mm = monthOfMove(m);
    return mm !== null && shown.some((o) => o !== m && monthOfMove(o) === mm);
  };
  const run = (
    shown: readonly FlipMove[],
    scene: FlipScene,
    dropSame: boolean,
    pick: number | null,
  ) => {
    let left = shown.map((_, k) => k);
    const keep = (ok: (k: number) => boolean) => {
      const next = left.filter(ok);
      if (next.length > 0) left = next;
    };
    keep((k) => sameAs(shown[k] as FlipMove, shown) !== dropSame);
    if (pick !== null)
      keep((k) =>
        (by[pick] as (typeof by)[number]).has(shown[k] as FlipMove, scene),
      );
    return left;
  };
  for (const drop of [
    { same: true, name: "같은 달인 보기를 빼고" },
    { same: false, name: "달이 혼자 다른 보기를 빼고" },
  ]) {
    out.push({
      name: `${SAME_MONTH_PREFIX}: ${drop.name} 남은 보기 가운데 아무거나 고른다`,
      pick: (shown, scene) => run(shown, scene, drop.same, null),
    });
    for (const [i, b] of by.entries())
      out.push({
        name: `${SAME_MONTH_PREFIX}: ${drop.name} ${b.name}`,
        pick: (shown, scene) => run(shown, scene, drop.same, i),
      });
  }
  // 가져오는 카드
  const brought = new Set(
    problems.flatMap((p) => p.options.flatMap((m) => broughtCards(p.scene, m))),
  );
  for (const id of brought) {
    out.push({
      name: `가져오는 카드 고른다 ${id}`,
      pick: (shown, scene) =>
        fit(shown, (m) => broughtCards(scene, m).includes(id)),
    });
    out.push({
      name: `가져오는 카드 피한다 ${id}`,
      pick: (shown, scene) =>
        fit(shown, (m) => !broughtCards(scene, m).includes(id)),
    });
  }
  // 뒤집기 보기가 들면 갈리는 수의 갈래(뒤집기, 바닥 카드를 먹는 카드, 바닥에 놓이는 카드)마다 고르기·피하기
  for (const cue of FLIP_KIND_CUES) {
    out.push({
      name: `${cue.name}를 고른다`,
      pick: (shown, scene) => fit(shown, (m) => cue.has(m, scene)),
    });
    out.push({
      name: `${cue.name}를 피한다`,
      pick: (shown, scene) => fit(shown, (m) => !cue.has(m, scene)),
    });
  }
  return out;
}

/**
 * 뒤집기 보기가 섞인 보기의 수 갈래. 공용 지름길에는 「바닥 카드를 먹는 보기를 고른다」만 있고 그 반대(먹지 않는 보기)는
 * 없다(카드만 있으면 먹지 않는 보기는 모두 바닥에 놓이는 카드라 먹는 보기를 고르는 것과 같은 쪽을 가른다). 뒤집기 보기가 들면
 * 「먹지 않는 보기」가 뒤집기와 바닥에 놓이는 카드로 갈려, 갈래마다 고르기·피하기를 모두 둔다(시험이 세 갈래의 모든 묶음을
 * 고르는 단서가 있는지 본다)
 */
export const FLIP_KIND_CUES: readonly {
  name: string;
  has: (m: FlipMove, scene: FlipScene) => boolean;
}[] = [
  { name: "더미만 뒤집기", has: (m) => isFlip(m) },
  {
    name: "바닥 카드를 먹는 카드",
    has: (m, scene) => broughtCards(scene, m).length > 0,
  },
  {
    name: "바닥에 놓이는 카드",
    has: (m, scene) => !isFlip(m) && broughtCards(scene, m).length === 0,
  },
];

/**
 * 이 단원 개념의 정의와 같은 단서(2026-12-13 HQ 결정, 체스 룩 대 폰 「자르기 빼기」 선례): 「바닥에 놓이는 카드를 피한다」는
 * {뒤집기, 짝 맞는 카드}를 고르는데, 이것이 곧 「짝이 맞으면 먹고, 없으면 카드를 바닥에 내주지 말고 뒤집는다」다. 문제를 다시
 * 골라도 막을 수 없어 이름 붙은 예외로 묶음 검사에서 빼고, 값은 시험이 고정해 본다(나아지면 실패)
 */
export const FLIP_DEFINITION_SHORTCUTS: readonly string[] = [
  "바닥에 놓이는 카드를 피한다",
];

/** 보기 글 지름길 가운데 화면 자리를 보는 것(정답 화면 자리 검사가 따로 본다) */
const BY_POSITION = /화면|pos /;

/**
 * 묶음 문제에서 지름길마다 맞힌 수의 기대값: 카드 겉모습(이름 그대로)과 보기 글(이름 앞에 「글: 」). 고를 수 있는 보기 모두로
 * 세니 화면 차례와 상관없다(기록 차례로 센다)
 */
export function flipShortcutHits(
  problems: readonly ShortcutProblem<FlipMove, FlipScene>[],
): Map<string, number> {
  const withScene = problems.map((p) => {
    if (!p.scene) throw new Error("장면이 없는 문제");
    return { options: p.options, scene: p.scene };
  });
  const hits = new Map<string, number>();
  for (const s of flipCardShortcuts(withScene)) {
    let n = 0;
    for (const p of withScene) {
      const picks = s.pick(p.options, p.scene);
      if (picks.includes(0)) n += 1 / picks.length;
    }
    hits.set(s.name, n);
  }
  const texts = optionShortcutHits(
    withScene.map((p) => ({
      options: p.options.map((m) => moveLabel(p.scene, m)),
      answer: 0,
    })),
  );
  for (const [name, n] of texts)
    if (!BY_POSITION.test(name)) hits.set(`글: ${name}`, n);
  return hits;
}

/* ───────────────────────── 고르기 ───────────────────────── */

export interface FlipSelectParams {
  games: number;
  seedStart: number;
  worlds: number;
  /** 고를 문제 수(개념이 하나라 단원 문제 수와 같다) */
  target: number;
}

/**
 * 기록(flip-bench.json)을 만든 값. 첫 시드는 다른 단원(고·스톱 1,200,000부터, 흔들기 조사 1,400,000부터, 뒤집기 조사
 * 1,500,000부터, 복기 1,600,000부터 2만 판)과 겹치지 않게 둔다
 */
export const FLIP_SELECT: FlipSelectParams = {
  games: 6_000,
  seedStart: 1_700_000,
  worlds: 600,
  target: 8,
};

/** 묶음 검사에 쓰는 셋(장면 고르기와 단원 시험이 함께 쓴다). 개념이 하나라 개념 묶음은 단원 묶음과 같다 */
export const flipGroupRules = (
  target: number,
): GroupRules<FlipScene, FlipMove, FlipConcept> => ({
  lessonOf: () => FLIP_LESSON,
  lessonTarget: () => target,
  perConcept: () => target,
  // 개념의 정의와 같은 단서(`FLIP_DEFINITION_SHORTCUTS`)는 이름 붙은 예외로 뺀다
  shortcutHits: (problems) => {
    const hits = flipShortcutHits(problems);
    for (const name of FLIP_DEFINITION_SHORTCUTS) hits.delete(name);
    return hits;
  },
  naiveAllRight: (scene, options) =>
    sameFlipMove(flipWith(scene, NONE), options[0] as FlipMove),
  conceptGroups: true,
  slotSeed: (lesson) => `gostop/${lesson}/flip`,
});

/** 보기 꼴: 손패 두 장, 보기 셋(모든 수), 짝이 맞는 카드는 없거나 하나이고 그 카드의 바닥 짝은 한 장 */
export function flipOptionsOk(
  options: readonly FlipMove[],
  scene: FlipScene,
): boolean {
  if (scene.hand.length !== FLIP_HAND || options.length !== FLIP_HAND + 1)
    return false;
  const eaters = eatersOf(scene);
  if (eaters.length > 1) return false;
  return eaters.every((id) => floorMatches(scene, id).length === 1);
}

/** 보기: 정답, 개념을 모르는 판정의 수, 나머지 수(그 장면의 수 차례) */
export function flipOptions(scene: FlipScene): FlipMove[] {
  const answer = flipWith(scene, FULL);
  const naive = flipWith(scene, NONE);
  return [
    answer,
    naive,
    ...flipMovesOf(scene).filter(
      (m) => !sameFlipMove(m, answer) && !sameFlipMove(m, naive),
    ),
  ];
}

export function flipSelector(
  p: FlipSelectParams,
): Selector<FlipScene, FlipMove, FlipConcept> {
  return {
    concepts: FLIP_CONCEPTS,
    ...flipGroupRules(p.target),
    sceneProblems: flipSceneProblems,
    splits: (scene) => {
      const answer = flipWith(scene, FULL);
      const naive = flipWith(scene, NONE);
      return sameFlipMove(answer, naive)
        ? []
        : [{ concept: "match" as const, answer, naive }];
    },
    options: (scene) => flipOptions(scene),
    optionsOk: (options, scene) => flipOptionsOk(options, scene),
    splitting: (scene, options) =>
      FLIP_CONCEPTS.filter(
        (c) =>
          !sameFlipMove(
            flipWith(scene, knowingWithout(c)),
            options[0] as FlipMove,
          ),
      ),
    moves: flipMovesOf,
    compare: (scene, moves, game) => compareFlip(scene, moves, p.worlds, game),
    passes: (c, options) => passesWith(c, options, sameFlipMove, clearGap),
    expertAgrees: expertAgreesFlip,
  };
}

/** 고른 문제 */
export type FlipPicked = Picked<FlipScene, FlipMove, FlipConcept>;

/** 장면 고르기 */
export function selectFlip(
  p: FlipSelectParams,
  log?: (line: string) => void,
): FlipPicked[] {
  return selectWith(
    flipSelector(p),
    playedFlipScenes(p.games, p.seedStart),
    log,
  );
}
