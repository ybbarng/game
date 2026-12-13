/*
 * 민화투 기본 전략(docs/60-curriculum-minhwatu.md 4절 ⑥)의 수와 판정. 문제로 내는 단원은 M6 「무엇을 먹을까」(끝내기·채우기)와
 * M8 「바닥에 둘 때」(남의 약 카드 내주지 않기 feed, 장면 고르기 floor-select-suite.ts)이다. 「바닥에 둘 때」의 다른 개념 「내 약
 * 카드 지키기」(keep)는 문제로 만들 수 없어 판정과 설명 쪽에만 둔다.
 *
 * - 장면은 「약 막기와 죽은 약」과 같은 꼴(`YakScene`)이다: 셋이서 하는 첫 판에서 내가 선일 때 내 차례를 시작하는 모습
 *   (「바닥에 둘 때」 장면 찾기는 둘이서·넷이서도 본다. 받는 사람 수는 장면의 인원으로 센다).
 *   장면은 손으로 짓지 않고, 컴퓨터끼리 둬 본 판에서 장면 고르기 도구(strategy-select-suite.ts)가 골라 기록
 *   (strategy-bench.json)에 남긴다.
 * - 정답은 컴퓨터 비교(고스톱 커리큘럼 1절 정의)로 정한다: 못 본 카드를 고르게 채워 판 끝까지 중수처럼 둬 본 판 점수 평균이
 *   1등이고 다른 보기보다 기준 넘게 높은 수(약 막기 단원과 같은 굴려 보기 `yak-rollout-suite.ts`).
 * - 판정 `pickWith`(아는 개념 묶음 → 고를 수)는 사람이 쓰는 어림 셈이다. 모든 개념을 알면 컴퓨터 비교의 정답과 같은 수를
 *   고르고, 그 개념 하나를 모르면 다른 보기를 고르는 장면만 문제로 쓴다. 앞 단원 「약 막기와 죽은 약」의 두 개념(막기·죽은 약)도
 *   개념 묶음에 넣어, 그 둘만 모르는 판정도 정답을 고르는 장면만 쓴다(문제가 앞 단원 개념으로 갈리지 않게).
 * - 카드 점수와 약 점수는 엔진(`cardPoints`·`sumPoints`, `yakList`)으로 센다.
 */
import {
  cardPoints,
  sumPoints,
  YAK_CARDS,
  type YakId,
} from "@game/minhwatu-engine";

import {
  CARD_KINDS,
  cardKind,
  matching,
  type Shortcut,
  type ShortcutProblem,
  shortcutHits as sharedShortcutHits,
} from "@/hwatu/learn/strategy-pick";

import {
  canMake,
  capturesOf,
  ME,
  type Move,
  PLAYERS,
  playersOf,
  YAKS,
  type YakScene,
  yakCardShortcuts,
  yakHave,
  yakValue,
} from "./yak-quiz";

/* ───────────────────────── 개념 ───────────────────────── */

/**
 * 문제가 가르치는 개념과, 모르면 하는 셈
 * 무엇을 먹을까(M6)
 * - finish: 내 약을 끝내는 카드는 약 점수 × 받는 사람 수만큼 귀하다(모르면: 끝내는 카드도 한 장 더 채우는 카드처럼 조금만 본다)
 * - progress: 아직 이룰 수 있는 내 약 카드는 끝내지 않아도 한 장 더 채울 때마다 값이 있다(모르면: 약을 끝낼 때만 약을 본다)
 * 바닥에 둘 때(M8, 문제는 feed만)
 * - feed: 남이 혼자 모으는 약 카드를 바닥에 두면 그 사람이 먹어 약을 이룰 수 있다(모르면: 그 사람 약을 보지 않는다)
 * - keep: 내가 모으는 약 카드를 바닥에 두면 남이 먹어 내 약이 죽을 수 있다(모르면: 내 약을 보지 않는다)
 * 처음에 둔 「그 달 남은 카드를 모두 볼 수 있으면 바닥에 둬도 남이 먹지 못한다」는 뺐다(2026-12-10): 둬 본 2만 판(씨앗
 * 90,000부터)의 선 차례 장면에서 그 개념만 모르는 판정이 다른 수를 고르는 장면이 하나도 없었다(고스톱 G8과 같다).
 * 약 막기와 죽은 약(M7, 앞 단원): 개념 묶음에만 넣는다(이 단원 문제는 이 둘로 갈리지 않는다)
 * - block: 남이 혼자 모으는 약 카드를 먹으면 그 약을 막는다
 * - dead: 약 카드를 다른 사람이 한 장이라도 먹으면 그 사람 말고는 그 약을 못 이룬다
 */
