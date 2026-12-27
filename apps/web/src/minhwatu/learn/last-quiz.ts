/*
 * 민화투 고급 판단 「마지막 두 장」 단원(docs/60-curriculum-minhwatu.md M14)의 장면과 판정.
 *
 * - 장면은 `YakScene` 꼴이지만 차례가 다르다: 내가 판에서 **맨 나중에** 내는 자리이고, 내 손패는 두 장, 남은 저마다 한 장이다.
 *   더미는 앞으로 낼 카드 수(내 두 장 + 남의 한 장씩)만큼 남아 있다. 그래서 `yak-quiz.ts`의 `countsOf`는 쓰지 않는다.
 * - 두 장 모두 바닥에 짝이 없고 달이 다르다. 하나는 지금 바닥에 놓고, 하나는 판의 마지막 손패로 남긴다.
 * - 판정(단원이 가르치는 차례): 못 본 짝이 적은 카드를 남긴다 → 같으면 짝과 함께 누군가의 약이 되는 카드를 남긴다 → 그것도
 *   같으면 카드와 못 본 짝의 점수 합이 큰 카드를 남긴다. 정답은 이 판정이 아니라 엔진으로 모든 경우를 둬 정한다
 *   (last-select-suite.ts). 셋이 모두 같은 장면만 문제로 쓴다.
 */
import { cardOf } from "@game/hwatu";
import {
  cardPoints,
  type PlayerCount,
  sumPoints,
  YAK_CARDS,
  type YakId,
  yaksOf,
} from "@game/minhwatu-engine";

import {
  cardKind,
  matching,
  type Shortcut,
  type ShortcutProblem,
  shortcutHits as sharedShortcutHits,
} from "@/hwatu/learn/strategy-pick";

import {
  ME,
  type Move,
  playersOf,
  rulesOf,
  unseenOf,
  YAKS,
  type YakScene,
} from "./yak-quiz";

export const LAST_LESSON_ID = "last-two";
export const lastSlotSeed = (lesson: string) => `minhwatu/${lesson}`;

/** 남의 손패 장수(저마다)와 더미 장수: 앞으로 낼 카드마다 하나씩 뒤집으니 더미는 남은 손패 장수의 합과 같다 */
export const lastCountsOf = (scene: Pick<YakScene, "captured">) => ({
  hand: 1,
  deck: playersOf(scene) + 1,
});

const monthOf = (id: string) => cardOf(id).month;

/** 그 카드의 못 본 짝(같은 달인데 내 자리에서 보이지 않는 카드) */
export const matesOf = (scene: YakScene, card: string): string[] =>
  unseenOf(scene).filter((id) => monthOf(id) === monthOf(card));

/** 그 카드와 못 본 짝을 `seat`이 모두 먹으면 새로 이루는 약 */
export function newYaks(scene: YakScene, seat: number, card: string): YakId[] {
  const pile = scene.captured[seat] ?? [];
  const before = yaksOf(pile, rulesOf(scene)).map((y) => y.id);
  return yaksOf([...pile, card, ...matesOf(scene, card)], rulesOf(scene))
    .map((y) => y.id)
    .filter((id) => !before.includes(id));
}

/** 그 카드와 못 본 짝으로 약을 이룰 수 있는 자리와 약(내 자리부터) */
export const yakMakers = (
  scene: YakScene,
  card: string,
): { seat: number; yak: YakId }[] =>
  scene.captured.flatMap((_, seat) =>
    newYaks(scene, seat, card).map((yak) => ({ seat, yak })),
  );

/** 그 카드와 못 본 짝의 카드 점수 합 */
export const pairPoints = (scene: YakScene, card: string) =>
  sumPoints([card, ...matesOf(scene, card)]);

/* ───────────────────────── 놓은 카드가 돌아올 확률 ───────────────────────── */

/**
 * 지금 놓은 카드를 내가 도로 먹을 확률. 못 본 카드가 고르게 섞여 있을 때, 그 달의 못 본 짝이 나오는 자리는 차례로
 * 내가 바로 뒤집는 카드, 남이 낼 카드와 뒤집을 카드(사람마다 둘), 내가 마지막에 뒤집는 카드다. 가장 먼저 나온 짝이 놓은
 * 카드를 먹으니, 그 짝이 내 자리(맨 처음과 맨 끝)에서 나올 확률이다
 */
export function returnChance(players: PlayerCount, mates: number): number {
  const spots = players * 2;
  // 첫 짝이 `i`번째 자리에서 나올 확률
  let none = 1;
  let mine = 0;
  for (let i = 0; i < spots; i++) {
    const here = Math.min(1, mates / (spots - i));
    if (i === 0 || i === spots - 1) mine += none * here;
    none *= 1 - here;
  }
  return mine;
}

