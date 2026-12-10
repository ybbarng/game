// 시험 도우미(장면 고르기 도구·bench에서만 불러 쓴다): 화투 「전략」 문제를 후보 모음에서 고르는 틀.
//
// 공용 `selectWith`(strategy-select-suite.ts)는 둬 본 판을 차례로 보며 기준을 넘는 장면을 앞에서부터 바로 문제로 정한다.
// 지름길 기준(어느 지름길도 묶음 문제의 3분의 1 넘게 틀린다)은 묶음 전체에 걸리니, 앞에서 고른 문제가 한 지름길에 몰리면
// 뒤에 그 지름길을 피하는 장면이 와도 묶음을 채우지 못한다. 보기 꼴이 한쪽으로 쏠리는 개념(민화투 「바닥에 둘 때」처럼
// 모르는 판정의 수가 거의 늘 띠다)은 그 차례 고르기로는 묶음을 채우지 못한다.
//
// 이 틀은 같은 기준을 두 단계로 나눈다.
// 1. 후보 모으기: 둬 본 판의 장면마다 `selectWith`의 1~3·5단계(판정, 개념 짝, 보기 꼴, 굴려 보기 기준)를 지나는 장면을 모두
//    모은다(한 판에서 여럿 나와도 모은다).
// 2. 조합 고르기: 후보를 판 차례로 한 번, 그다음은 씨앗으로 섞은 차례로 보며 묶음 검사(`lessonSlots`: 지름길, 개념을 모두
//    모르는 판정, 정답 화면 자리와 차례 지름길)를 지나는 것만 더해 개념마다 정한 수를 채운다(한 판에서 하나만). 채우면 문제를
//    판 차례로 늘어놓고 단원마다 정답 화면 자리를 다시 정한다. 그다음 고수 컴퓨터가 같은 수를 고르는지 보고, 아니면 그 후보를
//    빼고 다시 고른다. 차례와 씨앗이 정해져 있어 결과는 결정적이다.

import { createRng, shuffleInPlace } from "@game/core/rng";

import type { CardMove } from "./strategy-pick";
import {
  type Comparison,
  type GroupProblem,
  lessonSlots,
  type Picked,
  type PlayedScene,
  type Selector,
} from "./strategy-select-suite";

/** 조합을 찾아볼 섞기 수(0번은 판 차례 그대로) */
export const POOL_TRIES = 400;

/** 후보 모으기: `selectWith`의 판정·개념 짝·보기 꼴·굴려 보기 기준을 지나는 장면 모두(묶음 검사와 고수 컴퓨터는 빼고) */
export function collectWith<S, M extends CardMove, C extends string>(
  sel: Selector<S, M, C>,
  played: Iterable<PlayedScene<S>>,
  log?: (line: string) => void,
): Omit<Picked<S, M, C>, "at">[] {
  const out: Omit<Picked<S, M, C>, "at">[] = [];
  for (const p of played) {
    if (sel.sceneProblems(p.scene).length > 0) continue;
    // 한 장면에서 개념 여럿이 갈려도 모든 수를 굴리는 것은 한 번만(굴려 보기는 장면과 판 번호로 정해진다)
    let compared: Comparison<M> | null = null;
    for (const split of sel.splits(p.scene)) {
      if (!sel.concepts.includes(split.concept)) continue;
      const options = sel.options(p.scene, split);
      if (!sel.optionsOk(options, p.scene, split.concept)) continue;
      const splitting = sel.splitting(p.scene, options);
      if (splitting.length !== 1 || splitting[0] !== split.concept) continue;
      compared ??= sel.compare(p.scene, sel.moves(p.scene), p.game);
      const comparison = compared;
      const ok = sel.passes(comparison, options, split.concept);
      log?.(
        `${split.concept} game ${p.game} turn ${p.turn}: ${ok ? "후보" : "기준 못 넘음"}`,
      );
      if (!ok) continue;
      out.push({
        game: p.game,
        turn: p.turn,
        concept: split.concept,
        scene: p.scene,
        options,
        comparison,
      });
    }
  }
  return out;
}

