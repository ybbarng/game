// 시험 도우미(bench에서만 불러 쓴다): 화투 「전략」 문제를 후보 모음에서 조합으로 고르는 빠른 찾기.
//
// 민화투 「바닥에 둘 때」의 `pickFloor`(minhwatu/learn/floor-select-suite.ts)와 같은 방법을 개념 여럿으로 넓혔다.
// - 후보마다 모든 지름길(모든 후보의 카드·가져오는 카드에서 만든 이름, 같은 달 빼고 고르기, 게임이 더한 것)의 맞힐 기대값과, 단원 개념을 모두
//   모르는 판정이 맞히는지를 한 번만 센다.
// - 후보를 정해진 차례로 늘어놓고 깊이 우선으로 고른다. 문제를 더할 때마다 묶음(단원, 개념마다)별로 더한 값이 기준에 걸리면 그
//   부분 조합에 더 붙이지 않는다(값은 늘기만 한다). 묶음에 없는 카드로 만든 지름길은 보기 모두를 고르니(기대값 1 ÷ 보기 수)
//   기준(문제 수의 3분의 2)에 걸리지 않아, 이 더하기로 걸리는 부분 조합은 공용 `groupFaults`로도 걸린다.
// - 다 찬 조합은 공용 묶음 검사(`groupFaults`)와 정답 화면 자리(`lessonSlots`)로 다시 보고, 고수 컴퓨터가 정답과 같은 수를
//   고르는지 본다. 고르지 않는 후보는 빼고 찾기를 이어 간다. 한 판에서 하나만. 결정적이다.
// - 볼 부분 조합 수에 상한을 두고 진행 줄을 찍는다. 상한을 넘거나 모든 조합을 봐도 없으면 그 까닭을 찍고 null을 낸다.

import {
  broughtShortcuts,
  type CardMove,
  hitChance,
  type Shortcut,
  type ShortcutProblem,
  sameMonthShortcuts,
  shortcutsFor,
} from "./strategy-pick";
import {
  groupFaults,
  lessonSlots,
  type Picked,
  type Selector,
} from "./strategy-select-suite";

export interface ComboParams<S, M extends CardMove> {
  /** 볼 부분 조합 수의 상한(넘으면 찾지 못한 것으로 멈춘다) */
  searchLimit: number;
  /** 게임이 더하는 지름길(공용 카드·가져오는 카드 지름길 말고) */
  more: () => Shortcut<M, S>[];
  /** 그 수로 가져오는 카드(낸 카드 포함) */
  brought: (scene: S, m: M) => readonly string[];
  /** 이 단원이 예외로 건너뛰는 지름길(이름으로, 없으면 모두 본다) */
  skip?: (name: string) => boolean;
}

/** 조합 찾기 결과: 찾은 문제(없으면 null)와 본 수 */
export interface ComboResult<S, M extends CardMove, C extends string> {
  problems: Picked<S, M, C>[] | null;
  checks: number;
  leaves: number;
  /** 상한에 걸려 멈췄는가 */
  stopped: boolean;
}

/**
 * 후보(정해진 차례)에서 개념마다 `sel.perConcept`개를 채우는 조합을 찾는다. 단원 하나(모든 개념이 같은 단원)를 전제로 한다
 */
