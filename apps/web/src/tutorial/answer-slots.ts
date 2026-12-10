/*
 * 배우기 문제의 정답 화면 자리(모든 게임이 함께 쓴다, 고정 규칙 1절 「문제는 그 문제가 가르치는 개념 하나 때문에」).
 *
 * - 씨앗(단원 id 등)으로 정해지는 섞기라 언제 돌려도 같은 자리가 나온다.
 * - 한 묶음 안에서 보기 수가 같은 문제끼리 자리마다 정답 수가 고르게 나뉜다(차이 1 이하).
 * - 차례 규칙이 없다: 앞 문제 정답 자리와 같은 자리나 일정한 칸만큼 옮긴 자리(「다음」·「바로 앞」·「2칸 뒤」…, 공용
 *   `SEQUENCE_SHORTCUTS`)로 찍으면 둘째 문제부터 3분의 1 넘게 틀린다(문제가 `SEQUENCE_MIN_GROUP`개 이상인 묶음. 그보다 작으면
 *   가장 덜 맞히는 섞기를 고른다).
 * - 차례 있는 보기(수, 「늘어나요·그대로예요·줄어요」 같은 크기 말, `ordered`)는 화면에서 그 차례를 깨지 않는다:
 *   원래 차례나 거꾸로 차례 둘 가운데 하나로 보인다(정답 자리 후보가 순위 r과 n−1−r 둘). 차례 없는 보기는 보기 전체를 섞는다
 *   (정답 하나만 옮기면 원래 차례의 흔적이 남아 혼자 어긋난 보기가 정답이거나 정답 옆이 된다).
 */
import { createRng, nextInt, type RngState } from "@game/core/rng";

import {
  guessMissesEnough,
  monotone,
  numberLike,
  rankShortcutHits,
  SEQUENCE_MIN_GROUP,
  SEQUENCE_SHORTCUTS,
  type ShownQuiz,
  screenShortcutHits,
  sequenceHits,
  sequenceMaxHits,
  sequenceOk,
} from "./option-shortcuts";

// 지름길 정의는 `option-shortcuts.ts` 한 곳에 둔다(글 보기 퀴즈의 지름길 셈과 같은 정의를 쓴다)
export {
  guessMissesEnough,
  numberLike,
  SCREEN_SHORTCUTS,
  SEQUENCE_MIN_GROUP,
  SEQUENCE_SHORTCUTS,
  type SequenceShortcut,
  type ShownQuiz,
  screenShortcutHits,
  sequenceHits,
  sequenceMaxHits,
  sequenceOk,
} from "./option-shortcuts";

/** 씨앗 하나로 찾아볼 섞기 수(조건을 넘기면 그 가운데 처음 것을 쓴다) */
const TRIES = 4000;
/** 문제가 다섯보다 적은 묶음에서 가장 덜 맞히는 섞기를 찾아볼 수 */
const SMALL_TRIES = 200;

/** 문자열 씨앗 → 32비트 수(FNV-1a) */
export function seedOf(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/* ───────────────────────── 자리 정하기 ───────────────────────── */

/** 보기 수마다 자리별로 지금까지 둔 정답 수(여러 묶음에 걸쳐 고르게 나누려고 넘긴다) */
export type SlotTally = Map<number, number[]>;

const tallyOf = (tally: SlotTally | undefined, count: number) =>
  tally?.get(count) ?? Array.from({ length: count }, () => 0);

/** i번 문제의 정답을 그 자리에 둘 수 있는가(차례 있는 보기, 보기 글이 자리에 묶인 문제 등) */
export type SlotAllowed = (problem: number, slot: number) => boolean;

/**
 * 섞기 하나: 보기 수가 같은 문제끼리 자리를 고르게 채우고 섞는다. 남는 몫은 `tally`에서 덜 쓴 자리부터.
 * `allowed`가 있으면 둘 수 있는 자리가 적은 문제부터, 고르게 채운 자리 가운데 둘 수 있는 것을 하나씩 뽑는다(못 하면 null)
 */
function arrangement(
  rng: RngState,
  counts: readonly number[],
  tally: SlotTally | undefined,
  allowed?: SlotAllowed,
): number[] | null {
  const slots: number[] = Array.from({ length: counts.length }, () => 0);
  for (const count of [...new Set(counts)].sort((a, b) => a - b)) {
    const members = counts.flatMap((c, i) => (c === count ? [i] : []));
    const used = tallyOf(tally, count);
    const even = Math.floor(members.length / count);
    const pool: number[] = [];
    for (let s = 0; s < count; s++) for (let k = 0; k < even; k++) pool.push(s);
    // 남는 몫: 이 묶음 문제가 둘 수 있는 자리 먼저, 그 안에서 덜 쓴 자리부터, 같으면 섞은 차례로
    const order = Array.from({ length: count }, (_, s) => s);
    for (let i = order.length - 1; i > 0; i--) {
      const j = nextInt(rng, i + 1);
      [order[i], order[j]] = [order[j] as number, order[i] as number];
    }
    const open = (s: number) =>
      !allowed || members.some((m) => allowed(m, s)) ? 0 : 1;
    order.sort(
      (a, b) => open(a) - open(b) || (used[a] as number) - (used[b] as number),
    );
    pool.push(...order.slice(0, members.length % count));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = nextInt(rng, i + 1);
      [pool[i], pool[j]] = [pool[j] as number, pool[i] as number];
    }
    if (!allowed) {
      members.forEach((m, k) => {
        slots[m] = pool[k] as number;
      });
      continue;
    }
    const room = (m: number) =>
      Array.from({ length: count }, (_, s) => s).filter((s) => allowed(m, s))
        .length;
    const byRoom = [...members].sort((a, b) => room(a) - room(b));
    for (const m of byRoom) {
      const fit = pool.flatMap((s, k) => (allowed(m, s) ? [k] : []));
      if (fit.length === 0) return null;
      const k = fit[nextInt(rng, fit.length)] as number;
      slots[m] = pool[k] as number;
      pool.splice(k, 1);
    }
  }
  return slots;
}

