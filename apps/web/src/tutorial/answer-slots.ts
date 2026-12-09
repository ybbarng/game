/*
 * 배우기 문제의 정답 화면 자리(모든 게임이 함께 쓴다, 고정 규칙 1절 「문제는 그 문제가 가르치는 개념 하나 때문에」).
 *
 * - 씨앗(단원 id 등)으로 정해지는 섞기라 언제 돌려도 같은 자리가 나온다.
 * - 한 묶음 안에서 보기 수가 같은 문제끼리 자리마다 정답 수가 고르게 나뉜다(차이 1 이하).
 * - 차례 규칙이 없다: 「앞 문제 정답 자리 다음」·「앞 문제 정답 자리와 같음」으로 찍으면 둘째 문제부터 3분의 1 넘게 틀린다
 *   (문제가 `SEQUENCE_MIN_GROUP`개 이상인 묶음. 그보다 작으면 보기 둘짜리 묶음처럼 둘을 함께 피할 수 없는 때가 있다).
 *
 * 예전에는 단원 안 k번째 문제의 정답을 가·나·다 차례로 돌렸다(`k % count`). 앞 몇 문제에서 규칙을 알아채면 나머지를 다 맞혔다.
 */
import { createRng, nextInt, type RngState } from "@game/core/rng";

/** 차례 지름길을 따지는 가장 작은 묶음(문제 수) */
export const SEQUENCE_MIN_GROUP = 5;

/** 씨앗 하나로 찾아볼 섞기 수(조건을 넘기면 그 가운데 처음 것을 쓴다) */
const TRIES = 4000;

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
  total - hits > total / 3;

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

/** i번 문제의 정답을 그 자리에 둘 수 있는가(보기 글이 자리에 묶인 문제 등) */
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
    // 남는 몫: 덜 쓴 자리부터, 같으면 섞은 차례로
    const order = Array.from({ length: count }, (_, s) => s);
    for (let i = order.length - 1; i > 0; i--) {
      const j = nextInt(rng, i + 1);
      [order[i], order[j]] = [order[j] as number, order[i] as number];
    }
    order.sort((a, b) => (used[a] as number) - (used[b] as number));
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

/**
 * 묶음 안 문제마다 정답 화면 자리(0부터). `counts[i]`는 i번 문제의 보기 수.
 * 차례 지름길 기준을 넘는 첫 섞기를 쓴다(못 찾으면 가장 덜 맞히는 것). `tally`를 넘기면 남는 몫을 덜 쓴 자리에 두고 더해 둔다.
 * `trail`을 넘기면 앞 묶음에 이어 붙인 차례도 기준을 넘는 섞기를 고르고, 고른 자리를 이어 둔다
 */
