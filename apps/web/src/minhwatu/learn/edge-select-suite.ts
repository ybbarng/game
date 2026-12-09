/*
 * 민화투 「나누기와 뒤집기의 여러 경우」·「약 알아보기」 문제 고르기(edge.strength.ts가 돌려 edge-problems.json에 남긴다).
 *
 * - 뒤집기 장면은 컴퓨터 중수끼리 실제로 둔 판(둘이서·셋이서·넷이서, 고정 씨앗)에서, 더미 맨 위 카드와 같은 달 카드가
 *   차례 임자 손에 있는 순간을 모은다(바닥에 그 달이 0·1·2장). 자리는 차례 임자가 0번이 되게 돌린다.
 * - 판 끝 장면(선·받는 점수)은 달마다 넉 장을 한 사람에게, 또는 둘씩 두 사람에게 주는 글(`endSceneOf`)을 고정 씨앗으로 뽑는다.
 * - 처음 깐 바닥과 먹은 패도 고정 씨앗으로 뽑는다.
 * - 개념마다 문제 넷을 고르고, 공용 셈(`tutorial/answer-slots.ts`)이 개념 묶음마다 고르게·차례 규칙 없이 정한 정답 화면
 *   자리로 보기를 놓아(차례 없는 보기는 나머지를 통째로 섞고, 가·나·다 보기는 글자 차례를 지킨다), 개념 짝(그 개념만 모르면
 *   틀린 보기 하나, 같은 단원 다른 개념만 모르면 정답)과 지름길 기준(개념 묶음과 단원 묶음 모두 3분의 2에 못 미침,
 *   `tutorial/option-shortcuts.ts`), 정답 자리 쏠림·단원 정답 자리 고르기·차례 지름길을 지나는 조합을 찾는다. 화면은 기록의
 *   보기 차례를 그대로 보인다. 장면이 판에서 나올 수 있는지는 단위 시험이 화투 공용 판정으로 다시 본다.
 */
import { createRng } from "@game/core";
import { cardOf, HWATU_DECK, type Month, monthOf } from "@game/hwatu";
import { minhwatuIntermediateBot } from "@game/minhwatu-ai";
import {
  createMatch,
  DEAL_SIZES,
  floorHasFour,
  type MinhwatuState,
  type PlayerCount,
  STANDARD_RULES,
  scoreRound,
  step,
  viewOf,
  YAK_CARDS,
  type YakId,
  yaksOf,
} from "@game/minhwatu-engine";

import { monthCountProblems } from "@/hwatu/learn/realism";
import {
  answerSlots,
  groupFaultsOf,
  seedOf,
  shuffledOrder,
} from "@/tutorial/answer-slots";
import {
  answerSpreadFaults,
  optionShortcutFaults,
} from "@/tutorial/option-shortcuts";

import {
  type DealPart,
  endSceneOf,
  FLOOR_TAGS,
  type FlipAsk,
  type FlipScene,
  REDEAL_NONE,
  TURN_CONCEPTS,
  type TurnConcept,
  type TurnQuiz,
  type TurnRecord,
  answerWith as turnAnswerWith,
  turnQuizOf,
  knowingWithout as turnWithout,
} from "./turn-quiz";
import {
  NO_PILE,
  NO_YAK,
  PILE_TAGS,
  YAKNAME_CONCEPTS,
  type YakNameConcept,
  type YakNameQuiz,
  type YakRecord,
  answerWith as yakAnswerWith,
  yakQuizOf,
  knowingWithout as yakWithout,
} from "./yakname-quiz";

/* ───────────────────────── 난수 ───────────────────────── */

function lcg(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return s / 4294967296;
  };
}
type Rand = () => number;
const pick = <T>(r: Rand, xs: readonly T[]): T =>
  xs[Math.floor(r() * xs.length)] as T;
function shuffle<T>(r: Rand, xs: readonly T[]): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

const IDS = HWATU_DECK.map((c) => c.id);
const monthCards = (m: number) => IDS.filter((id) => cardOf(id).month === m);

/* ───────────────────────── 보기 ───────────────────────── */

