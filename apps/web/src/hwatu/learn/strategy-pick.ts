/*
 * 화투 「전략」 문제 묶음이 함께 쓰는 셈(고스톱 기본 전략·민화투 약 막기와 죽은 약).
 *
 * - 컴퓨터 비교 기준: 정답 수와 다른 보기의 굴려 보기 평균 차이가 게임마다 정한 점수를 넘고, 그 차이의 표준오차의
 *   `SE_TIMES`배를 넘는다(docs/60-curriculum-gostop.md 1절 「컴퓨터 비교」).
 * - 화면 보기 차례: 정답을 공용 셈(`tutorial/answer-slots.ts`)이 정한 자리에 둔다(고르게, 차례 규칙 없이).
 * - 지름길 풀이: 개념 없이 보기 카드의 겉모습만 보고 고르는 셈(고정 규칙 1절 「문제는 그 문제가 가르치는 개념 하나 때문에」).
 *   장면 고르기 도구와 단원 시험이 같은 함수로 센다. 빼고 고르기는 「같은 달」로 한 번 빼는 좁은 판만 둔다(빼기 재료를 넓히면
 *   사람이 쓰지 않을 조합이 작은 묶음을 우연히 맞힌다, 2026-12-10 HQ가 정함).
 * - 같은 달 빼고 고르기에서 빼고 난 뒤 고르는 겉모습은 사람이 실제로 쓸 만한 것만 둔다(2026-12-11 HQ 정함).
 *   단독 지름길로 쓰는 단서(「피한다 pi」·「먹는 카드 피한다 k」 등)는 묶음에서도 남긴다.
 *   - 남긴 것: 낼 카드 종류(「광을 낸다」·「피를 버린다」), 낼 카드가 그 종류가 아닌 보기(광·열끗·띠·쌍피·피를 아낀다. 고스톱에서
 *     피는 점수와 피박에 든다), 바닥 카드를 먹는 보기(「먹을 수 있으면 먹는다」), 먹는 카드 종류(「광을 먹는다」), 그 종류를
 *     먹지 않는 보기(민화투에서 피는 0점이라 「피만 먹는 보기는 피한다」), 고르지 않고 남은 보기 가운데 아무거나.
 *   - 뺀 것: 바닥 카드를 먹지 않는 보기(먹을 것을 일부러 안 먹는 겉모습 단서는 없고, 단독 지름길에도 없다), 같은 달로 뺀 뒤
 *     다시 같은 달인지로 고르기(빼고 남은 보기는 모두 같은 쪽이라 빼기만과 같은 동작이다).
 */
import { cardOf } from "@game/hwatu";

import { obj, subj } from "@/lib/josa";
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

/**
 * 낼 카드의 종류마다 「고른다」·「피한다」, 보기에 나온 카드마다 「피한다」, 보기에 나온 낼 카드의 달마다 「고른다」·「피한다」
 * (2026-12-10: 「5월 카드를 낸다」처럼 달만 보는 풀이가 민화투 약 채우기 묶음을 거의 다 맞혔다)
 */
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
  const ids = [...new Set(cards)];
  for (const id of ids)
    out.push({
      name: `피한다 ${id}`,
      pick: (shown) => matching(shown, (m) => m.card !== id),
    });
  for (const month of new Set(ids.map((id) => cardOf(id).month))) {
    out.push({
      name: `낼 카드 달 고른다 ${month}`,
      pick: (shown) => matching(shown, (m) => cardOf(m.card).month === month),
    });
    out.push({
      name: `낼 카드 달 피한다 ${month}`,
      pick: (shown) => matching(shown, (m) => cardOf(m.card).month !== month),
    });
  }
  return out;
}

/**
 * 가져오는 카드(낸 카드와 먹는 바닥 카드)에 그 카드가 있는 보기를 「고른다」·「피한다」. 보기들이 가져오는 카드마다 둔다
 * (2026-12-10: 「5월 띠를 가져오는 보기」가 민화투 약 채우기 묶음을 다 맞혔는데, 낼 카드만 보는 지름길은 이를 잡지 못했다).
 * `brought`는 게임이 넘기는 셈(그 수로 가져오는 카드, 낸 카드 포함)이다
 */
