/*
 * 배우기 문제의 정답 화면 자리(모든 게임이 함께 쓴다, 고정 규칙 1절 「문제는 그 문제가 가르치는 개념 하나 때문에」).
 *
 * - 씨앗(단원 id 등)으로 정해지는 섞기라 언제 돌려도 같은 자리가 나온다.
 * - 한 묶음 안에서 보기 수가 같은 문제끼리 자리마다 정답 수가 고르게 나뉜다(차이 1 이하).
 * - 차례 규칙이 없다: 「앞 문제 정답 자리 다음」·「앞 문제 정답 자리와 같음」으로 찍으면 둘째 문제부터 3분의 1 넘게 틀린다
 *   (문제가 `SEQUENCE_MIN_GROUP`개 이상인 묶음. 그보다 작으면 가장 덜 맞히는 섞기를 고른다).
 * - 차례 있는 보기(수, 「늘어나요·그대로예요·줄어요」 같은 크기 말, `ordered`)는 화면에서 그 차례를 깨지 않는다:
 *   원래 차례나 거꾸로 차례 둘 가운데 하나로 보인다(정답 자리 후보가 순위 r과 n−1−r 둘). 차례 없는 보기는 보기 전체를 섞는다
 *   (정답 하나만 옮기면 원래 차례의 흔적이 남아 혼자 어긋난 보기가 정답이거나 정답 옆이 된다).
 *
 * 예전에는 단원 안 k번째 문제의 정답을 가·나·다 차례로 돌렸다(`k % count`). 앞 몇 문제에서 규칙을 알아채면 나머지를 다 맞혔다.
 */
import { createRng, nextInt, type RngState } from "@game/core/rng";

/** 차례 지름길을 따지는 가장 작은 묶음(문제 수) */
export const SEQUENCE_MIN_GROUP = 5;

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

/* ───────────────────────── 차례 지름길 ───────────────────────── */

/** 앞 문제의 정답 자리만 보고 이번 자리를 찍는 풀이(이번 문제의 보기 수 안으로) */
export interface SequenceShortcut {
  name: string;
  pick: (prev: number, count: number) => number;
}

export const SEQUENCE_SHORTCUTS: readonly SequenceShortcut[] = [
  {
    name: "앞 문제 정답 자리 다음",
    pick: (prev, count) => (prev + 1) % count,
  },
  {
    name: "앞 문제 정답 자리와 같음",
    pick: (prev, count) => Math.min(prev, count - 1),
  },
];

/** 차례 지름길마다 맞힌 수(둘째 문제부터 센다, `total` = 문제 수 − 1) */
export function sequenceHits(
  slots: readonly number[],
  counts: readonly number[],
): { name: string; hits: number; total: number }[] {
  return SEQUENCE_SHORTCUTS.map((s) => {
    let hits = 0;
    for (let i = 1; i < slots.length; i++)
      if (s.pick(slots[i - 1] as number, counts[i] as number) === slots[i])
        hits++;
    return { name: s.name, hits, total: Math.max(0, slots.length - 1) };
  });
}

/** 찍기 기준: 3분의 1 넘게 틀린다(맞힌 수 < 전체 × 2/3). 화투 지름길 기준(`shortcutOk`)과 같은 셈 */
export const guessMissesEnough = (hits: number, total: number) =>
  total - hits > total / 3 + 1e-9;

/** 차례 지름길이 모두 기준을 넘는가(작은 묶음은 따지지 않는다) */
export function sequenceOk(
  slots: readonly number[],
  counts: readonly number[],
): boolean {
  if (slots.length < SEQUENCE_MIN_GROUP) return true;
  return sequenceHits(slots, counts).every((h) =>
    guessMissesEnough(h.hits, h.total),
  );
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
      ...sequenceHits(slots, counts).map((h) => h.hits),
      ...sequenceHits(j.slots, j.counts).map((h) => h.hits),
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
}

/** 여러 묶음을 함께 맞출 때 묶음마다 견줘 볼 섞기 수 */
const GROUP_CANDIDATES = 48;

const maxSequenceHits = (slots: readonly number[], counts: readonly number[]) =>
  Math.max(0, ...sequenceHits(slots, counts).map((h) => h.hits));