/** 수 보기 넷: 정답, 모르는 셈의 답, 그 둘 가까이의 수 둘(단위 `step`, 0 이상) */
function numberOptions(
  r: Rand,
  answer: number,
  naive: number,
  unit: string,
  stepBy = 1,
): string[] {
  const near = [-3, -2, -1, 1, 2, 3].flatMap((d) => [
    answer + d * stepBy,
    naive + d * stepBy,
  ]);
  const pool = [...new Set(near)].filter(
    (n) => n >= 0 && n !== answer && n !== naive,
  );
  const others = shuffle(r, pool).slice(0, 2);
  return shuffle(r, [answer, naive, ...others]).map((n) => `${n}${unit}`);
}

/* ───────────────────────── 뒤집기 장면(실제로 둔 판) ───────────────────────── */

const rulesOf = (players: PlayerCount) => ({
  ...STANDARD_RULES,
  players,
  rounds: 1,
});

/** 차례 임자가 0번이 되게 자리를 돌린 장면 */
function sceneAt(
  state: MinhwatuState,
  card: string,
  choose: string | undefined,
): FlipScene {
  const n = state.rules.players;
  const s = state.turn;
  const rot = <T>(xs: readonly T[]) =>
    Array.from({ length: n }, (_, k) => xs[(s + k) % n] as T);
  return {
    players: n,
    left: state.hands[s]?.length ?? 0,
    before: (s - state.dealer + n) % n,
    floor: [...state.floor],
    play: card,
    flip: state.deck[0] as string,
    captured: rot(state.captured).map((c) => [...c]),
    ...(choose ? { choose: [choose] } : {}),
  };
}

/** 고정 씨앗으로 둔 판에서 뒤집기 장면을 모은다(바닥의 그 달 장수 0·1·2 → 개념) */
export function flipCandidates(
  perConcept: number,
): Map<TurnConcept, FlipScene[]> {
  const out = new Map<TurnConcept, FlipScene[]>([
    ["flip-onto", []],
    ["flip-pair", []],
    ["flip-choose", []],
  ]);
  const concept = ["flip-onto", "flip-pair", "flip-choose"] as const;
  const r = lcg(20261210);
  for (let seed = 1; seed < 400; seed++) {
    const players = ([3, 2, 4] as const)[seed % 3] as PlayerCount;
    let state = createMatch(rulesOf(players), seed).state;
    const rng = createRng(seed * 7919);
    while (state.phase === "play" || state.phase === "pick") {
      if (state.phase === "play" && state.deck.length > 0) {
        const top = state.deck[0] as string;
        const hand = state.hands[state.turn] ?? [];
        for (const card of hand) {
          if (monthOf(card) !== monthOf(top)) continue;
          const same = state.floor.filter((id) => monthOf(id) === monthOf(top));
          const c = concept[same.length];
          if (!c) continue;
          const list = out.get(c) as FlipScene[];
          if (list.length < perConcept)
            list.push(
              sceneAt(
                state,
                card,
                same.length === 2 ? pick(r, same) : undefined,
              ),
            );
        }
      }
      const seat = state.turn;
      const action = minhwatuIntermediateBot.decide(viewOf(state, seat), rng);
      const res = step(state, seat, action);
      if (!res.ok) throw new Error(res.error);
      state = res.state;
    }
    if ([...out.values()].every((l) => l.length >= perConcept)) break;
  }
  return out;
}

/* ───────────────────────── 판 끝 장면 ───────────────────────── */

/** 달마다 넉 장을 한 사람에게, 또는 둘씩 두 사람에게 */
function randomMonths(r: Rand, players: PlayerCount): string[] {
  return Array.from({ length: 12 }, () => {
    const a = Math.floor(r() * players);
    if (r() < 0.3) return String(a).repeat(4);
    let b = Math.floor(r() * players);
    while (b === a) b = Math.floor(r() * players);
    const spots = shuffle(r, [0, 1, 2, 3]).slice(0, 2);
    return [0, 1, 2, 3].map((i) => (spots.includes(i) ? a : b)).join("");
  });
}

/** 판 끝 장면이 실제 판에서 나올 수 있는 달 수인가(공용 판정) */
function monthsOk(players: PlayerCount, months: string[]): boolean {
  const scene = endSceneOf(players, months);
  const { hand, floor } = DEAL_SIZES[players];
  const deck = IDS.length - hand * players - floor;
  const chances = hand + Math.ceil(deck / players);
  return (
    monthCountProblems(
      scene.captured,
      scene.captured.map(() => chances),
    ).length === 0
  );
}

const totalsOf = (players: PlayerCount, months: string[]) =>
  scoreRound(endSceneOf(players, months).captured, rulesOf(players)).map(
    (s) => s.total,
  );