export type StrategyConcept =
  | "finish"
  | "progress"
  | "feed"
  | "keep"
  | "block"
  | "dead";
export const STRATEGY_CONCEPTS: readonly StrategyConcept[] = [
  "finish",
  "progress",
  "feed",
  "keep",
  "block",
  "dead",
];
/**
 * 「무엇을 먹을까」 문제로 내는 개념. 「바닥에 둘 때」 문제 개념은 아래 `FLOOR_CONCEPTS`(문제는 feed만, keep은 묶음 넷이 지름길
 * 검사를 지날 수 없어 설명 쪽만, bench floor.strength.ts `keepBound`). 개념 묶음에는 여섯 개념을 모두 넣어, 두 단원 문제가
 * 이름 붙인 개념 하나로만 갈리는지 본다
 */
export const TAUGHT_CONCEPTS = ["finish", "progress"] as const;
export type TaughtConcept = (typeof TAUGHT_CONCEPTS)[number];

export type Knows = ReadonlySet<StrategyConcept>;
export const FULL: Knows = new Set(STRATEGY_CONCEPTS);
export const knowingWithout = (...missing: StrategyConcept[]): Knows =>
  new Set(STRATEGY_CONCEPTS.filter((c) => !missing.includes(c)));

/* ───────────────────────── 판정 ───────────────────────── */

/** 약 하나를 이루면 받는 점수: 약 점수 × 받는 사람 수(인원 − 1, 셋이서면 두 사람) */
export const yakWorth = (
  yak: Parameters<typeof yakValue>[0],
  players: number = PLAYERS,
) => yakValue(yak) * (players - 1);

/**
 * 덜 이룬 약의 값: 약 점수 × 받는 사람 수 × `SHARE` × (모은 몫)². 사람이 쓰는 어림이다(약 막기 단원과 같은 꼴).
 * 끝내는 것을 알면 다 모은 약은 약 점수 × 받는 사람 수 그대로다
 */
export const SHARE = 0.35;
function ownValue(
  have: number,
  yak: Parameters<typeof yakValue>[0],
  k: Knows,
  players: number,
): number {
  const size = YAK_CARDS[yak].length;
  const worth = yakWorth(yak, players);
  if (have >= size && k.has("finish")) return worth;
  return worth * SHARE * (Math.min(have, size) / size) ** 2;
}

/** 내가 그 카드들을 먹을 때 내 약이 얻는 값 */
function ownGain(scene: YakScene, took: readonly string[], k: Knows): number {
  let v = 0;
  const n = playersOf(scene);
  for (const { id } of YAKS) {
    const add = took.filter((c) => YAK_CARDS[id].includes(c)).length;
    if (add === 0) continue;
    if (!canMake(scene.captured, ME, id, k.has("dead"))) continue;
    const mine = yakHave(scene.captured[ME] ?? [], id);
    const done = mine + add >= YAK_CARDS[id].length;
    if (done && k.has("finish")) v += ownValue(mine + add, id, k, n);
    if (done && !k.has("finish") && k.has("progress"))
      v += ownValue(mine + add, id, k, n) - ownValue(mine, id, k, n);
    if (!done && k.has("progress"))
      v += ownValue(mine + add, id, k, n) - ownValue(mine, id, k, n);
  }
  return v;
}