export function pickCombo<S, M extends CardMove, C extends string>(
  sel: Selector<S, M, C>,
  cands: readonly Omit<Picked<S, M, C>, "at">[],
  p: ComboParams<S, M>,
  log?: (line: string) => void,
): ComboResult<S, M, C> {
  const concepts = sel.concepts.filter((c) => sel.perConcept(c) > 0);
  const lessons = new Set(concepts.map((c) => sel.lessonOf(c)));
  if (lessons.size !== 1) throw new Error("단원 하나의 개념만 고른다");
  const lesson = [...lessons][0] as string;
  const total = concepts.reduce((n, c) => n + sel.perConcept(c), 0);
  // 묶음: 0번은 단원, 그다음은 개념마다(`conceptGroups`일 때)
  const groups: { target: number; concept?: C }[] = [
    { target: total },
    ...(sel.conceptGroups
      ? concepts.map((c) => ({ target: sel.perConcept(c), concept: c }))
      : []),
  ];
  const groupsOf = (c: C) =>
    groups.flatMap((g, i) => (i === 0 || g.concept === c ? [i] : []));

  const problems: ShortcutProblem<M, S>[] = cands.map((c) => ({
    options: c.options,
    at: 0,
    scene: c.scene,
  }));
  const shortcuts = [
    ...shortcutsFor<M>(cands.flatMap((c) => c.options.map((o) => o.card))),
    ...sameMonthShortcuts<M, S>(p.brought),
    ...broughtShortcuts(problems, p.brought),
    ...p.more(),
  ].filter((s) => !p.skip?.(s.name));
  const hits = problems.map((q) =>
    Float64Array.from(shortcuts, (s) => hitChance(s, q)),
  );
  const naiveRight = cands.map((c) =>
    sel.naiveAllRight
      ? sel.naiveAllRight(c.scene, c.options, c.concept)
      : false,
  );
  const sums = groups.map(() => new Float64Array(shortcuts.length));
  const naive = groups.map(() => 0);
  const count = new Map<C, number>();

  const agrees = new Map<Omit<Picked<S, M, C>, "at">, boolean>();
  const expertOk = (c: Omit<Picked<S, M, C>, "at">) => {
    let ok = agrees.get(c);
    if (ok === undefined) {
      ok = sel.expertAgrees(c.scene, c.options[0] as M);
      agrees.set(c, ok);
      if (!ok) log?.(`고수 다름: ${c.concept} game ${c.game} turn ${c.turn}`);
    }
    return ok;
  };
  const members = (xs: readonly Omit<Picked<S, M, C>, "at">[]) =>
    xs.map((c) => ({ options: c.options, scene: c.scene, concept: c.concept }));

  let checks = 0;
  let leaves = 0;
  let stopped = false;
  const chosen: Omit<Picked<S, M, C>, "at">[] = [];
  const games = new Set<number>();

  const dfs = (from: number): Picked<S, M, C>[] | null => {
    if (chosen.length === total) {
      leaves++;
      const sorted = [...chosen].sort((a, b) => a.game - b.game);
      if (
        groupFaults(
          sorted.map((x) => ({ ...x, at: 0 })),
          sel,
          false,
        ).length > 0
      )
        return null;
      const slots = lessonSlots(lesson, members(sorted), sel);
      if (!slots || !sorted.every(expertOk)) return null;
      return sorted.map((c, i) => ({ ...c, at: slots[i] as number }));
    }
    for (let i = from; i < cands.length; i++) {
      if (cands.length - i < total - chosen.length) return null;
      if (stopped) return null;
      const c = cands[i] as Omit<Picked<S, M, C>, "at">;
      if ((count.get(c.concept) ?? 0) >= sel.perConcept(c.concept)) continue;
      if (agrees.get(c) === false) continue;
      if (games.has(c.game)) continue;
      checks++;
      if (checks % 5_000_000 === 0)
        log?.(`찾는 중: 부분 조합 ${checks}개, 다 찬 조합 ${leaves}개`);
      if (checks > p.searchLimit) {
        stopped = true;
        return null;
      }
      const gs = groupsOf(c.concept);
      // 단원 개념을 모두 모르는 판정은 묶음의 반 넘게 틀려야 한다
      if (
        naiveRight[i] &&
        gs.some(
          (g) =>
            (naive[g] as number) + 1 >=
            (groups[g] as { target: number }).target / 2,
        )
      )
        continue;
      const h = hits[i] as Float64Array;
      let ok = true;
      for (const g of gs) {
        const limit = ((groups[g] as { target: number }).target * 2) / 3 - 1e-9;
        const s = sums[g] as Float64Array;
        for (let k = 0; k < h.length; k++)
          if ((s[k] as number) + (h[k] as number) >= limit) {
            ok = false;
            break;
          }
        if (!ok) break;
      }
      if (!ok) continue;
      for (const g of gs) {
        const s = sums[g] as Float64Array;
        for (let k = 0; k < h.length; k++)
          s[k] = (s[k] as number) + (h[k] as number);
        if (naiveRight[i]) naive[g] = (naive[g] as number) + 1;
      }
      chosen.push(c);
      games.add(c.game);
      count.set(c.concept, (count.get(c.concept) ?? 0) + 1);
      const found = dfs(i + 1);
      chosen.pop();
      games.delete(c.game);
      count.set(c.concept, (count.get(c.concept) ?? 0) - 1);
      for (const g of gs) {
        const s = sums[g] as Float64Array;
        for (let k = 0; k < h.length; k++)
          s[k] = (s[k] as number) - (h[k] as number);
        if (naiveRight[i]) naive[g] = (naive[g] as number) - 1;
      }
      if (found) return found;
    }
    return null;
  };
  const found = dfs(0);
  log?.(
    found
      ? `찾음: 부분 조합 ${checks}개, 다 찬 조합 ${leaves}개`
      : stopped
        ? `찾기 상한(부분 조합 ${p.searchLimit}개)을 넘어 멈춤: 다 찬 조합 ${leaves}개`
        : `모든 조합을 봤지만 없음: 부분 조합 ${checks}개, 다 찬 조합 ${leaves}개`,
  );
  return { problems: found, checks, leaves, stopped };
}