/* ───────────────────────── 고르기 ───────────────────────── */

interface Problem<C extends string> {
  concept: C;
  options: readonly string[];
  answer: string;
}

/** 개념 짝: 정답 하나, 그 개념만 모르면 틀린 보기 하나, 같은 단원 다른 개념만 모르면 정답 */
function pairOk<
  C extends string,
  Q extends { concept: C; options: readonly string[] },
>(
  q: Q,
  concepts: readonly C[],
  answerWith: (q: Q, k: ReadonlySet<C>) => string,
  without: (...c: C[]) => ReadonlySet<C>,
  full: ReadonlySet<C>,
): boolean {
  const fit = (k: ReadonlySet<C>) =>
    q.options.filter((o) => o === answerWith(q, k));
  const right = answerWith(q, full);
  if (fit(full).length !== 1) return false;
  const naive = answerWith(q, without(q.concept));
  if (naive === right || !q.options.includes(naive)) return false;
  return concepts.every(
    (c) => c === q.concept || answerWith(q, without(c)) === right,
  );
}

/**
 * 보기 화면 차례 놓기. 정답 화면 자리는 공용 셈(`tutorial/answer-slots.ts`)이 묶음마다 고르게, 차례 규칙 없이 정하고
 * (`answerSlots`), 보기는 그 자리에 정답이 오게 놓는다. 화면은 이 차례를 그대로 보인다(단원 글의 `placed`)
 */
interface Placer<Q> {
  /** 정답을 둘 수 있는 화면 자리 */
  slots(q: Q, answer: string): number[];
  /** 정답을 `at` 자리에 둔 화면 차례(`key`는 문제마다 같은 섞기를 내는 씨앗) */
  place(q: Q, answer: string, at: number, key: string): Q;
}

/** 차례 없는 글·수 보기: 정답을 정한 자리에 두고 나머지 전체를 씨앗으로 섞는다 */
const plainPlacer = <
  Q extends { options: readonly string[] },
>(): Placer<Q> => ({
  slots: (q) => q.options.map((_, i) => i),
  place: (q, answer, at, key) => {
    const order = shuffledOrder(
      key,
      q.options.length,
      q.options.indexOf(answer),
      at,
    );
    return { ...q, options: order.map((k) => q.options[k] as string) };
  },
});

/**
 * 가·나·다 보기는 글자 차례를 지키고, 마지막 보기(「모두 그대로」·「없어요」)만 아무 자리에 넣는다. 그래서 정답이 글자면
 * 그 글자 차례 자리나 한 칸 뒤에만 올 수 있다(마지막 보기를 앞에 넣으면 한 칸 뒤)
 */
const taggedPlacer = <
  Q extends { options: readonly string[] },
>(): Placer<Q> => ({
  slots: (q, answer) => {
    const a = q.options.indexOf(answer);
    return a === q.options.length - 1 ? q.options.map((_, i) => i) : [a, a + 1];
  },
  place: (q, answer, at, key) => {
    const tags = q.options.slice(0, -1);
    const none = q.options.at(-1) as string;
    const a = q.options.indexOf(answer);
    // 마지막 보기를 넣을 자리: 정답이 마지막 보기면 `at`, 글자면 정답이 `at`에 오게 앞이나 뒤에서 씨앗으로
    const room =
      a === q.options.length - 1
        ? [at]
        : at === a
          ? Array.from({ length: tags.length - a }, (_, k) => a + 1 + k)
          : Array.from({ length: a + 1 }, (_, k) => k);
    const p = room[seedOf(key) % room.length] as number;
    return { ...q, options: [...tags.slice(0, p), none, ...tags.slice(p)] };
  },
});

/** 화면 보기 차례를 정한 문제들의 묶음 검사 꼴 */
const shownOf = <Q extends { options: readonly string[] }>(
  qs: readonly Q[],
  answerOf: (q: Q) => string,
) =>
  qs.map((q) => ({
    options: q.options,
    answer: q.options.indexOf(answerOf(q)),
  }));

/**
 * 개념마다 후보 무리(`parts`)에서 정한 수만큼 골라, 공용 셈이 정한 정답 자리로 보기를 놓아 묶음 기준을 지나는 조합.
 * 고를 때마다 문제와 씨앗(`<seed>#<시도>`)을 바꾼다
 */