/** 남이 혼자 모으는 그 약을 막는 값(약 막기 단원과 같은 셈): 약 점수 × 그 사람이 모은 몫 */
function blockValue(
  scene: YakScene,
  took: readonly string[],
  k: Knows,
): number {
  if (!k.has("block")) return 0;
  let v = 0;
  for (const { id } of YAKS) {
    if (!took.some((c) => YAK_CARDS[id].includes(c))) continue;
    let best = 0;
    for (let s = 0; s < playersOf(scene); s++) {
      if (s === ME) continue;
      const have = yakHave(scene.captured[s] ?? [], id);
      if (have > 0 && canMake(scene.captured, s, id, k.has("dead")))
        best = Math.max(best, (yakValue(id) * have) / YAK_CARDS[id].length);
    }
    v += best;
  }
  return v;
}

/** 내가 그 카드들을 먹을 때 값: 카드 점수 + 내 약 진행 + 남의 약 막기 */
function gainOf(scene: YakScene, took: readonly string[], k: Knows): number {
  return sumPoints(took) + ownGain(scene, took, k) + blockValue(scene, took, k);
}

/** 그 카드가 남이 혼자 모으는 약에 들면 내줄 때 더 잃는 값: 그 사람이 이루면 내가 낼 약 점수 × 그 사람이 모은 몫 */
export function feedValue(scene: YakScene, card: string, k: Knows): number {
  if (!k.has("feed")) return 0;
  return feedTarget(scene, card, k.has("dead"))?.value ?? 0;
}

/**
 * 그 카드가 드는 약 가운데 다른 사람 한 명이 혼자 모으는(먹은 약 카드가 있고 아직 이룰 수 있는) 약과 그 사람, 그 값(약 점수 ×
 * 모은 몫). 값이 가장 큰 것 하나(같으면 앞의 것), 없으면 null. 판정(`feedValue`)과 풀이가 함께 쓴다
 */
export function feedTarget(
  scene: YakScene,
  card: string,
  knowsDead: boolean,
): { yak: YakId; seat: number; value: number } | null {
  let best: { yak: YakId; seat: number; value: number } | null = null;
  for (const { id } of YAKS) {
    if (!YAK_CARDS[id].includes(card)) continue;
    for (let s = 0; s < playersOf(scene); s++) {
      if (s === ME) continue;
      const have = yakHave(scene.captured[s] ?? [], id);
      if (have === 0 || !canMake(scene.captured, s, id, knowsDead)) continue;
      const value = (yakValue(id) * have) / YAK_CARDS[id].length;
      if (!best || value > best.value) best = { yak: id, seat: s, value };
    }
  }
  return best;
}

/** 그 카드가 드는 약 가운데 내가 아직 이룰 수 있는 약 모두. 판정(`keepValue`)과 풀이가 함께 쓴다 */
export const keepYaks = (
  scene: YakScene,
  card: string,
  knowsDead: boolean,
): YakId[] =>
  YAKS.filter(
    ({ id }) =>
      YAK_CARDS[id].includes(card) &&
      canMake(scene.captured, ME, id, knowsDead),
  ).map((y) => y.id);

/**
 * 내가 모으는 약 카드를 내줄 때 더 잃는 값: 남이 먹으면 그 약이 죽으니, 내가 그 카드를 먹었을 때 얻을 약 진행만큼
 * (아직 이룰 수 있는 내 약만)
 */
export function keepValue(scene: YakScene, card: string, k: Knows): number {
  if (!k.has("keep")) return 0;
  let v = 0;
  for (const id of keepYaks(scene, card, k.has("dead"))) {
    const mine = yakHave(scene.captured[ME] ?? [], id);
    v +=
      ownValue(mine + 1, id, k, playersOf(scene)) -
      ownValue(mine, id, k, playersOf(scene));
  }
  return v;
}