/** 씨앗에서 나오는 섞기들(차례대로 늘 같다, `allowed`를 못 채운 섞기는 건너뛴다) */
function* arrangements(
  seed: string,
  counts: readonly number[],
  tally: SlotTally | undefined,
  allowed?: SlotAllowed,
): Generator<number[]> {
  const base = seedOf(seed);
  for (let t = 0; t < TRIES; t++) {
    const slots = arrangement(
      createRng((base + Math.imul(t, 0x9e3779b9)) >>> 0),
      counts,
      tally,
      allowed,
    );
    if (slots) yield slots;
  }
}

function record(
  tally: SlotTally | undefined,
  slots: number[],
  counts: readonly number[],
) {
  if (!tally) return;
  slots.forEach((s, i) => {
    const count = counts[i] as number;
    const used = [...tallyOf(tally, count)];
    used[s] = (used[s] as number) + 1;
    tally.set(count, used);
  });
}

/** 앞 묶음들에서 이어지는 차례(여러 묶음을 이어 풀 때 이어 붙인 차례도 차례 지름길 기준을 넘게) */
export interface SlotTrail {
  slots: number[];
  counts: number[];
}

export interface SlotOptions {
  /** 남는 몫을 덜 쓴 자리에 두고, 고른 자리를 더해 둔다 */
  tally?: SlotTally;
  /** 앞 묶음에 이어 붙인 차례도 기준을 넘게 고르고, 고른 자리를 이어 둔다 */
  trail?: SlotTrail;
  /** 문제마다 둘 수 있는 자리 */
  allowed?: SlotAllowed;
}

/**
 * 묶음 안 문제마다 정답 화면 자리(0부터). `counts[i]`는 i번 문제의 보기 수.
 * 문제가 다섯 이상이면 차례 지름길 기준을 넘는 첫 섞기를, 다섯보다 적으면(기준을 따지지 않는 묶음) 앞 섞기
 * `SMALL_TRIES`개 가운데 가장 센 차례 지름길이 가장 덜 맞히는 섞기를 쓴다. 못 찾으면 가장 덜 맞히는 것.
 * `allowed`를 채우는 섞기가 하나도 없으면 오류를 낸다(조용히 다른 자리로 돌아가지 않는다)
 */
export function answerSlots(
  seed: string,
  counts: readonly number[],
  options: SlotOptions = {},
): number[] {
  const { tally, trail, allowed } = options;
  const joined = (slots: number[]) => ({
    slots: [...(trail?.slots ?? []), ...slots],
    counts: [...(trail?.counts ?? []), ...counts],
  });
  const hitsOf = (slots: number[]) => {
    const j = joined(slots);
    return Math.max(
      0,
      sequenceMaxHits(slots, counts),
      sequenceMaxHits(j.slots, j.counts),
    );
  };
  const small = counts.length < SEQUENCE_MIN_GROUP;
  let best: number[] | null = null;
  let bestHits = Number.POSITIVE_INFINITY;
  let t = 0;
  for (const slots of arrangements(seed, counts, tally, allowed)) {
    const j = joined(slots);
    if (!small && sequenceOk(slots, counts) && sequenceOk(j.slots, j.counts)) {
      best = slots;
      break;
    }
    const worst = hitsOf(slots);
    if (worst < bestHits) {
      best = slots;
      bestHits = worst;
    }
    if (small && ++t >= SMALL_TRIES) break;
  }
  if (!best) {
    if (allowed)
      throw new Error(
        `${seed}: 둘 수 있는 자리로는 정답 자리를 고르게 못 나눈다`,
      );
    best = counts.map(() => 0);
  }
  record(tally, best, counts);
  if (trail) {
    trail.slots.push(...best);
    trail.counts.push(...counts);
  }
  return best;
}

/**
 * 둘 수 있는 자리 안에서 보기 수가 같은 문제끼리 자리마다 정답 수 차이 1 이하로 나눌 수 있는가(바로 셈한다: 보기 수마다 남는
 * 몫을 받을 자리를 고르고, 문제와 자리를 짝 지어 본다). 섞기를 여러 번 돌려 보지 않고 자료를 고를 때 쓴다
 */