function chooseGroup<Q extends { options: readonly string[] }>(
  r: Rand,
  seed: string,
  parts: readonly { pool: readonly Q[]; n: number }[],
  answerOf: (q: Q) => string,
  placerOf: (q: Q) => Placer<Q>,
  /** 보기 값을 새로 뽑는 문제(받는 점수)는 고를 때마다 새로 뽑는다 */
  regen: (r: Rand, q: Q) => Q,
  /** 같은 장면 열쇠(한 묶음에 같은 장면을 두 번 쓰지 않는다) */
  sceneKey: (q: Q) => string = (q) => JSON.stringify(q),
): Q[] | null {
  const n = parts.reduce((s, p) => s + p.n, 0);
  for (let t = 0; t < 8000; t++) {
    const picked = shuffle(
      r,
      parts.flatMap((p) => shuffle(r, p.pool).slice(0, p.n)),
    ).map((q) => regen(r, q));
    if (picked.length < n) return null;
    if (new Set(picked.map(sceneKey)).size < n) continue;
    const key = `${seed}#${t}`;
    const slots = answerSlots(
      key,
      picked.map((q) => q.options.length),
      {
        allowed: (i, s) => {
          const q = picked[i] as Q;
          return placerOf(q).slots(q, answerOf(q)).includes(s);
        },
      },
    );
    const chosen = picked.map((q, i) =>
      placerOf(q).place(
        q,
        answerOf(q),
        slots[i] as number,
        `${key}/${sceneKey(q)}`,
      ),
    );
    const problems = shownOf(chosen, answerOf);
    if (
      answerSpreadFaults(problems).length === 0 &&
      optionShortcutFaults(problems).length === 0
    )
      return chosen;
  }
  return null;
}

/** 단원 차례: 개념을 돌아가며 하나씩(개념 차례는 바퀴마다 섞는다) */
function interleave<T extends { concept: string }>(
  r: Rand,
  groups: T[][],
): T[] {
  const out: T[] = [];
  const left = groups.map((g) => [...g]);
  while (left.some((g) => g.length > 0))
    for (const g of shuffle(r, left)) {
      const x = g.shift();
      if (x) out.push(x);
    }
  return out;
}

/**
 * 단원 기준: 정답 글 쏠림, 글 보기 지름길, 그리고 화면 정답 자리(보기 수가 같은 문제끼리 고르게, 차례 지름길·화면 보기
 * 지름길에 걸리지 않게). 자리 검사는 단원 시험과 같은 공용 `groupFaultsOf`로 본다
 */
function lessonOk(problems: readonly Problem<string>[]): boolean {
  const ps = problems.map((p) => ({
    options: p.options,
    answer: p.options.indexOf(p.answer),
  }));
  const values = problems.map((p) => p.answer);
  for (const v of new Set(values))
    if (values.filter((x) => x === v).length >= problems.length / 2)
      return false;
  return (
    answerSpreadFaults(ps).length === 0 &&
    optionShortcutFaults(ps).length === 0 &&
    groupFaultsOf({
      name: "단원",
      slots: ps.map((p) => p.answer),
      counts: ps.map((p) => p.options.length),
      shown: ps.map((p) => [...p.options]),
    }).length === 0
  );
}

/* ───────────────────────── 나누기와 뒤집기 ───────────────────────── */

export const PER_CONCEPT = 4;

/** 뒤집기 장면이 그림으로 같아 보이는가의 열쇠(인원·바닥·낼 카드·뒤집을 카드) */
const flipKey = (s: FlipScene) =>
  [s.players, [...s.floor].sort().join(), s.play, s.flip].join("|");

/** 문제의 장면 열쇠: 뒤집기는 그림, 나머지는 문제 전체 */
const turnSceneKey = (q: TurnRecord) =>
  q.kind === "flip" ? flipKey(q.scene) : JSON.stringify({ ...q, options: [] });