export function answerSlots(
  seed: string,
  counts: readonly number[],
  tally?: SlotTally,
  trail?: SlotTrail,
): number[] {
  const joined = (slots: number[]) => ({
    slots: [...(trail?.slots ?? []), ...slots],
    counts: [...(trail?.counts ?? []), ...counts],
  });
  const hitsOf = (slots: number[]) => {
    const j = joined(slots);
    return Math.max(
      ...sequenceHits(slots, counts).map((h) => h.hits),
      ...sequenceHits(j.slots, j.counts).map((h) => h.hits),
    );
  };
  let best: number[] | null = null;
  let bestHits = Number.POSITIVE_INFINITY;
  for (const slots of arrangements(seed, counts, tally)) {
    const j = joined(slots);
    if (sequenceOk(slots, counts) && sequenceOk(j.slots, j.counts)) {
      best = slots;
      break;
    }
    const worst = hitsOf(slots);
    if (worst < bestHits) {
      best = slots;
      bestHits = worst;
    }
  }
  const out = best ?? counts.map(() => 0);
  record(tally, out, counts);
  if (trail) {
    trail.slots.push(...out);
    trail.counts.push(...counts);
  }
  return out;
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

/* ───────────────────────── 보기 옮기기 ───────────────────────── */

/** 화면 보기 차례: 화면 i번 = 원래 보기 `order[i]`. 정답(원래 `answer`번)을 `at` 자리에, 나머지는 원래 차례대로 */
export function slotOrder(count: number, answer: number, at: number): number[] {
  const rest = Array.from({ length: count }, (_, i) => i).filter(
    (i) => i !== answer,
  );
  return [...rest.slice(0, at), answer, ...rest.slice(at)];
}

/** 보기 문제 하나(공용 튜토리얼 `quiz` 단계 꼴) */
export interface ChoiceQuiz {
  options: readonly string[];
  answer: number;
}

/** 정답을 `at` 자리로 옮긴 같은 문제(나머지 보기는 원래 차례대로). `more`는 보기와 나란한 다른 칸을 같은 차례로 옮긴다 */
export function placeAnswer<Q extends ChoiceQuiz>(
  q: Q,
  at: number,
  more?: (q: Q, order: readonly number[]) => Partial<Q>,
): Q {
  if (q.answer === at) return q;
  const order = slotOrder(q.options.length, q.answer, at);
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
  place: (q: Q, at: number) => Q = (q, at) => placeAnswer(q, at),
): Q[][] {
  const tally: SlotTally = new Map();
  const trail: SlotTrail = { slots: [], counts: [] };
  return groups.map((g) => {
    const counts = g.quizzes.map((q) => q.options.length);
    const slots = answerSlots(`${seed}/${g.id}`, counts, tally, trail);
    return g.quizzes.map((q, i) => place(q, slots[i] as number));
  });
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
  /** 보기 차례를 단원 글이 이미 이 함수로 정했다(그 묶음 이름). 화면에서 다시 섞지 않는다 */
  placed?: string;
}
export interface LessonLike {
  id: string;
  steps: readonly StepLike[];
}

const isFreeQuiz = (s: StepLike) => s.kind === "quiz" && s.placed === undefined;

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
  const tally: SlotTally = new Map();
  const trail: SlotTrail = { slots: [], counts: [] };
  const out = new Map<string, (number[] | null)[]>();
  for (const l of lessons) {
    const quizzes = l.steps.filter(isFreeQuiz);
    const slots = answerSlots(
      l.id,
      quizzes.map((q) => q.options?.length ?? 0),
      tally,
      trail,
    );
    let k = 0;
    out.set(
      l.id,
      l.steps.map((s) =>
        isFreeQuiz(s)
          ? slotOrder(
              s.options?.length ?? 0,
              s.answer ?? 0,
              slots[k++] as number,
            )
          : null,
      ),
    );
  }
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

export interface SlotGroup {
  name: string;
  slots: number[];
  counts: number[];
}

/**
 * 단원 목록에서 화면에 보이는 정답 자리 묶음(시험이 `slotFaults`로 본다): 단원마다 화면에서 섞는 퀴즈,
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
    const g: SlotGroup = { name: `${name} ${l.id}`, slots: [], counts: [] };
    l.steps.forEach((s, i) => {
      if (s.kind !== "quiz") return;
      const count = s.options?.length ?? 0;
      const answer = s.answer ?? 0;
      if (s.placed !== undefined) {
        const key = `${name} ${l.id} ${s.placed}`;
        const pg = placed.get(key) ?? { name: key, slots: [], counts: [] };
        pg.slots.push(answer);
        pg.counts.push(count);
        placed.set(key, pg);
        return;
      }
      const order = orders.get(l.id)?.[i] ?? [];
      g.slots.push(order.indexOf(answer));
      g.counts.push(count);
    });
    per.push(g);
  }
  return [
    ...per,
    {
      name: `${name} 전체`,
      slots: per.flatMap((p) => p.slots),
      counts: per.flatMap((p) => p.counts),
    },
    ...placed.values(),
  ];
}