/* ───────────────────────── 개념과 판정 ───────────────────────── */

/**
 * 문제가 가르치는 개념과, 모르면 하는 셈
 * - mates: 못 본 짝이 적은 카드를 남긴다(모르면: 짝 수를 세지 않고 약과 점수만 본다)
 * - yak: 짝과 함께 누군가의 약이 되는 카드를 남긴다(모르면: 약을 보지 않고 점수만 견준다)
 * - both: 점수는 내 카드와 못 본 짝을 합쳐 센다(모르면: 한쪽만 센다. 내 카드만 세거나, 짝만 센다)
 */
export type LastConcept = "mates" | "yak" | "both";
export const LAST_CONCEPTS: readonly LastConcept[] = ["mates", "yak", "both"];
/** 「both」를 모르는 두 꼴: 내 카드 점수만 · 짝의 점수만 */
export type HalfSum = "own" | "mate";

export type LastKnows = ReadonlySet<LastConcept>;
export const LAST_FULL: LastKnows = new Set(LAST_CONCEPTS);
export const lastWithout = (...missing: LastConcept[]): LastKnows =>
  new Set(LAST_CONCEPTS.filter((c) => !missing.includes(c)));

function pointsWith(
  scene: YakScene,
  card: string,
  k: LastKnows,
  half: HalfSum,
): number {
  if (k.has("both")) return pairPoints(scene, card);
  return half === "own" ? cardPoints(card) : sumPoints(matesOf(scene, card));
}

/** 두 카드 가운데 남길 만한 정도(차례로 견줄 값, 클수록 남긴다) */
export const keepOrder = (
  scene: YakScene,
  card: string,
  k: LastKnows,
  half: HalfSum = "own",
): readonly number[] => [
  k.has("mates") ? -matesOf(scene, card).length : 0,
  k.has("yak") && yakMakers(scene, card).length > 0 ? 1 : 0,
  pointsWith(scene, card, k, half),
];

/** 그 앎으로 지금 놓을 카드(0·1번 손패). 가릴 수 없으면 null */
export function putWith(
  scene: YakScene,
  k: LastKnows,
  half: HalfSum = "own",
): 0 | 1 | null {
  const [a, b] = scene.hand.map((c) => keepOrder(scene, c, k, half));
  if (!a || !b) throw new Error("손패 두 장이 아니다");
  for (const [i, x] of a.entries()) {
    const d = x - (b[i] as number);
    if (d !== 0) return d > 0 ? 1 : 0;
  }
  return null;
}

/** 두 카드가 갈리는 칸(0 짝 수, 1 약, 2 점수 합). 가릴 수 없으면 null */
export function decidedBy(scene: YakScene): LastConcept | null {
  const [a, b] = scene.hand.map((c) => keepOrder(scene, c, LAST_FULL));
  const i = a?.findIndex((x, n) => x !== b?.[n]) ?? -1;
  return i < 0 ? null : (LAST_CONCEPTS[i] as LastConcept);
}

/** 문제 장면을 가르는 개념과, 그 개념만 모르면 고르는 꼴(다른 개념으로도 갈리거나 가를 수 없으면 null) */
export function lastSplitOf(
  scene: YakScene,
): { concept: LastConcept; half: HalfSum; put: 0 | 1 } | null {
  const put = putWith(scene, LAST_FULL);
  const concept = decidedBy(scene);
  if (put === null || concept === null) return null;
  const wrong = (half: HalfSum) =>
    putWith(scene, lastWithout(concept), half) === 1 - put;
  for (const half of ["own", "mate"] as const)
    if (wrong(half)) return { concept, half, put };
  return null;
}

/* ───────────────────────── 앞 단원과 갈리는 자리 ───────────────────────── */

/** 그 카드가 드는 약 가운데 아직 누군가 이룰 수 있는 것(「바닥에 둘 때」가 바닥에 두지 말라고 한 카드) */
export function liveYaksOf(scene: YakScene, card: string): YakId[] {
  const rest = [...unseenOf(scene), ...scene.hand, ...scene.floor];
  return YAKS.filter(
    ({ id }) =>
      YAK_CARDS[id].includes(card) &&
      scene.captured.some((pile) =>
        YAK_CARDS[id].every((c) => pile.includes(c) || rest.includes(c)),
      ),
  ).map((y) => y.id);
}

/**
 * 그 카드와 못 본 짝만으로는 모자라지만, 남은 다른 카드까지 먹으면 남이 이룰 수 있는 약. 내가 그 카드를 끝까지 쥐고 못 본 짝이
 * 하나면 둘 다 내 것이라 이 약도 막는다(점수 차이가 카드 점수만으로 설명되지 않는 까닭)
 */