function turnCandidates(r: Rand): Map<TurnConcept, TurnRecord[][]> {
  const out = new Map<TurnConcept, TurnRecord[]>();
  const flips = flipCandidates(24);
  const full = new Set(TURN_CONCEPTS);
  const naiveOf = (q: TurnQuiz) => turnAnswerWith(q, turnWithout(q.concept));
  for (const [concept, scenes] of flips)
    out.set(
      concept,
      // 장면마다 두 물음(먹는 장수, 차례 뒤 바닥 장수)을 후보로 둔다. 먹는 장수는 경우마다 늘 같아(놓였으면 2, 골랐으면 4)
      // 물음을 섞어야 정답 글이 되풀이되지 않는다. 한 묶음에 같은 장면은 한 번만(`sceneKey`)
      uniqueBy(scenes, flipKey).flatMap((scene) =>
        (["eat", "floor"] as FlipAsk[]).map((asked) => {
          const base = {
            kind: "flip",
            concept,
            asked,
            scene,
            options: [],
          } as const;
          const right = Number.parseInt(turnAnswerWith(base, full), 10);
          const naive = Number.parseInt(naiveOf(base), 10);
          return { ...base, options: numberOptions(r, right, naive, "장") };
        }),
      ),
    );
  out.set(
    "deal",
    ([2, 4] as const).flatMap((players) =>
      (["hand", "floor", "deck"] as DealPart[]).map((part) => {
        const base = {
          kind: "deal",
          concept: "deal",
          players,
          part,
          options: [],
        } as const;
        const right = Number.parseInt(turnAnswerWith(base, full), 10);
        const naive = Number.parseInt(naiveOf(base), 10);
        return { ...base, options: numberOptions(r, right, naive, "장") };
      }),
    ),
  );
  // 다시 섞기: 같은 달 넉 장인 바닥 하나와, 같은 달 석 장이 섞인 바닥 하나나 둘
  const redeals: TurnRecord[] = [];
  for (let i = 0; i < 24; i++) {
    const players = pick(r, [2, 3, 4] as const);
    const size = DEAL_SIZES[players].floor;
    const count = r() < 0.5 ? 2 : 3;
    const floors = Array.from({ length: count }, (_, k) => {
      for (;;) {
        const m = 1 + Math.floor(r() * 12);
        const same = shuffle(r, monthCards(m)).slice(0, k === 0 ? 4 : 3);
        const rest = shuffle(
          r,
          IDS.filter((id) => monthOf(id) !== m),
        ).slice(0, size - same.length);
        const floor = shuffle(r, [...same, ...rest]);
        if (floorHasFour(floor) === (k === 0)) return floor;
      }
    });
    const order = shuffle(r, floors);
    redeals.push({
      kind: "redeal",
      concept: "redeal",
      players,
      floors: order,
      options: [...FLOOR_TAGS.slice(0, count), REDEAL_NONE],
    });
  }
  out.set("redeal", redeals);
  // 선: 1등 하나(앞 판 선과 다른 사람)
  const winners: TurnRecord[] = [];
  const ties: TurnRecord[] = [];
  for (
    let t = 0;
    t < 200000 && (winners.length < 24 || ties.length < 24);
    t++
  ) {
    const players = pick(r, [3, 4] as const);
    const months = randomMonths(r, players);
    if (!monthsOk(players, months)) continue;
    const totals = totalsOf(players, months);
    const best = Math.max(...totals);
    const top = totals.flatMap((v, s) => (v === best ? [s] : []));
    const seats = Array.from({ length: players }, (_, s) => s);
    const names =
      players === 3 ? ["나", "지우", "하준"] : ["나", "지우", "하준", "서연"];
    if (top.length === 1 && winners.length < 24) {
      const dealer = pick(
        r,
        seats.filter((s) => s !== top[0]),
      );
      winners.push({
        kind: "dealer",
        concept: "dealer",
        players,
        months,
        dealer,
        options: names,
      });
    } else if (top.length === 2 && ties.length < 24) {
      // 동점: 앞 판 선은 1등이 아니고, 1등 가운데 자리 번호가 앞인 사람으로 고르면 틀린다
      const outside = seats.filter((s) => !top.includes(s));
      const dealer = pick(r, outside);
      const first = seats
        .map((k) => (dealer + k) % players)
        .find((s) => top.includes(s));
      if (first !== Math.min(...top))
        ties.push({
          kind: "dealer",
          concept: "dealer",
          players,
          months,
          dealer,
          options: names,
        });
    }
  }
  // 물음에 보이는 것(인원·판 점수·앞 판 선)이 같은 문제를 두 번 쓰지 않는다
  const seen = (rec: TurnRecord) =>
    rec.kind === "dealer"
      ? [
          rec.players,
          totalsOf(rec.players, rec.months).join(),
          rec.dealer,
        ].join("|")
      : JSON.stringify(rec);
  return new Map<TurnConcept, TurnRecord[][]>([
    ...[...out].map(
      ([c, pool]) => [c, [pool]] as [TurnConcept, TurnRecord[][]],
    ),
    ["dealer", [uniqueBy(winners, seen), uniqueBy(ties, seen)]],
  ]);
}

