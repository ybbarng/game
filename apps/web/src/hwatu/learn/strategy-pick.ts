/*
 * 화투 「전략」 문제 묶음이 함께 쓰는 셈(고스톱 기본 전략·민화투 약 막기와 죽은 약).
 *
 * - 컴퓨터 비교 기준: 정답 수와 다른 보기의 굴려 보기 평균 차이가 게임마다 정한 점수를 넘고, 그 차이의 표준오차의
 *   `SE_TIMES`배를 넘는다(docs/60-curriculum-gostop.md 1절 「컴퓨터 비교」).
 * - 화면 보기 차례: 정답을 공용 셈(`tutorial/answer-slots.ts`)이 정한 자리에 둔다(고르게, 차례 규칙 없이).
 * - 지름길 풀이: 개념 없이 보기 카드의 겉모습만 보고 고르는 셈(고정 규칙 1절 「문제는 그 문제가 가르치는 개념 하나 때문에」).
 *   장면 고르기 도구와 단원 시험이 같은 함수로 센다.
 */
import { cardOf } from "@game/hwatu";

import { shuffledOrder } from "@/tutorial/answer-slots";

/* ───────────────────────── 컴퓨터 비교 기준 ───────────────────────── */

/** 차이가 들쭉날쭉한 폭(표준오차)의 몇 배를 넘어야 하나 */
export const SE_TIMES = 3;

/** 차이가 큰가: 평균 차이가 `minGap`점을 넘고, 표준오차의 `SE_TIMES`배를 넘는다(글도 같은 「넘게」로 쓴다) */
export const clearGapOver = (g: { diff: number; se: number }, minGap: number) =>
  g.diff > SE_TIMES * g.se && g.diff > minGap;

/* ───────────────────────── 화면 보기 차례 ───────────────────────── */

/**
 * 화면 보기 차례: 화면 i번 = 기록 보기 `order[i]`(기록은 0번이 정답). 정답을 `at` 자리에 두고 나머지는 문제 열쇠
 * `key`(판·차례)로 섞는다(공용 `shuffledOrder`). 정답 자리(`at`)는 장면 고르기가 공용 셈으로 정해 기록에 남긴다
 */
export const screenOrder = (count: number, at: number, key: string): number[] =>
  shuffledOrder(key, count, 0, at);

/** 화면 차례를 섞는 문제 열쇠(기록의 판·차례) */
export const problemKey = (p: { game: number; turn: number }) =>
  `hwatu/${p.game}/${p.turn}`;

/* ───────────────────────── 지름길 풀이 ───────────────────────── */

/** 카드의 겉 종류(지름길이 보는 것): 광·열끗·띠·피·쌍피 */
export type CardKind = "gwang" | "animal" | "ribbon" | "pi" | "ssangpi";
export const CARD_KINDS: readonly CardKind[] = [
  "gwang",
  "animal",
  "ribbon",
  "pi",
  "ssangpi",
];
export function cardKind(id: string): CardKind {
  const c = cardOf(id);
  if (c.kind === "pi") return (c.piValue ?? 1) === 2 ? "ssangpi" : "pi";
  return c.kind;
}

/** 보기 하나: 손패에서 낼 카드(게임마다 고르기 칸이 더 있을 수 있다) */
export interface CardMove {
  card: string;
}

/**
 * 개념 없이 보기의 겉모습만 보고 고르는 풀이. 보기와 그 문제의 장면을 받아 고를 수 있는 보기 자리들을 낸다.
 * 고를 것이 여럿 남으면 그 가운데 아무거나 고르니 1 ÷ 남은 수의 기대값으로 센다(고정 규칙 1절). 고를 것이 하나도 없으면
 * 모든 보기 가운데 아무거나다. 화면 차례에 기대지 않아 정답 화면 자리가 판정을 흔들지 않는다
 */
export interface Shortcut<M extends CardMove = CardMove, S = unknown> {
  name: string;
  /** `scene`은 장면을 보는 지름길(게임마다 더한 것)만 쓴다 */
  pick: (shown: readonly M[], scene?: S) => number[];
}

/** 조건에 맞는 보기 자리 모두(없으면 모든 보기) */
export function matching<M>(
  shown: readonly M[],
  ok: (m: M) => boolean,
): number[] {
  const all = shown.map((_, i) => i);
  const fit = all.filter((i) => ok(shown[i] as M));
  return fit.length > 0 ? fit : all;
}

/** 낼 카드의 종류마다 「고른다」·「피한다」, 그리고 보기에 나온 카드마다 「피한다」 */
export function shortcutsFor<M extends CardMove>(
  cards: Iterable<string>,
): Shortcut<M>[] {
  const out: Shortcut<M>[] = [];
  for (const k of CARD_KINDS) {
    out.push({
      name: `고른다 ${k}`,
      pick: (shown) => matching(shown, (m) => cardKind(m.card) === k),
    });
    out.push({
      name: `피한다 ${k}`,
      pick: (shown) => matching(shown, (m) => cardKind(m.card) !== k),
    });
  }
  for (const id of new Set(cards))
    out.push({
      name: `피한다 ${id}`,
      pick: (shown) => matching(shown, (m) => m.card !== id),
    });
  return out;
}

/** 단원 문제 하나(기록 보기 — 0번이 정답, 정답 화면 자리, 장면) */
export interface ShortcutProblem<M extends CardMove, S> {
  options: readonly M[];
  at: number;
  scene?: S;
}

/** 지름길 하나가 문제 하나를 맞힐 기대값(고를 수 있는 보기 가운데 정답이 있으면 1 ÷ 그 수) */
export function hitChance<M extends CardMove, S>(
  s: Shortcut<M, S>,
  p: ShortcutProblem<M, S>,
): number {
  const picks = s.pick(p.options, p.scene);
  return picks.includes(0) ? 1 / picks.length : 0;
}

/**
 * 단원의 문제에서 지름길마다 맞힌 수의 기대값. 지름길은 낼 카드 종류·카드(`shortcutsFor`)에 게임마다 더한 것(`more`)을
 * 보탠다. 고를 수 있는 보기 모두로 세니 화면 차례와 상관없다(기록 차례로 센다)
 */
export function shortcutHits<M extends CardMove, S>(
  problems: readonly ShortcutProblem<M, S>[],
  more: (cards: readonly string[]) => Shortcut<M, S>[] = () => [],
): Map<string, number> {
  const cards = problems.flatMap((p) => p.options.map((o) => o.card));
  const hits = new Map<string, number>();
  for (const s of [...shortcutsFor<M>(cards), ...more(cards)]) {
    let n = 0;
    for (const p of problems) n += hitChance(s, p);
    hits.set(s.name, n);
  }
  return hits;
}

/** 지름길 기준: 어느 지름길도 단원 문제의 3분의 1 넘게 틀린다(맞힌 수 < 문제 수 × 2/3) */
export const shortcutOk = (hits: number, total: number) =>
  total - hits > total / 3 + 1e-9;