export function slotsFeasible(
  counts: readonly number[],
  allowed: SlotAllowed,
): boolean {
  for (const count of new Set(counts)) {
    const members = counts.flatMap((c, i) => (c === count ? [i] : []));
    const even = Math.floor(members.length / count);
    const rest = members.length % count;
    // 남는 몫을 받을 자리 고르기(모든 조합)
    const subsets: number[][] = [[]];
    for (let s = 0; s < count; s++)
      for (const sub of [...subsets])
        if (sub.length < rest) subsets.push([...sub, s]);
    const ok = subsets
      .filter((sub) => sub.length === rest)
      .some((sub) => {
        const cap = Array.from(
          { length: count },
          (_, s) => even + (sub.includes(s) ? 1 : 0),
        );
        // 문제마다 자리 하나씩 짝 짓기(자리마다 cap까지, 늘리는 길 찾기)
        const holder: number[][] = cap.map(() => []);
        const place = (m: number, seen: Set<number>): boolean => {
          for (let s = 0; s < count; s++) {
            if (!allowed(m, s) || seen.has(s)) continue;
            seen.add(s);
            const h = holder[s] as number[];
            if (h.length < (cap[s] as number)) {
              h.push(m);
              return true;
            }
            for (let k = 0; k < h.length; k++)
              if (place(h[k] as number, seen)) {
                h[k] = m;
                return true;
              }
          }
          return false;
        };
        return members.every((m) => place(m, new Set()));
      });
    if (!ok) return false;
  }
  return true;
}

/** 묶음 하나(단원 등): 씨앗, 문제마다 보기 수, 둘 수 있는 자리 */
export interface SlotGroupSpec {
  seed: string;
  counts: readonly number[];
  allowed?: SlotAllowed;
  /**
   * 고른 자리를 화면에 보이는 묶음 전체 차례로 펼친다(차례 있는 보기를 사이에 끼우는 묶음). 차례 지름길은 펼친 차례로 잰다.
   * 없으면 고른 자리 그대로
   */
  expand?: (slots: readonly number[]) => SlotTrail;
  /** `expand`가 펼친 묶음의 문제 수(없으면 `counts` 길이). 차례 지름길을 따지는 묶음인지 가를 때 쓴다 */
  shownLength?: number;
}

/** 여러 묶음을 함께 맞출 때 묶음마다 견줘 볼 섞기 수 */
const GROUP_CANDIDATES = 48;

const maxSequenceHits = sequenceMaxHits;

/**
 * 여러 묶음(단원 목록 등)의 정답 화면 자리를 함께 정한다. 묶음마다 공용 섞기 앞 `GROUP_CANDIDATES`개(문제 다섯 이상이면 차례
 * 지름길 기준을 넘는 것만, 다섯보다 적으면 차례 지름길을 덜 맞히는 차례로)를 후보로 두고, 묶음마다 후보를 바꿔 가며 ①목록
 * 전체에서 보기 수가 같은 문제끼리 자리마다 정답 수 차이가 1을 넘는 만큼 ②묶음을 이어 붙인 차례의 차례 지름길 어긋남
 * ③작은 묶음의 차례 지름길 맞힘이 줄어드는 쪽으로 맞춘다(언제 돌려도 같은 결과). 묶음 안은 늘 고르다.
 * 둘 수 있는 자리로 고르게 못 나누는 묶음이 있으면 오류를 낸다
 */