/** 열쇠가 같은 것은 처음 것만 */
function uniqueBy<T>(xs: readonly T[], key: (x: T) => string): T[] {
  const keys = new Set<string>();
  return xs.filter((x) => {
    const k = key(x);
    if (keys.has(k)) return false;
    keys.add(k);
    return true;
  });
}

/** 개념마다 고를 수(선은 1등 하나인 문제와 동점 문제를 반씩) */
const partSizes = (parts: number) =>
  Array.from({ length: parts }, () => PER_CONCEPT);

export function selectTurn(seed = 1): TurnRecord[] {
  const r = lcg(seed);
  const full = new Set(TURN_CONCEPTS);
  const cands = turnCandidates(r);
  const ok = (rec: TurnRecord) =>
    pairOk(turnQuizOf(rec), TURN_CONCEPTS, turnAnswerWith, turnWithout, full);
  const answerOf = (rec: TurnRecord) => turnAnswerWith(turnQuizOf(rec), full);
  for (let t = 0; t < 400; t++) {
    const groups: TurnRecord[][] = [];
    for (const c of TURN_CONCEPTS) {
      const pools = (cands.get(c) ?? []).map((p) => p.filter(ok));
      const sizes = partSizes(pools.length);
      const g = chooseGroup(
        r,
        `minhwatu/turn-cases/${c}`,
        pools.map((pool, i) => ({ pool, n: sizes[i] as number })),
        answerOf,
        () => (c === "redeal" ? taggedPlacer() : plainPlacer()),
        (_, q) => q,
        turnSceneKey,
      );
      if (!g)
        throw new Error(
          `${c}: 묶음 기준을 지나는 문제를 찾지 못했다(후보 ${pools.map((p) => p.length).join("·")})`,
        );
      groups.push(g);
    }
    const lesson = interleave(r, groups);
    if (
      lessonOk(
        lesson.map((q) => ({
          concept: q.concept,
          options: q.options,
          answer: answerOf(q),
        })),
      )
    )
      return lesson;
  }
  throw new Error("단원 기준을 지나는 조합을 찾지 못했다");
}

/* ───────────────────────── 약 알아보기 ───────────────────────── */

const YAK_RULES_ALL = { ...STANDARD_RULES, chodan: true, saodong: true };
const anyYak = (pile: readonly string[]) =>
  yaksOf(pile, YAK_RULES_ALL).map((y) => y.id);

/**
 * 약 카드(달마다 짝을 맞춰)와 다른 달 짝 두셋으로 먹은 패를 만든다.
 * `target`이 없으면 약 카드를 둘만 넣어 약을 이루지 못한 먹은 패를 만든다
 */
function pileWith(r: Rand, target: YakId | null): string[] {
  for (;;) {
    const pile: string[] = [];
    const used = new Set<Month>();
    const add = (ids: readonly string[]) => {
      for (const id of ids) {
        pile.push(id);
        used.add(monthOf(id));
      }
    };
    const yak =
      target ??
      pick(r, [
        "choyak",
        "pungyak",
        "biyak",
        "hongdan",
        "cheongdan",
        "chodan",
        "saodong",
      ] as YakId[]);
    const cards = target
      ? [...YAK_CARDS[yak]]
      : shuffle(r, YAK_CARDS[yak]).slice(0, 2);
    const oneMonth = cards.every(
      (c) => monthOf(c) === monthOf(cards[0] as string),
    );
    if (oneMonth) add(cards);
    else
      for (const c of cards) {
        const partner = pick(
          r,
          monthCards(monthOf(c)).filter(
            (x) => x !== c && !YAK_CARDS[yak].includes(x),
          ),
        );
        add([c, partner]);
      }
    const fillers = 2 + Math.floor(r() * 2);
    for (let k = 0; k < fillers; k++) {
      const m = pick(
        r,
        Array.from({ length: 12 }, (_, i) => (i + 1) as Month).filter(
          (x) => !used.has(x),
        ),
      );
      add(shuffle(r, monthCards(m)).slice(0, 2));
    }
    const got = anyYak(pile);
    const want = target ? [target] : [];
    if (JSON.stringify(got) === JSON.stringify(want)) return pile;
  }
}