/**
 * 여러 묶음(단원 목록 등)의 정답 화면 자리를 함께 정한다. 묶음마다 공용 섞기 앞 `GROUP_CANDIDATES`개(문제 다섯 이상이면 차례
 * 지름길 기준을 넘는 것만, 다섯보다 적으면 차례 지름길을 덜 맞히는 차례로)를 후보로 두고, 묶음마다 후보를 바꿔 가며 ①목록
 * 전체에서 보기 수가 같은 문제끼리 자리마다 정답 수 차이가 1을 넘는 만큼 ②묶음을 이어 붙인 차례의 차례 지름길 어긋남
 * ③작은 묶음의 차례 지름길 맞힘이 줄어드는 쪽으로 맞춘다(언제 돌려도 같은 결과). 묶음 안은 늘 고르다.
 * 둘 수 있는 자리로 고르게 못 나누는 묶음이 있으면 오류를 낸다
 */
export function groupSlots(groups: readonly SlotGroupSpec[]): number[][] {
  const cands = groups.map((g) => {
    const small = g.counts.length < SEQUENCE_MIN_GROUP;
    const out: number[][] = [];
    for (const s of arrangements(g.seed, g.counts, undefined, g.allowed)) {
      if (!small && !sequenceOk(s, g.counts)) continue;
      out.push(s);
      if (out.length >= GROUP_CANDIDATES) break;
    }
    if (out.length === 0)
      throw new Error(
        `${g.seed}: 둘 수 있는 자리로는 정답 자리를 고르게 못 나눈다`,
      );
    if (small)
      out.sort(
        (a, b) => maxSequenceHits(a, g.counts) - maxSequenceHits(b, g.counts),
      );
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
    const joined = sequenceOk(slots, allCounts) ? 0 : 1;
    let smallHits = 0;
    groups.forEach((g, i) => {
      if (g.counts.length < SEQUENCE_MIN_GROUP)
        smallHits += maxSequenceHits(chosen[i] as number[], g.counts);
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

/**
 * 보기마다 수가 하나씩이고 수를 뺀 나머지 글이 모두 같으면 그 수들(「2점」·「15점」, 「✦130」). 아니면 null.
 * 「1·2」처럼 수가 둘 이상이거나 글이 다른 보기(「♣8」·「♠5」)는 수 보기가 아니다
 */
export function numberLike(options: readonly string[]): number[] | null {
  if (options.length < 2) return null;
  const parts = options.map((o) => {
    const m = o.replaceAll(",", "").match(/-?\d+(\.\d+)?/g);
    return m && m.length === 1
      ? { n: Number(m[0]), rest: o.replaceAll(",", "").replace(m[0], "#") }
      : null;
  });
  if (parts.some((p) => p === null)) return null;
  const rest = parts[0]?.rest;
  if (!parts.every((p) => p?.rest === rest)) return null;
  return parts.map((p) => p?.n as number);
}

const monotone = (ns: readonly number[]) =>
  ns.every((n, i) => i === 0 || n > (ns[i - 1] as number)) ||
  ns.every((n, i) => i === 0 || n < (ns[i - 1] as number));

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

/** 여러 묶음(단원 등)에 걸친 문제를 묶음마다 자리를 정해 옮긴다. 남는 몫은 앞 묶음들과 합쳐 고르게 */
export function arrangeGroups<Q extends ChoiceQuiz>(
  seed: string,
  groups: readonly { id: string; quizzes: readonly Q[] }[],
): Q[][] {
  const all = groupSlots(
    groups.map((g) => ({
      seed: `${seed}/${g.id}`,
      counts: g.quizzes.map((q) => q.options.length),
      allowed: (i, s) => slotChoices(g.quizzes[i] as ChoiceQuiz).includes(s),
    })),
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
  const perLesson = lessons.map((l) => l.steps.filter(isFreeQuiz).map(quizOf));
  const all = groupSlots(
    lessons.map((l, li) => {
      const quizzes = perLesson[li] as ChoiceQuiz[];
      return {
        seed: l.id,
        counts: quizzes.map((q) => q.options.length),
        allowed: (i: number, s: number) =>
          slotChoices(quizzes[i] as ChoiceQuiz).includes(s),
      };
    }),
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

/** 묶음 하나의 정답 자리 어긋남(시험이 쓴다): 보기 수가 같은 문제끼리 자리마다 차이 1 이하, 차례 지름길 기준 */
export function slotFaults(
  name: string,
  slots: readonly number[],
  counts: readonly number[],
): string[] {
  const out: string[] = [];
  for (const count of new Set(counts)) {
    const per = Array.from({ length: count }, () => 0);
    slots.forEach((s, i) => {
      if (counts[i] === count) per[s] = (per[s] as number) + 1;
    });
    if (Math.max(...per) - Math.min(...per) > 1)
      out.push(`${name}: 보기 ${count}개 문제의 자리별 정답 ${per.join("/")}`);
  }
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

/** 화면에 보인 문제 하나(보기 글은 화면 차례, `at`은 정답 화면 자리) */
export interface ShownQuiz {
  shown: readonly string[];
  at: number;
}

/** 화면 보기만 보고 고르는 풀이: 고를 수 있는 화면 자리들(여럿이면 1 ÷ 수의 기대값으로 센다) */
interface ScreenShortcut {
  name: string;
  picks: (shown: readonly string[]) => number[];
}

/** 수 보기에서 빼면 나머지가 차례가 되는 보기(혼자 차례가 어긋난 보기) */
function oddOnes(shown: readonly string[]): number[] {
  const ns = numberLike(shown);
  if (!ns || monotone(ns)) return [];
  return ns.flatMap((_, i) =>
    monotone(ns.filter((_, k) => k !== i)) ? [i] : [],
  );
}

/** 수 보기에서 값이 k번째로 작은 것(거꾸로면 큰 것) */
function rankPick(shown: readonly string[], k: number, big: boolean): number[] {
  const ns = numberLike(shown);
  if (!ns || k >= ns.length) return [];
  const sorted = [...ns].sort((a, b) => (big ? b - a : a - b));
  return [ns.indexOf(sorted[k] as number)];
}

export const SCREEN_SHORTCUTS: readonly ScreenShortcut[] = [
  { name: "화면에서 차례가 어긋난 보기", picks: oddOnes },
  {
    name: "차례가 어긋난 보기의 옆 보기",
    picks: (shown) => {
      const odd = oddOnes(shown);
      return [...new Set(odd.flatMap((i) => [i - 1, i + 1]))].filter(
        (i) => i >= 0 && i < shown.length && !odd.includes(i),
      );
    },
  },
  ...[0, 1, 2, 3].flatMap((k) => [
    {
      name: `수 보기에서 ${k + 1}번째로 작은 수`,
      picks: (shown: readonly string[]) => rankPick(shown, k, false),
    },
    {
      name: `수 보기에서 ${k + 1}번째로 큰 수`,
      picks: (shown: readonly string[]) => rankPick(shown, k, true),
    },
  ]),
];

/** 화면 보기 지름길마다 맞힌 수(기대값) */
export function screenShortcutHits(
  quizzes: readonly ShownQuiz[],
): { name: string; hits: number; total: number }[] {
  return SCREEN_SHORTCUTS.map((s) => {
    let hits = 0;
    for (const q of quizzes) {
      const p = s.picks(q.shown);
      if (p.includes(q.at)) hits += 1 / p.length;
    }
    return { name: s.name, hits, total: quizzes.length };
  });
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
    };
    l.steps.forEach((s, i) => {
      if (s.kind !== "quiz") return;
      const options = s.options ?? [];
      const answer = s.answer ?? 0;
      if (s.placed !== undefined) {
        const key = `${name} ${l.id} ${s.placed}`;
        const pg = placed.get(key) ?? {
          name: key,
          slots: [],
          counts: [],
          shown: [],
        };
        pg.slots.push(answer);
        pg.counts.push(options.length);
        pg.shown.push([...options]);
        placed.set(key, pg);
        return;
      }
      const order = orders.get(l.id)?.[i] ?? [];
      g.slots.push(order.indexOf(answer));
      g.counts.push(options.length);
      g.shown.push(order.map((k) => options[k] as string));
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
    },
    ...placed.values(),
  ];
}

/** 묶음 하나의 모든 점검(자리 고르기·차례 지름길·화면 보기 지름길) */
export function groupFaultsOf(g: SlotGroup): string[] {
  return [
    ...slotFaults(g.name, g.slots, g.counts),
    ...screenFaults(
      g.name,
      g.shown.map((shown, i) => ({ shown, at: g.slots[i] as number })),
    ),
  ];
}