export function groupSlots(groups: readonly SlotGroupSpec[]): number[][] {
  // 펼친 차례는 후보(섞기 배열)마다 한 번만 센다: 점수 셈이 후보를 바꿀 때마다 모든 묶음을 다시 부른다
  const shownCache = new WeakMap<readonly number[], SlotTrail>();
  const shownOf = (g: SlotGroupSpec, s: readonly number[]): SlotTrail => {
    const hit = shownCache.get(s);
    if (hit) return hit;
    const shown = g.expand
      ? g.expand(s)
      : { slots: [...s], counts: [...g.counts] };
    shownCache.set(s, shown);
    return shown;
  };
  const cands = groups.map((g) => {
    const small = (g.shownLength ?? g.counts.length) < SEQUENCE_MIN_GROUP;
    const out: number[][] = [];
    let any = false;
    for (const s of arrangements(g.seed, g.counts, undefined, g.allowed)) {
      any = true;
      const shown = shownOf(g, s);
      if (!small && !sequenceOk(shown.slots, shown.counts)) continue;
      out.push(s);
      if (out.length >= GROUP_CANDIDATES) break;
    }
    if (!any)
      throw new Error(
        `${g.seed}: 둘 수 있는 자리로는 정답 자리를 고르게 못 나눈다`,
      );
    // 펼친 차례가 기준을 넘는 섞기가 없으면(차례 있는 보기가 많은 묶음) 가장 덜 맞히는 차례로 둔다. 시험이 그 묶음을 잡는다
    const fallback = out.length === 0;
    if (fallback) {
      for (const s of arrangements(g.seed, g.counts, undefined, g.allowed)) {
        out.push(s);
        if (out.length >= GROUP_CANDIDATES) break;
      }
    }
    if (small || fallback) {
      const hitsOf = (s: number[]) => {
        const shown = shownOf(g, s);
        return maxSequenceHits(shown.slots, shown.counts);
      };
      const scored = out.map((s) => [hitsOf(s), s] as const);
      // 같은 맞힘 수 안에서는 원래 차례를 지킨다(안정 정렬)
      scored.sort((a, b) => a[0] - b[0]);
      out.splice(0, out.length, ...scored.map(([, s]) => s));
    }
    return out;
  });
  const pick = cands.map(() => 0);
  const allCounts = groups.flatMap((g) => [...g.counts]);
  const score = (): number[] => {
    const chosen = cands.map((c, i) => c[pick[i] as number] as number[]);
    const slots = chosen.flat();
    let excess = 0;
    for (const count of new Set(allCounts)) {
      const per = Array.from({ length: count }, () => 0);
      slots.forEach((s, i) => {
        if (allCounts[i] === count) per[s] = (per[s] as number) + 1;
      });
      // 자리마다 고른 몫(평균의 내림·올림)에서 벗어난 만큼을 모두 더한다(가장 많은 자리와 가장 적은 자리의 차이만 보면
      // 한 묶음만 바꿔서는 줄지 않아 찾기가 멈춘다)
      const total = per.reduce((a, b) => a + b, 0);
      const low = Math.floor(total / count);
      const high = Math.ceil(total / count);
      for (const n of per)
        excess += Math.max(0, n - high) + Math.max(0, low - n);
    }
    const shown = groups.map((g, i) => shownOf(g, chosen[i] as number[]));
    const joined = sequenceOk(
      shown.flatMap((s) => s.slots),
      shown.flatMap((s) => s.counts),
    )
      ? 0
      : 1;
    let smallHits = 0;
    shown.forEach((s) => {
      if (s.slots.length < SEQUENCE_MIN_GROUP)
        smallHits += maxSequenceHits(s.slots, s.counts);
    });
    return [excess, joined, smallHits];
  };
  const better = (a: number[], b: number[]) => {
    for (let k = 0; k < a.length; k++)
      if ((a[k] as number) !== (b[k] as number))
        return (a[k] as number) < (b[k] as number);
    return false;
  };
  // 한 묶음씩 후보를 바꿔 본다. 점수가 같아도 가 보지 않은 상태면 옮겨 간다(두 묶음을 함께 옮겨야 나아지는 곳에서 멈추지
  // 않게). 가 본 상태 가운데 가장 좋은 것을 낸다
  const key = () =>
    cands.map((c, i) => (c[pick[i] as number] as number[]).join("")).join("|");
  const seen = new Set([key()]);
  let current = score();
  let best = current;
  let bestPick = [...pick];
  for (let pass = 0; pass < 30; pass++) {
    let moved = false;
    const before = best;
    for (let gi = 0; gi < groups.length; gi++) {
      for (let ci = 0; ci < (cands[gi] as number[][]).length; ci++) {
        if (ci === pick[gi]) continue;
        const was = pick[gi] as number;
        pick[gi] = ci;
        const s = score();
        const k = key();
        if (better(s, current) || (!better(current, s) && !seen.has(k))) {
          seen.add(k);
          current = s;
          moved = true;
          if (better(s, best)) {
            best = s;
            bestPick = [...pick];
          }
        } else pick[gi] = was;
      }
    }
    // 고르기와 이은 차례 기준을 맞춘 뒤로는 한 바퀴 동안 나아지지 않으면 멈춘다
    const settled = best[0] === 0 && best[1] === 0 && !better(best, before);
    if (!moved || settled || best.every((x) => x === 0)) break;
  }
  return cands.map((c, i) => c[bestPick[i] as number] as number[]);
}

/**
 * `answerSlots`와 같은 섞기 가운데 차례 지름길 기준과 `accept`를 함께 넘는 첫 것(없으면 null).
 * 장면을 고르며 화면 차례에 기대는 지름길 셈(화투 `groupFaults` 등)을 함께 따질 때 쓴다.
 * `allowed`를 넘기면 문제마다 둘 수 있는 자리 안에서만 고르게 채운다(윷 판 표시 글자처럼 보기 글이 자리에 묶인 문제)
 */
export function answerSlotsWhere(
  seed: string,
  counts: readonly number[],
  accept: (slots: readonly number[]) => boolean,
  tries = TRIES,
  allowed?: SlotAllowed,
): number[] | null {
  let t = 0;
  for (const slots of arrangements(seed, counts, undefined, allowed)) {
    if (t++ >= tries) break;
    if (sequenceOk(slots, counts) && accept(slots)) return slots;
  }
  return null;
}

/**
 * `answerSlotsWhere`와 같은 섞기 앞 `tries`개 가운데 차례 지름길 기준을 넘고 `score`가 있는(null이 아닌) 것 중
 * `score`가 가장 작은 것(같으면 앞의 것, 없으면 null). 지름길이 가장 덜 맞히는 섞기를 고를 때 쓴다
 */
export function answerSlotsBest(
  seed: string,
  counts: readonly number[],
  score: (slots: readonly number[]) => number | null,
  tries = TRIES,
  allowed?: SlotAllowed,
): number[] | null {
  let best: number[] | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  let t = 0;
  for (const slots of arrangements(seed, counts, undefined, allowed)) {
    if (t++ >= tries) break;
    if (!sequenceOk(slots, counts)) continue;
    const s = score(slots);
    if (s !== null && s < bestScore - 1e-9) {
      best = slots;
      bestScore = s;
    }
  }
  return best;
}

/* ───────────────────────── 차례 있는 보기 ───────────────────────── */

/** 보기 문제 하나(공용 튜토리얼 `quiz` 단계 꼴) */
export interface ChoiceQuiz {
  options: readonly string[];
  answer: number;
  /**
   * 보기가 차례 있는 값(수, 크기 말)이라 화면에서 차례를 깨지 않는다(원래 차례나 거꾸로). 수만 든 보기가 작은 수부터나
   * 큰 수부터면 반드시 적는다(차례가 아닌 수, 예를 들어 좌표·물을 수면 false). 시험 `orderFlagFaults`가 본다
   */
  ordered?: boolean;
}

/** 수만 든 보기가 작은 수부터나 큰 수부터인가(차례 있는 보기로 보이는가) */
export const looksOrdered = (options: readonly string[]) => {
  const ns = numberLike(options);
  return ns !== null && monotone(ns);
};