/**
 * 그 카드를 바닥에 둘 때 잃는 값: (카드 점수 + 남의 약 몫 + 내 약 몫)의 반. 바닥에 둔 카드는 남이 먹을 수도, 내가 다시
 * 먹을 수도 있어 반으로 본다(약 막기 단원과 같다)
 */
export function lossOf(scene: YakScene, card: string, k: Knows): number {
  return (
    (cardPoints(card) + feedValue(scene, card, k) + keepValue(scene, card, k)) /
    2
  );
}

/** 그 앎으로 본 수의 값 */
export function valueWith(scene: YakScene, move: Move, k: Knows): number {
  const got = capturesOf(scene, move);
  if (got.length > 0) return gainOf(scene, got, k);
  return -lossOf(scene, move.card, k);
}

/** 판정: 보기 가운데 그 앎으로 가장 값이 큰 수(같으면 앞 보기). 단원 정답과 시험이 함께 쓴다 */
export function pickWith(
  scene: YakScene,
  options: readonly Move[],
  k: Knows,
): number {
  let best = 0;
  let bestValue = -Infinity;
  for (const [i, m] of options.entries()) {
    const v = valueWith(scene, m, k);
    if (v > bestValue + 1e-9) {
      best = i;
      bestValue = v;
    }
  }
  return best;
}

/** 판정의 가름 폭: 고른 수와 다음 수의 값 차이 */
export function pickMargin(
  scene: YakScene,
  options: readonly Move[],
  k: Knows,
): number {
  const values = options
    .map((m) => valueWith(scene, m, k))
    .sort((a, b) => b - a);
  return (values[0] ?? 0) - (values[1] ?? -Infinity);
}

/** 판정 가름 폭이 이보다 작으면 갈렸다고 보지 않는다(약 막기 단원과 같다: 카드 점수 단위 5점의 반) */
export const PICK_MARGIN = 2.5;

/** 그 앎으로 정답(보기 0번)을 다른 보기보다 가름 폭 넘게 높게 보는가 */
export function picksAnswer(
  scene: YakScene,
  options: readonly Move[],
  k: Knows,
): boolean {
  const [first, ...rest] = options.map((m) => valueWith(scene, m, k));
  return (first ?? -Infinity) - Math.max(...rest) >= PICK_MARGIN;
}

/** 그 문제를 실제로 가르는 개념: 그 개념 하나만 모르면 판정이 정답을 가름 폭 넘게 고르지 못하는 개념 모두 */
export function splittingConcepts(
  scene: YakScene,
  options: readonly Move[],
): StrategyConcept[] {
  return STRATEGY_CONCEPTS.filter(
    (c) => !picksAnswer(scene, options, knowingWithout(c)),
  );
}

/* ───────────────────────── 단원 ───────────────────────── */

export const EAT_LESSON_ID = "strategy-eat";
export const LESSON_CONCEPTS: Record<string, readonly TaughtConcept[]> = {
  [EAT_LESSON_ID]: ["finish", "progress"],
};
export const lessonOf = (c: TaughtConcept): string => {
  const id = Object.keys(LESSON_CONCEPTS).find((l) =>
    LESSON_CONCEPTS[l]?.includes(c),
  );
  if (!id) throw new Error(`단원 없는 개념: ${c}`);
  return id;
};

/** 그 개념을 가르치는 단원의 개념을 모두 모르는 판정이 정답(보기 0번)을 고르는가 */
export const naiveAllRight = (
  scene: YakScene,
  options: readonly Move[],
  concept: TaughtConcept,
) =>
  pickWith(
    scene,
    options,
    knowingWithout(...(LESSON_CONCEPTS[lessonOf(concept)] ?? [])),
  ) === 0;

/** 단원의 정답 화면 자리를 정하는 씨앗(장면 고르기가 공용 셈으로 정해 기록에 남긴다) */
export const slotSeed = (lesson: string) => `minhwatu/${lesson}`;