/**
 * 받는 점수 보기 넷: 정답, 한 번만 받는 셈(약 점수), 「두 배 한다」 셈(셋이서만 맞는 셈, 넷이서면 틀린 보기),
 * 나머지는 10점 단위의 가까운 수. 고를 때마다 나머지를 새로 뽑아 정답의 수 차례가 문제마다 달라질 수 있게 한다
 */
function receiveOptions(r: Rand, q: YakNameQuiz): string[] {
  const right = Number.parseInt(
    yakAnswerWith(q, new Set(YAKNAME_CONCEPTS)),
    10,
  );
  const naive = Number.parseInt(yakAnswerWith(q, yakWithout("from-each")), 10);
  const fixed = [...new Set([right, naive, naive * 2])];
  const pool = shuffle(
    r,
    Array.from({ length: 13 }, (_, i) => i * 10).filter(
      (n) => !fixed.includes(n),
    ),
  );
  return shuffle(
    r,
    [...fixed, ...pool].slice(0, 4).map((n) => `${n}점`),
  );
}

function yakCandidates(r: Rand): Map<YakNameConcept, YakRecord[]> {
  const out = new Map<YakNameConcept, YakRecord[]>();
  const full = new Set(YAKNAME_CONCEPTS);
  const naiveOf = (q: YakNameQuiz) => yakAnswerWith(q, yakWithout(q.concept));
  const names = [
    "초약",
    "풍약",
    "비약",
    "홍단",
    "청단",
    "초단",
    "사오동",
    NO_YAK,
  ];
  const targets: Record<Exclude<YakNameConcept, "from-each">, YakId[]> = {
    "month-four": ["choyak", "pungyak", "biyak"],
    "ribbon-three": ["hongdan", "cheongdan"],
    "basic-rules": ["chodan", "saodong"],
  };
  for (const [concept, ts] of Object.entries(targets) as [
    Exclude<YakNameConcept, "from-each">,
    YakId[],
  ][]) {
    const list: YakRecord[] = [];
    for (let i = 0; i < 24; i++) {
      const pile = pileWith(r, ts[i % ts.length] as YakId);
      // 알아보기
      const nameBase = {
        kind: "name",
        concept,
        players: 3,
        pile,
        options: [],
      } as const;
      const right = yakAnswerWith(nameBase, full);
      const naive = naiveOf(nameBase);
      const others = shuffle(
        r,
        names.filter((x) => x !== right && x !== naive),
      ).slice(0, 2);
      list.push({ ...nameBase, options: [right, naive, ...others] });
      // 약 점수
      const ptBase = {
        kind: "points",
        concept,
        players: 3,
        pile,
        options: [],
      } as const;
      list.push({
        ...ptBase,
        options: numberOptions(
          r,
          Number.parseInt(yakAnswerWith(ptBase, full), 10),
          Number.parseInt(naiveOf(ptBase), 10),
          "점",
          10,
        ),
      });
      // 여럿 가운데 고르기: 이 먹은 패와, 약 카드를 일부만 넣은 먹은 패 하나나 둘
      const count = r() < 0.5 ? 2 : 3;
      const piles = shuffle(r, [
        pile,
        ...Array.from({ length: count - 1 }, () => pileWith(r, null)),
      ]);
      list.push({
        kind: "pick",
        concept,
        players: 3,
        piles,
        options: [...PILE_TAGS.slice(0, count), NO_PILE],
      });
    }
    out.set(concept, list);
  }
  // 받는 점수: 나만 약 하나를 이룬 판 끝
  // 셈이 같은 문제(인원·약 점수가 같아 받는 점수 셈이 같은 것)는 하나만: 셋이서·넷이서 × 약 점수 둘(20·30)의 넷을 모두 찾을 때까지
  const receiveKey = (q: YakRecord) => {
    if (q.kind !== "receive") return JSON.stringify(q);
    const quiz = yakQuizOf(q);
    return `${q.players}|${yakAnswerWith(quiz, yakWithout("from-each"))}|${yakAnswerWith(quiz, full)}`;
  };
  const receives: YakRecord[] = [];
  for (let t = 0; t < 400000 && receives.length < 4; t++) {
    const players = pick(r, [3, 4] as const);
    const months = randomMonths(r, players);
    if (!monthsOk(players, months)) continue;
    const scene = endSceneOf(players, months);
    const mine = yaksOf(scene.captured[0] ?? [], rulesOf(players));
    if (mine.length !== 1) continue;
    if (scene.captured.slice(1).some((p) => anyYak(p).length > 0)) continue;
    if (anyYak(scene.captured[0] ?? []).length !== 1) continue;
    const yak = (mine[0] as { id: YakId }).id;
    const base = {
      kind: "receive",
      concept: "from-each",
      players,
      months,
      yak,
      options: [] as string[],
    } as const;
    const q = yakQuizOf(base);
    const rec: YakRecord = { ...base, options: receiveOptions(r, q) };
    if (!receives.some((x) => receiveKey(x) === receiveKey(rec)))
      receives.push(rec);
  }
  out.set("from-each", receives);
  return out;
}