/** 차례를 지키는가: 적은 값, 없으면 수 보기가 차례인지 */
export const isOrdered = (q: ChoiceQuiz) =>
  q.ordered ?? looksOrdered(q.options);

/** 그 문제의 정답을 둘 수 있는 화면 자리(차례 있는 보기는 원래 순위나 거꾸로 순위) */
export function slotChoices(q: ChoiceQuiz): number[] {
  const n = q.options.length;
  if (!isOrdered(q)) return Array.from({ length: n }, (_, i) => i);
  return [...new Set([q.answer, n - 1 - q.answer])];
}

/** 수만 든 보기가 차례인데 `ordered`를 적지 않은 문제(시험이 막는다) */
export function orderFlagFaults(
  name: string,
  quizzes: readonly (ChoiceQuiz & { question?: string })[],
): string[] {
  return quizzes
    .filter((q) => q.ordered === undefined && looksOrdered(q.options))
    .map(
      (q) =>
        `${name}: 차례 있는 수 보기에 ordered가 없다 ${JSON.stringify(q.options)}`,
    );
}

/* ───────────────────────── 보기 옮기기 ───────────────────────── */

/**
 * 화면 보기 차례(화면 i번 = 원래 보기 `order[i]`): 정답(원래 `answer`번)을 `at` 자리에 두고 나머지는 씨앗으로 섞는다.
 * 원래 차례의 흔적이 남지 않게 나머지 전체를 섞는다
 */
export function shuffledOrder(
  seed: string,
  count: number,
  answer: number,
  at: number,
): number[] {
  const rng = createRng(seedOf(seed));
  const rest = Array.from({ length: count }, (_, i) => i).filter(
    (i) => i !== answer,
  );
  for (let i = rest.length - 1; i > 0; i--) {
    const j = nextInt(rng, i + 1);
    [rest[i], rest[j]] = [rest[j] as number, rest[i] as number];
  }
  return [...rest.slice(0, at), answer, ...rest.slice(at)];
}

/** 문제 하나의 화면 차례: 차례 있는 보기는 원래 차례나 거꾸로(정답이 `at`에 오는 쪽), 아니면 `shuffledOrder` */
export function screenOrderOf(
  q: ChoiceQuiz,
  at: number,
  seed: string,
): number[] {
  const n = q.options.length;
  const same = Array.from({ length: n }, (_, i) => i);
  if (isOrdered(q)) {
    if (at === q.answer) return same;
    if (at === n - 1 - q.answer) return same.reverse();
    throw new Error(`${seed}: 차례 있는 보기는 ${at} 자리에 정답을 둘 수 없다`);
  }
  return shuffledOrder(seed, n, q.answer, at);
}

/** 정답을 `at` 자리에 둔 같은 문제(`screenOrderOf`의 차례). `more`는 보기와 나란한 다른 칸을 같은 차례로 옮긴다 */
export function placeAnswer<Q extends ChoiceQuiz>(
  q: Q,
  at: number,
  seed: string,
  more?: (q: Q, order: readonly number[]) => Partial<Q>,
): Q {
  const order = screenOrderOf(q, at, seed);
  return {
    ...q,
    options: order.map((i) => q.options[i] as string),
    answer: at,
    ...(more ? more(q, order) : {}),
  };
}

/**
 * 묶음마다 정답 화면 자리. 차례 없는 보기는 공용 `groupSlots`로 묶음 안과 목록 전체에서 고르게 정한다. 차례 있는 보기는
 * 자리 고르기에서 뺀다: 오답은 이름 붙은 틀린 셈에서만 나와 정답 순위를 고르게 맞출 수 없으니, 원래 차례(순위 r)와
 * 거꾸로(n−1−r) 가운데 앞 문제 정답 자리에서 차례 지름길(같음·일정한 칸 이동)이 덜 맞히는 쪽을 고른다(같으면 씨앗으로).
 * 차례 없는 보기의 자리는 차례 있는 보기를 끼워 넣은 묶음 전체 차례가 차례 지름길 기준을 넘게 고른다.
 * 차례 있는 보기의 순위 쏠림은 순위 지름길 점검(`groupFaultsOf`)이 본다
 */
function slotsWithOrdered(
  groups: readonly { seed: string; quizzes: readonly ChoiceQuiz[] }[],
): number[][] {
  const free = groupSlots(
    groups.map((g) => ({
      seed: g.seed,
      counts: g.quizzes
        .filter((q) => !isOrdered(q))
        .map((q) => q.options.length),
      expand: (slots) => ({
        slots: interleaveOrdered(g.seed, g.quizzes, slots),
        counts: g.quizzes.map((q) => q.options.length),
      }),
      shownLength: g.quizzes.length,
    })),
  );
  return groups.map((g, gi) =>
    interleaveOrdered(g.seed, g.quizzes, free[gi] ?? []),
  );
}

/**
 * 차례 있는 보기 갈래를 모두 따져 볼 가장 많은 수. 갈래는 문제마다 둘(원래 차례·거꾸로)이라 2^12 = 4,096 조합까지만 센다
 * (정답 자리를 고르는 동안 섞기마다 부를 수 있어 조합 수를 묶는다). 넘으면(차례 있는 보기가 한 단원에 22개까지 있다) 앞에서부터
 * 하나씩 정한 자리를 그대로 쓰고, 그 묶음이 기준에 걸리면 단원 자리 시험이 잡는다
 */