/* ───────────────────────── 지름길 ───────────────────────── */

/**
 * 민화투 기본 전략 문제에 더하는 지름길(개념 없이 보기 겉모습만 보는 풀이): 먹는 바닥 카드의 종류마다 고른다·피한다,
 * 먹는 카드 점수가 가장 큰 보기, 낼 카드 점수가 가장 작은·큰 보기, 약 카드를 먹는(먹지 않는) 보기. 「약 카드를 먹으면
 * 좋다」는 약 단원에서 이미 배운 것이고 이 단원은 「어느 약 카드냐(끝내는 카드냐 채우는 카드냐)」를 가르치니, 그 셈만으로
 * 풀리지 않게 오답 보기에도 약 카드를 먹는 장면이 섞여야 한다(2026-12-10 HQ 결정, 고스톱 「먹는 카드 종류」 지름길과 같은 결)
 */
export function moreShortcuts(): Shortcut<Move, YakScene>[] {
  const taken = (scene: YakScene | undefined, m: Move) => {
    if (!scene) throw new Error("먹는 카드를 보는 지름길에 장면이 없다");
    return capturesOf(scene, m).filter((id) => id !== m.card);
  };
  const out: Shortcut<Move, YakScene>[] = [];
  for (const k of CARD_KINDS) {
    const has = (scene: YakScene | undefined, m: Move) =>
      taken(scene, m).some((id) => cardKind(id) === k);
    out.push({
      name: `먹는 카드 고른다 ${k}`,
      pick: (shown, scene) => matching(shown, (m) => has(scene, m)),
    });
    out.push({
      name: `먹는 카드 피한다 ${k}`,
      pick: (shown, scene) => matching(shown, (m) => !has(scene, m)),
    });
  }
  const extreme = (
    name: string,
    score: (scene: YakScene | undefined, m: Move) => number,
    sign: 1 | -1,
  ): Shortcut<Move, YakScene> => ({
    name,
    pick: (shown, scene) => {
      const xs = shown.map((m) => sign * score(scene, m));
      const top = Math.max(...xs);
      return shown.flatMap((_, i) => (xs[i] === top ? [i] : []));
    },
  });
  out.push(
    extreme(
      "먹는 카드 점수가 가장 큰 보기",
      (s, m) => sumPoints(taken(s, m)),
      1,
    ),
    extreme("낼 카드 점수가 가장 작은 보기", (_s, m) => cardPoints(m.card), -1),
    extreme("낼 카드 점수가 가장 큰 보기", (_s, m) => cardPoints(m.card), 1),
  );
  // 약 카드를 가져오는 보기를 고른다·피한다(약 막기 단원과 같은 셈)
  out.push(...yakCardShortcuts());
  return out;
}

/**
 * 가져오는 카드(낸 카드와 먹는 바닥 카드)의 겉모습을 보는 지름길: 그 종류가 있는 보기를 고른다·피한다, 가져오는 카드 점수가
 * 가장 큰 보기, 내 약 카드를 가져오는(가져오지 않는) 보기. 「광 먼저냐 약 먼저냐」와 「복기」가 함께 쓴다
 */