export const partYaks = (
  scene: YakScene,
  card: string,
): { seat: number; yak: YakId }[] => {
  const mine = [card, ...matesOf(scene, card)];
  const rest = [...unseenOf(scene), ...scene.hand, ...scene.floor];
  return scene.captured.flatMap((pile, seat) => {
    if (seat === ME) return [];
    const now = newYaks(scene, seat, card);
    return YAKS.filter(
      ({ id }) =>
        !now.includes(id) &&
        YAK_CARDS[id].some((c) => mine.includes(c)) &&
        YAK_CARDS[id].every((c) => pile.includes(c) || rest.includes(c)),
    ).map(({ id }) => ({ seat, yak: id }));
  });
};

/** 놓을 카드만 살아 있는 약의 카드라 「바닥에 둘 때」에서 배운 것과 반대로 고르는 자리 */
export const againstFloorLesson = (scene: YakScene, put: 0 | 1): boolean =>
  liveYaksOf(scene, scene.hand[put] as string).length > 0 &&
  liveYaksOf(scene, scene.hand[1 - put] as string).length === 0;

/* ───────────────────────── 지름길 ───────────────────────── */

/** 이 장면의 수: 손패 두 장 가운데 지금 놓을 카드 */
export const lastMoves = (scene: YakScene): Move[] =>
  scene.hand.map((card) => ({ card }));

/** 보기가 둘뿐이라 카드 겉모습은 점수가 큰·작은 쪽, 짝 점수, 약 카드인지, 피인지까지 본다 */
export function lastShortcuts(): Shortcut<Move, YakScene>[] {
  const yakCard = (id: string) =>
    YAKS.some((y) => YAK_CARDS[y.id].includes(id));
  const byPoints = (sign: 1 | -1) => (shown: readonly Move[]) => {
    const top = Math.max(...shown.map((m) => sign * cardPoints(m.card)));
    return matching(shown, (m) => sign * cardPoints(m.card) === top);
  };
  const byMates = (shown: readonly Move[], scene?: YakScene) => {
    if (!scene) return shown.map((_, i) => i);
    const points = (m: Move) => sumPoints(matesOf(scene, m.card));
    const least = Math.min(...shown.map(points));
    return matching(shown, (m) => points(m) === least);
  };
  return [
    { name: "점수가 큰 카드를 놓는다", pick: byPoints(1) },
    { name: "점수가 작은 카드를 놓는다", pick: byPoints(-1) },
    { name: "짝 점수가 작은 쪽을 놓는다", pick: byMates },
    {
      name: "약 카드를 놓는다",
      pick: (shown) => matching(shown, (m) => yakCard(m.card)),
    },
    {
      name: "약 카드가 아닌 것을 놓는다",
      pick: (shown) => matching(shown, (m) => !yakCard(m.card)),
    },
    {
      name: "살아 있는 약의 카드를 남긴다",
      pick: (shown, scene) =>
        matching(
          shown,
          (m) => scene !== undefined && liveYaksOf(scene, m.card).length === 0,
        ),
    },
    {
      name: "그림 카드(피가 아닌 카드)를 놓는다",
      pick: (shown) =>
        matching(shown, (m) => !["pi", "ssangpi"].includes(cardKind(m.card))),
    },
  ];
}

/** 가져오는 카드는 없다(두 장 모두 바닥에 놓인다) */
export const lastShortcutHits = (
  problems: readonly ShortcutProblem<Move, YakScene>[],
) => sharedShortcutHits<Move, YakScene>(problems, lastShortcuts);

/**
 * 세 개념을 모두 모르는 풀이: 카드 점수가 큰 카드를 남긴다(같으면 고르지 못한다). 「both」 문제 가운데 짝만 세는 꼴이 틀리는
 * 문제에서는 짝만 세는 사람으로 본다. 내 카드만 세는 사람과 짝만 세는 사람을 한 사람으로 놓고 넷 모두 틀리게 할 수는 없어
 * (한쪽이 틀리면 다른 쪽은 맞는다), 두 꼴이 단원 내내 맞히는 몫은 지름길 둘(점수가 작은 카드를 놓는다·짝 점수가 작은 쪽을
 * 놓는다)로 따로 본다
 */
export const lastNaiveAllRight = (
  scene: YakScene,
  options: readonly Move[],
): boolean => {
  const put = putWith(scene, new Set(), lastSplitOf(scene)?.half);
  return put !== null && scene.hand[put] === options[0]?.card;
};