const ORDERED_SEARCH_MAX = 12;

/**
 * 차례 없는 보기의 자리(`free`, 차례대로) 사이에 차례 있는 보기의 자리를 끼워 묶음 전체 자리를 만든다.
 * 앞에서부터 하나씩 덜 맞히는 쪽을 고르고, 그렇게 끼운 묶음이 차례 지름길 기준에 걸리면 차례 있는 보기의 갈래(원래 차례·거꾸로)를
 * 차례로 따져 기준을 넘는 첫 조합을 쓴다. 기준을 넘는 조합이 없으면 가장 센 차례 지름길이 가장 덜 맞히는 조합(같으면 먼저 센 것)
 */
function interleaveOrdered(
  seed: string,
  quizzes: readonly ChoiceQuiz[],
  free: readonly number[],
): number[] {
  const greedy = interleaveGreedy(seed, quizzes, free);
  const counts = quizzes.map((q) => q.options.length);
  if (quizzes.length < SEQUENCE_MIN_GROUP || sequenceOk(greedy, counts))
    return greedy;
  const ordered = quizzes.flatMap((q, i) => (isOrdered(q) ? [i] : []));
  if (ordered.length === 0 || ordered.length > ORDERED_SEARCH_MAX)
    return greedy;
  const choices = ordered.map((i) => slotChoices(quizzes[i] as ChoiceQuiz));
  let best = greedy;
  let bestHits = maxSequenceHits(greedy, counts);
  const total = choices.reduce((n, c) => n * c.length, 1);
  for (let code = 0; code < total; code++) {
    const slots = [...greedy];
    let rest = code;
    ordered.forEach((qi, k) => {
      const c = choices[k] as number[];
      slots[qi] = c[rest % c.length] as number;
      rest = Math.floor(rest / c.length);
    });
    const hits = maxSequenceHits(slots, counts);
    if (hits < bestHits) {
      best = slots;
      bestHits = hits;
      if (guessMissesEnough(hits, quizzes.length - 1)) break;
    }
  }
  return best;
}

/** 앞에서부터 하나씩: 차례 있는 보기는 지금까지 많이 맞힌 차례 지름길이 찍는 자리를 피한다 */
function interleaveGreedy(
  seed: string,
  quizzes: readonly ChoiceQuiz[],
  free: readonly number[],
): number[] {
  let k = 0;
  let prev: number | null = null;
  // 지금까지 차례 지름길마다 맞힌 수: 차례 있는 보기는 더 많이 맞힌 지름길이 찍는 자리를 피한다
  const hits = SEQUENCE_SHORTCUTS.map(() => 0);
  return quizzes.map((q, i) => {
    const n = q.options.length;
    const picks =
      prev === null
        ? SEQUENCE_SHORTCUTS.map(() => -1)
        : SEQUENCE_SHORTCUTS.map((s) => s.pick(prev as number, n));
    let at: number;
    if (!isOrdered(q)) at = free[k++] as number;
    else {
      const choices = slotChoices(q);
      // 이 자리를 맞히는 지름길 가운데 가장 많이 맞힌 것의 맞힘 수 + 1(맞히는 지름길이 없으면 0)
      const cost = (s: number) =>
        Math.max(
          0,
          ...picks.flatMap((p, j) =>
            p === s ? [(hits[j] as number) + 1] : [],
          ),
        );
      const best = Math.min(...choices.map(cost));
      const fit = choices.filter((s) => cost(s) === best);
      at = fit[seedOf(`${seed}#${i}`) % fit.length] as number;
    }
    picks.forEach((p, j) => {
      if (p === at) hits[j] = (hits[j] as number) + 1;
    });
    prev = at;
    return at;
  });
}

/** 여러 묶음(단원 등)에 걸친 문제를 묶음마다 자리를 정해 옮긴다(`slotsWithOrdered`) */
export function arrangeGroups<Q extends ChoiceQuiz>(
  seed: string,
  groups: readonly { id: string; quizzes: readonly Q[] }[],
): Q[][] {
  const all = slotsWithOrdered(
    groups.map((g) => ({ seed: `${seed}/${g.id}`, quizzes: g.quizzes })),
  );
  return groups.map((g, gi) =>
    g.quizzes.map((q, i) =>
      placeAnswer(q, all[gi]?.[i] as number, `${seed}/${g.id}#${i}`),
    ),
  );
}

/** 단원마다 `quiz` 목록을 둔 배우기 글(보안 배우기·별 따기 배우기): 단원마다 정답 자리를 정해 옮긴다 */
export function arrangeQuizLessons<
  Q extends ChoiceQuiz,
  L extends { id: string; quiz: Q[] },
>(seed: string, lessons: L[]): L[] {
  const placed = arrangeGroups(
    seed,
    lessons.map((l) => ({ id: l.id, quizzes: l.quiz })),
  );
  return lessons.map((l, i) => ({ ...l, quiz: placed[i] as Q[] }));
}

/* ───────────────────────── 공용 튜토리얼 단원 ───────────────────────── */

/** 공용 튜토리얼 단계 가운데 이 셈이 보는 것 */
export interface StepLike {
  kind: string;
  options?: readonly string[];
  answer?: number;
  ordered?: boolean;
  /** 보기 차례를 단원 글이 이미 이 함수로 정했다(그 묶음 이름). 화면에서 다시 섞지 않는다 */
  placed?: string;
}
export interface LessonLike {
  id: string;
  steps: readonly StepLike[];
}