/** 문제의 장면 열쇠: 먹은 패(들)나 판 끝 장면. 한 묶음에 같은 먹은 패를 두 번 쓰지 않는다 */
const yakSceneKey = (q: YakRecord) =>
  q.kind === "pick"
    ? JSON.stringify(q.piles.map((p) => [...p].sort()))
    : q.kind === "receive"
      ? q.months.join()
      : JSON.stringify([...q.pile].sort());

/** 사오동 넉 장을 먹은 패가 든 문제 */
const hasSaodong = (q: YakRecord) =>
  (q.kind === "pick" ? q.piles : q.kind === "receive" ? [] : [q.pile]).some(
    (p) => YAK_CARDS.saodong.every((id) => p.includes(id)),
  );

export function selectYak(seed = 1): YakRecord[] {
  const r = lcg(seed);
  const full = new Set(YAKNAME_CONCEPTS);
  const cands = yakCandidates(r);
  const ok = (rec: YakRecord) =>
    pairOk(yakQuizOf(rec), YAKNAME_CONCEPTS, yakAnswerWith, yakWithout, full);
  const answerOf = (rec: YakRecord) => yakAnswerWith(yakQuizOf(rec), full);
  for (let t = 0; t < 400; t++) {
    const groups: YakRecord[][] = [];
    for (const c of YAKNAME_CONCEPTS) {
      const pool = (cands.get(c) ?? []).filter(ok);
      // 먹은 패를 보는 개념은 꼴을 섞는다: 약 이름 하나, 약 점수 하나, 여럿 가운데 고르기 둘.
      // 기본 규칙은 여덟 가운데 사오동 둘(답이 늘 「없다」라 많으면 그 보기 고르기로 풀린다), 초단 여섯
      const formParts = (ps: YakRecord[], k: number) => [
        { pool: ps.filter((q) => q.kind === "name"), n: k },
        { pool: ps.filter((q) => q.kind === "points"), n: k },
        { pool: ps.filter((q) => q.kind === "pick"), n: 2 * k },
      ];
      const receivesOf = (players: number) =>
        pool.filter((q) => q.kind === "receive" && q.players === players);
      const parts =
        c === "from-each"
          ? // 셋이서 둘, 넷이서 둘(넷이서는 「두 배」 셈이 틀린다)
            [
              { pool: receivesOf(3), n: 2 },
              { pool: receivesOf(4), n: 2 },
            ]
          : c === "basic-rules"
            ? [
                // 초단: 이름 둘·약 점수 둘·고르기 둘
                ...["name", "points", "pick"].map((kind) => ({
                  pool: pool.filter((q) => !hasSaodong(q) && q.kind === kind),
                  n: 2,
                })),
                // 사오동: 이름 하나·고르기 하나
                ...["name", "pick"].map((kind) => ({
                  pool: pool.filter((q) => hasSaodong(q) && q.kind === kind),
                  n: 1,
                })),
              ]
            : formParts(pool, 1);
      const g = chooseGroup(
        r,
        `minhwatu/yak-names/${c}`,
        parts,
        answerOf,
        (q) => (q.kind === "pick" ? taggedPlacer() : plainPlacer()),
        (rr, q) =>
          q.kind === "receive"
            ? { ...q, options: receiveOptions(rr, yakQuizOf(q)) }
            : q,
        yakSceneKey,
      );
      if (!g)
        throw new Error(
          `${c}: 묶음 기준을 지나는 문제를 찾지 못했다(후보 ${parts.map((p) => p.pool.length).join("·")})`,
        );
      groups.push(g);
    }
    const lesson = interleave(r, groups);
    if (
      lessonOk(
        lesson.map((q) => ({
          concept: q.concept,
          options: q.options,
          answer: answerOf(q),
        })),
      )
    )
      return lesson;
  }
  throw new Error("단원 기준을 지나는 조합을 찾지 못했다");
}