/** 한 번의 조합 고르기: 주어진 차례로 묶음 검사를 지나는 후보만 더한다. 개념마다 다 채우면 판 차례로 늘어놓은 문제 */
function fillOnce<S, M extends CardMove, C extends string>(
  sel: Selector<S, M, C>,
  order: readonly Omit<Picked<S, M, C>, "at">[],
): Picked<S, M, C>[] | null {
  const chosen: Omit<Picked<S, M, C>, "at">[] = [];
  const tally = new Map<C, number>();
  const games = new Set<number>();
  const membersOf = (lesson: string, list: typeof chosen) =>
    list
      .filter((c) => sel.lessonOf(c.concept) === lesson)
      .map((c) => ({ options: c.options, scene: c.scene, concept: c.concept }));
  for (const c of order) {
    if ((tally.get(c.concept) ?? 0) >= sel.perConcept(c.concept)) continue;
    if (games.has(c.game)) continue;
    const lesson = sel.lessonOf(c.concept);
    const next = [...chosen, c];
    if (!lessonSlots(lesson, membersOf(lesson, next), sel)) continue;
    chosen.push(c);
    games.add(c.game);
    tally.set(c.concept, (tally.get(c.concept) ?? 0) + 1);
  }
  if (!sel.concepts.every((c) => (tally.get(c) ?? 0) >= sel.perConcept(c)))
    return null;
  // 판 차례로 늘어놓고 단원마다 정답 화면 자리를 다시 정한다
  const sorted = [...chosen].sort((a, b) => a.game - b.game);
  const at = new Map<(typeof sorted)[number], number>();
  for (const lesson of new Set(sorted.map((c) => sel.lessonOf(c.concept)))) {
    const members = sorted.filter((c) => sel.lessonOf(c.concept) === lesson);
    const slots = lessonSlots(
      lesson,
      members.map(
        (c): Omit<GroupProblem<M, S, C>, "at"> => ({
          options: c.options,
          scene: c.scene,
          concept: c.concept,
        }),
      ),
      sel,
    );
    if (!slots) return null;
    members.forEach((c, i) => {
      at.set(c, slots[i] as number);
    });
  }
  return sorted.map((c) => ({ ...c, at: at.get(c) as number }));
}

/**
 * 조합 고르기: 판 차례, 그다음 씨앗(`seed#시도`)으로 섞은 차례로 채워 보고, 처음 채운 조합의 문제마다 고수 컴퓨터가 같은
 * 수를 고르는지 본다. 고르지 않는 후보는 빼고 처음부터 다시 고른다. 어느 차례로도 채우지 못하면 null
 */
export function pickFromPool<S, M extends CardMove, C extends string>(
  sel: Selector<S, M, C>,
  pool: readonly Omit<Picked<S, M, C>, "at">[],
  seed: number,
  log?: (line: string) => void,
): Picked<S, M, C>[] | null {
  let left = [...pool];
  const agreed = new Set<Omit<Picked<S, M, C>, "at">>();
  const same = (
    a: { game: number; turn: number; concept: C },
    b: { game: number; turn: number; concept: C },
  ) => a.game === b.game && a.turn === b.turn && a.concept === b.concept;
  for (;;) {
    let found: Picked<S, M, C>[] | null = null;
    let tries = 0;
    for (; tries < POOL_TRIES && !found; tries++) {
      const order =
        tries === 0
          ? left
          : shuffleInPlace(createRng((seed * 7919 + tries) >>> 0), [...left]);
      found = fillOnce(sel, order);
    }
    if (!found) return null;
    log?.(`조합: ${tries}번째 차례로 채움`);
    const disagree = found.filter((p) => {
      const c = left.find((x) => same(x, p));
      if (!c || agreed.has(c)) return false;
      if (sel.expertAgrees(p.scene, p.options[0] as M)) {
        agreed.add(c);
        return false;
      }
      return true;
    });
    if (disagree.length === 0) return found;
    for (const d of disagree)
      log?.(`고수 다름: ${d.concept} game ${d.game} turn ${d.turn}`);
    left = left.filter((c) => !disagree.some((d) => same(c, d)));
  }
}