const isFreeQuiz = (s: StepLike) => s.kind === "quiz" && s.placed === undefined;
const quizOf = (s: StepLike): ChoiceQuiz => ({
  options: s.options ?? [],
  answer: s.answer ?? 0,
  ...(s.ordered === undefined ? {} : { ordered: s.ordered }),
});

const orderCache = new WeakMap<
  readonly LessonLike[],
  Map<string, (number[] | null)[]>
>();

/**
 * 단원 목록의 퀴즈를 화면에 보일 보기 차례(단원 id → 단계마다, 퀴즈가 아니거나 `placed`면 null).
 * 화면 i번 = 원래 보기 `order[i]`. 단원마다 정답 자리를 정하고(씨앗은 단원 id), 남는 몫은 목록 전체로 고르게 한다.
 * 단원 글의 `answer`는 원래 차례의 정답이고, 화면(`LessonPlayer`)과 시험이 같은 이 셈으로 옮긴다
 */
export function lessonQuizOrders(
  lessons: readonly LessonLike[],
): Map<string, (number[] | null)[]> {
  const cached = orderCache.get(lessons);
  if (cached) return cached;
  const out = new Map<string, (number[] | null)[]>();
  const all = slotsWithOrdered(
    lessons.map((l) => ({
      seed: l.id,
      quizzes: l.steps.filter(isFreeQuiz).map(quizOf),
    })),
  );
  lessons.forEach((l, li) => {
    const slots = all[li] as number[];
    let k = 0;
    out.set(
      l.id,
      l.steps.map((s, i) => {
        if (!isFreeQuiz(s)) return null;
        const at = slots[k++] as number;
        return screenOrderOf(quizOf(s), at, `${l.id}#${i}`);
      }),
    );
  });
  orderCache.set(lessons, out);
  return out;
}

/* ───────────────────────── 점검 ───────────────────────── */

/** 보기 수마다 자리별 정답 수(`free`를 주면 그 문제끼리만) */
function slotSpread(
  slots: readonly number[],
  counts: readonly number[],
  free?: readonly boolean[],
): { count: number; per: number[] }[] {
  return [...new Set(counts)].map((count) => {
    const per = Array.from({ length: count }, () => 0);
    slots.forEach((s, i) => {
      if (counts[i] === count && (free?.[i] ?? true))
        per[s] = (per[s] as number) + 1;
    });
    return { count, per };
  });
}

/**
 * 보기 수가 같은 문제끼리 자리마다 정답 수 차이가 1 이하인가(`slotFaults`의 자리 고르기와 같은 판정, `free`를 주면 그 문제끼리만)
 */
export function slotsEven(
  slots: readonly number[],
  counts: readonly number[],
  free?: readonly boolean[],
): boolean {
  return slotSpread(slots, counts, free).every(
    ({ per }) => Math.max(...per) - Math.min(...per) <= 1,
  );
}

/**
 * 묶음 하나의 정답 자리 어긋남(시험이 쓴다): 보기 수가 같은 문제끼리 자리마다 차이 1 이하, 차례 지름길 기준.
 * `free`를 주면 자리 고르기는 그 문제(차례 없는 보기)끼리만 본다
 */
export function slotFaults(
  name: string,
  slots: readonly number[],
  counts: readonly number[],
  free?: readonly boolean[],
): string[] {
  const out: string[] = [];
  for (const { count, per } of slotSpread(slots, counts, free))
    if (Math.max(...per) - Math.min(...per) > 1)
      out.push(`${name}: 보기 ${count}개 문제의 자리별 정답 ${per.join("/")}`);
  slots.forEach((s, i) => {
    if (!(s >= 0 && s < (counts[i] as number)))
      out.push(`${name}: ${i}번 문제 보기 수 밖의 자리 ${s}`);
  });
  if (slots.length >= SEQUENCE_MIN_GROUP)
    for (const h of sequenceHits(slots, counts))
      if (!guessMissesEnough(h.hits, h.total))
        out.push(`${name}: ${h.name} ${h.hits}/${h.total}`);
  return out;
}

/** `leastSequenceHits`가 모두 세어 볼 가장 많은 자리 조합 수 */
const LEAST_SEARCH_MAX = 200_000;

/**
 * 보기 수가 같은 문제끼리 자리마다 고르게(차이 1 이하) 나눈 모든 자리 가운데, 가장 센 차례 지름길이 가장 덜 맞히는 맞힘 수.
 * `choices[i]`는 i번 문제를 둘 수 있는 자리(차례 있는 보기는 원래 차례·거꾸로 둘). 시험이 「고르게 두면 차례 지름길을 피할 수
 * 없는 묶음」을 가려낼 때 쓴다. 조합이 `LEAST_SEARCH_MAX`를 넘으면 오류를 낸다
 */
export function leastSequenceHits(
  counts: readonly number[],
  choices: readonly (readonly number[])[],
): number {
  const total = choices.reduce((n, c) => n * c.length, 1);
  if (total > LEAST_SEARCH_MAX)
    throw new Error(`자리 조합 ${total}개는 모두 세기에 너무 많다`);
  let least = Number.POSITIVE_INFINITY;
  for (let code = 0; code < total; code++) {
    let rest = code;
    const slots = choices.map((c) => {
      const s = c[rest % c.length] as number;
      rest = Math.floor(rest / c.length);
      return s;
    });
    if (!slotsEven(slots, counts)) continue;
    least = Math.min(least, maxSequenceHits(slots, counts));
  }
  return least;
}