export function broughtShortcuts<M extends CardMove, S>(
  problems: readonly ShortcutProblem<M, S>[],
  brought: (scene: S, m: M) => readonly string[],
): Shortcut<M, S>[] {
  const ids = new Set(
    problems.flatMap((p) => {
      const scene = p.scene;
      return scene === undefined
        ? []
        : p.options.flatMap((o) => brought(scene, o));
    }),
  );
  // 장면이 없는 문제(지름길 셈 시험의 손으로 쓴 보기)는 고를 것이 없어 모든 보기 가운데 아무거나로 센다
  const pickBy =
    (has: boolean, id: string) => (shown: readonly M[], scene?: S) =>
      scene === undefined
        ? shown.map((_, i) => i)
        : matching(shown, (m) => brought(scene, m).includes(id) === has);
  return [...ids].flatMap((id) => [
    { name: `가져오는 카드 고른다 ${id}`, pick: pickBy(true, id) },
    { name: `가져오는 카드 피한다 ${id}`, pick: pickBy(false, id) },
  ]);
}

/* ───────────────────────── 같은 달 빼고 고르기 ───────────────────────── */

/** 같은 달 빼고 고르기 지름길 이름의 머리(단원이 이 지름길을 예외로 건너뛸 때도 이 머리로 가린다) */
export const SAME_MONTH_PREFIX = "같은 달 빼고 고르기";

/** 카드 종류의 화면 이름(지름길 이름에 쓴다) */
const CARD_KIND_NAMES: Record<CardKind, string> = {
  gwang: "광",
  animal: "열끗",
  ribbon: "띠",
  pi: "피",
  ssangpi: "쌍피",
};

/** 남은 보기에서 고르는 겉모습 하나(이름은 「…고른다」로 끝나는 문장 조각) */
interface PickBy<M extends CardMove, S> {
  name: string;
  has: (m: M, scene: S | undefined) => boolean;
}

/** 낼 카드 달이 다른 보기와 같은가 */
const sameMonthAs = <M extends CardMove>(m: M, shown: readonly M[]) =>
  shown.some((o) => o !== m && cardOf(o.card).month === cardOf(m.card).month);

/**
 * 고르는 겉모습(머리 주석의 「남긴 것」): 낼 카드 종류와 그 종류가 아닌 보기, `brought`를 넘기면 바닥 카드를 먹는 보기와
 * 먹는 카드 종류, 그 종류를 먹지 않는 보기
 */
function pickers<M extends CardMove, S>(
  brought?: (scene: S, m: M) => readonly string[],
): PickBy<M, S>[] {
  const out: PickBy<M, S>[] = [];
  for (const k of CARD_KINDS)
    out.push({
      name: `${obj(CARD_KIND_NAMES[k])} 고른다`,
      has: (m) => cardKind(m.card) === k,
    });
  for (const k of CARD_KINDS)
    out.push({
      name: `${subj(CARD_KIND_NAMES[k])} 아닌 보기를 고른다`,
      has: (m) => cardKind(m.card) !== k,
    });
  if (!brought) return out;
  const taken = (m: M, scene: S | undefined) =>
    scene === undefined ? [] : brought(scene, m).filter((id) => id !== m.card);
  out.push({
    name: "바닥 카드를 먹는 보기를 고른다",
    has: (m, scene) => taken(m, scene).length > 0,
  });
  for (const k of CARD_KINDS)
    out.push({
      name: `${obj(CARD_KIND_NAMES[k])} 먹는 보기를 고른다`,
      has: (m, scene) => taken(m, scene).some((id) => cardKind(id) === k),
    });
  for (const k of CARD_KINDS)
    out.push({
      name: `${obj(CARD_KIND_NAMES[k])} 먹지 않는 보기를 고른다`,
      has: (m, scene) => !taken(m, scene).some((id) => cardKind(id) === k),
    });
  return out;
}