export function broughtCardShortcuts(): Shortcut<Move, YakScene>[] {
  const broughtOf = (scene: YakScene | undefined, m: Move) => {
    if (!scene) throw new Error("가져오는 카드를 보는 지름길에 장면이 없다");
    return capturesOf(scene, m);
  };
  const out: Shortcut<Move, YakScene>[] = [];
  for (const k of CARD_KINDS) {
    const has = (scene: YakScene | undefined, m: Move) =>
      broughtOf(scene, m).some((id) => cardKind(id) === k);
    out.push({
      name: `가져오는 카드 종류 고른다 ${k}`,
      pick: (shown, scene) => matching(shown, (m) => has(scene, m)),
    });
    out.push({
      name: `가져오는 카드 종류 피한다 ${k}`,
      pick: (shown, scene) => matching(shown, (m) => !has(scene, m)),
    });
  }
  out.push({
    name: "가져오는 카드 점수가 가장 큰 보기",
    pick: (shown, scene) => {
      const sums = shown.map((m) => sumPoints(broughtOf(scene, m)));
      const top = Math.max(...sums);
      return shown.flatMap((_, i) => (sums[i] === top ? [i] : []));
    },
  });
  const mineYak = (scene: YakScene | undefined, m: Move) => {
    if (!scene) throw new Error("내 약 카드를 보는 지름길에 장면이 없다");
    const mine = scene.captured[ME] ?? [];
    return broughtOf(scene, m).some((id) =>
      YAKS.some(
        ({ id: y }) =>
          YAK_CARDS[y].includes(id) &&
          YAK_CARDS[y].some((c) => mine.includes(c)),
      ),
    );
  };
  // 이름은 「무엇을 먹을까」의 「약 카드를 먹는 보기」와 같은 꼴로 짓는다
  out.push({
    name: "내 약 카드를 가져오는 보기",
    pick: (shown, scene) => matching(shown, (m) => mineYak(scene, m)),
  });
  out.push({
    name: "내 약 카드를 가져오지 않는 보기",
    pick: (shown, scene) => matching(shown, (m) => !mineYak(scene, m)),
  });
  return out;
}

/** 단원 문제에서 지름길마다 맞힌 수(낼 카드의 종류·카드·달, 먹는 카드의 종류·점수, 낼 카드 점수, 약 카드, 가져오는 카드) */
export const shortcutHits = (
  problems: readonly ShortcutProblem<Move, YakScene>[],
) => sharedShortcutHits(problems, moreShortcuts, capturesOf);

/* ───────────────────────── 바닥에 둘 때(M8) ───────────────────────── */

/** 「바닥에 둘 때」가 가르치는 개념: 남의 약 카드 내주지 않기(feed)와 내 약 카드 지키기(keep) */
export const FLOOR_CONCEPTS = ["feed", "keep"] as const;
export type FloorConcept = (typeof FLOOR_CONCEPTS)[number];
export const FLOOR_LESSON_ID = "strategy-floor";
export const floorLessonOf = (_c: FloorConcept) => FLOOR_LESSON_ID;
export const floorSlotSeed = (lesson: string) => `minhwatu/${lesson}`;

/** 두 개념을 모두 모르는 판정(카드 점수만 보고 바닥에 둔다)이 정답(보기 0번)을 고르는가 */
export const floorNaiveAllRight = (scene: YakScene, options: readonly Move[]) =>
  pickWith(scene, options, knowingWithout(...FLOOR_CONCEPTS)) === 0;

/**
 * 바닥에 두는 보기에 더하는 지름길: 낼 카드가 약 카드인 보기를 고른다·피한다. 「약 카드를 내주면 남이 약에 다가선다」는 약
 * 단원에서 배운 것이라, 이 단원은 누가 모으는 약 카드냐(남이 혼자 모으는지, 내가 모으는지)로 풀려야 한다
 */
export function floorShortcuts(): Shortcut<Move, YakScene>[] {
  const yakCard = (m: Move) =>
    YAKS.some(({ id }) => YAK_CARDS[id].includes(m.card));
  return [
    ...moreShortcuts(),
    {
      name: "약 카드를 바닥에 두는 보기",
      pick: (shown) => matching(shown, (m) => yakCard(m)),
    },
    {
      name: "약 카드를 바닥에 두지 않는 보기",
      pick: (shown) => matching(shown, (m) => !yakCard(m)),
    },
  ];
}

/** 「바닥에 둘 때」 문제에서 지름길마다 맞힌 수(「무엇을 먹을까」 지름길에 바닥에 두는 약 카드를 더한다) */
export const floorShortcutHits = (
  problems: readonly ShortcutProblem<Move, YakScene>[],
) => sharedShortcutHits(problems, floorShortcuts, capturesOf);