/**
 * 화면 보기 지름길 어긋남: 묶음 전체와 그 가운데 수 보기 문제만 모은 묶음(다섯 이상일 때)에서
 * 어느 지름길도 3분의 2 넘게 맞히지 못한다
 */
export function screenFaults(
  name: string,
  quizzes: readonly ShownQuiz[],
): string[] {
  const numeric = quizzes.filter((q) => numberLike(q.shown) !== null);
  const groups: [string, readonly ShownQuiz[]][] = [[name, quizzes]];
  if (numeric.length >= SEQUENCE_MIN_GROUP)
    groups.push([`${name} 수 보기`, numeric]);
  return groups.flatMap(([n, qs]) =>
    qs.length < SEQUENCE_MIN_GROUP
      ? []
      : screenShortcutHits(qs)
          .filter((h) => !guessMissesEnough(h.hits, h.total))
          .map((h) => `${n}: ${h.name} ${h.hits.toFixed(2)}/${h.total}`),
  );
}

export interface SlotGroup {
  name: string;
  slots: number[];
  counts: number[];
  /** 화면 차례의 보기 글(문제마다) */
  shown: string[][];
  /** 차례 있는 보기면 정답 순위(원래 차례에서 0부터, 자리 고르기에서 빼고 순위 지름길로 본다), 아니면 null */
  ranks?: (number | null)[];
}

/** 차례 있는 보기 문제만 모아 순위 지름길(가장 큰·작은·가운데·k번째)이 3분의 2 넘게 맞히지 않는지(다섯 이상일 때) */
export function rankFaults(
  name: string,
  ranks: readonly (number | null)[],
  counts: readonly number[],
): string[] {
  const ordered = ranks.flatMap((r, i) =>
    r === null ? [] : [{ rank: r, count: counts[i] as number }],
  );
  if (ordered.length < SEQUENCE_MIN_GROUP) return [];
  return rankShortcutHits(ordered)
    .filter((h) => !guessMissesEnough(h.hits, h.total))
    .map(
      (h) =>
        `${name} 차례 있는 보기: ${h.name} ${h.hits.toFixed(2)}/${h.total}`,
    );
}

/**
 * 단원 목록에서 화면에 보이는 정답 자리 묶음(시험이 `slotFaults`·`screenFaults`로 본다): 단원마다 화면에서 섞는 퀴즈,
 * 목록 전체의 그 퀴즈, 단원 글이 정한(`placed`) 묶음마다
 */
export function lessonSlotGroups(
  name: string,
  lessons: readonly LessonLike[],
): SlotGroup[] {
  const orders = lessonQuizOrders(lessons);
  const per: SlotGroup[] = [];
  const placed = new Map<string, SlotGroup>();
  for (const l of lessons) {
    const g: SlotGroup = {
      name: `${name} ${l.id}`,
      slots: [],
      counts: [],
      shown: [],
      ranks: [],
    };
    l.steps.forEach((s, i) => {
      if (s.kind !== "quiz") return;
      const options = s.options ?? [];
      const answer = s.answer ?? 0;
      // 순위는 작은 차례로 센다(단원 글이 거꾸로 놓은 수 보기면 뒤집어 센다)
      const ns = numberLike(options);
      const rank = !isOrdered(quizOf(s))
        ? null
        : ns && (ns[0] as number) > (ns[ns.length - 1] as number)
          ? options.length - 1 - answer
          : answer;
      if (s.placed !== undefined) {
        const key = `${name} ${l.id} ${s.placed}`;
        const pg = placed.get(key) ?? {
          name: key,
          slots: [],
          counts: [],
          shown: [],
          ranks: [],
        };
        pg.slots.push(answer);
        pg.counts.push(options.length);
        pg.shown.push([...options]);
        pg.ranks?.push(rank);
        placed.set(key, pg);
        return;
      }
      const order = orders.get(l.id)?.[i] ?? [];
      g.slots.push(order.indexOf(answer));
      g.counts.push(options.length);
      g.shown.push(order.map((k) => options[k] as string));
      g.ranks?.push(rank);
    });
    per.push(g);
  }
  return [
    ...per,
    {
      name: `${name} 전체`,
      slots: per.flatMap((p) => p.slots),
      counts: per.flatMap((p) => p.counts),
      shown: per.flatMap((p) => p.shown),
      ranks: per.flatMap((p) => p.ranks ?? []),
    },
    ...placed.values(),
  ];
}

/**
 * 묶음 하나의 모든 점검: 차례 없는 보기의 자리 고르기, 차례 지름길, 화면 보기 지름길, 차례 있는 보기의 순위 지름길.
 * 차례 있는 보기는 자리 고르기에서 뺀다(오답은 이름 붙은 틀린 셈에서만 나와 순위를 맞출 수 없다)
 */
export function groupFaultsOf(g: SlotGroup): string[] {
  const ranks = g.ranks ?? g.slots.map(() => null);
  return [
    ...slotFaults(
      g.name,
      g.slots,
      g.counts,
      ranks.map((r) => r === null),
    ),
    ...rankFaults(g.name, ranks, g.counts),
    ...screenFaults(
      g.name,
      g.shown.map((shown, i) => ({ shown, at: g.slots[i] as number })),
    ),
  ];
}