/**
 * 같은 달 빼고 고르기: 「같은 달」(다른 보기와 낼 카드 달이 같은 보기, 또는 달이 혼자 다른 보기)을 한 번 빼고, 남은 보기에서
 * 겉모습 하나를 지닌 보기를 고른다(고르지 않으면 남은 보기 가운데 아무거나). 빼거나 골라서 남는 보기가 없으면 그 걸음은
 * 건너뛴다. 빼기 둘 × (아무거나 + 고르는 겉모습), `brought`를 넘기면 2 × 22 = 44가지, 넘기지 않으면 2 × 11 = 22가지다.
 * 이름은 「같은 달 빼고 고르기: 달이 혼자 다른 보기를 빼고 띠가 아닌 보기를 고른다」 꼴로, 문서에서 부르는 이름과 같다.
 * 「다른 보기와 달이 같은 두 장 가운데 띠」가 민화투 복기 문제 10개를 모두 맞혀 넣었다. 빼기 재료를 모든 낱개로 넓히고 두 번
 * 빼게 하면(약 14,400가지) 사람이 쓰지 않을 조합이 네 문제 묶음을 우연히 다 맞혀, 사람이 쓸 만한 겉모습 단서(같은 달)로만
 * 한 번 뺀다(2026-12-10 HQ가 정함). 정의는 `tutorial/option-shortcuts.ts` 머리 주석에도 있다
 */
export function sameMonthShortcuts<M extends CardMove, S>(
  brought?: (scene: S, m: M) => readonly string[],
): Shortcut<M, S>[] {
  const by = pickers<M, S>(brought);
  // 보기 자리마다 같은 달인지·고르는 겉모습을 지녔는지(같은 보기·장면은 한 번만 센다)
  type Table = { same: boolean[]; has: boolean[][] };
  const tables = new WeakMap<object, Map<S | undefined, Table>>();
  const tableOf = (shown: readonly M[], scene: S | undefined) => {
    let byScene = tables.get(shown);
    if (!byScene) {
      byScene = new Map();
      tables.set(shown, byScene);
    }
    let table = byScene.get(scene);
    if (!table) {
      table = {
        same: shown.map((m) => sameMonthAs(m, shown)),
        has: by.map((b) => shown.map((m) => b.has(m, scene))),
      };
      byScene.set(scene, table);
    }
    return table;
  };
  const run = (
    shown: readonly M[],
    scene: S | undefined,
    dropSame: boolean,
    pick: number | null,
  ): number[] => {
    const table = tableOf(shown, scene);
    let left = shown.map((_, k) => k);
    const keep = (ok: (k: number) => boolean) => {
      const next = left.filter(ok);
      if (next.length > 0) left = next;
    };
    keep((k) => table.same[k] !== dropSame);
    if (pick !== null) keep((k) => (table.has[pick] as boolean[])[k] === true);
    return left;
  };
  const drops = [
    { same: true, name: "같은 달인 보기를 빼고" },
    { same: false, name: "달이 혼자 다른 보기를 빼고" },
  ];
  const out: Shortcut<M, S>[] = [];
  for (const drop of drops) {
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
 * 단원의 문제에서 지름길마다 맞힌 수의 기대값. 지름길은 낼 카드 종류·카드·달(`shortcutsFor`)과 같은 달 빼고 고르기
 * (`sameMonthShortcuts`)에, 게임이 가져오는 카드 셈(`brought`)을 넘기면 가져오는 카드마다의 지름길(`broughtShortcuts`)을,
 * 게임마다 더한 것(`more`)을 보탠다. 고를 수 있는 보기 모두로 세니 화면 차례와 상관없다(기록 차례로 센다)
 */
export function shortcutHits<M extends CardMove, S>(
  problems: readonly ShortcutProblem<M, S>[],
  more: (cards: readonly string[]) => Shortcut<M, S>[] = () => [],
  brought?: (scene: S, m: M) => readonly string[],
): Map<string, number> {
  const cards = problems.flatMap((p) => p.options.map((o) => o.card));
  const hits = new Map<string, number>();
  const byCard = brought ? broughtShortcuts(problems, brought) : [];
  for (const s of [
    ...shortcutsFor<M>(cards),
    ...sameMonthShortcuts<M, S>(brought),
    ...byCard,
    ...more(cards),
  ]) {
    let n = 0;
    for (const p of problems) n += hitChance(s, p);
    hits.set(s.name, n);
  }
  return hits;
}

/** 지름길 기준: 어느 지름길도 단원 문제의 3분의 1 넘게 틀린다(맞힌 수 < 문제 수 × 2/3) */
export const shortcutOk = (hits: number, total: number) =>
  total - hits > total / 3 + 1e-9;
