/*
 * 민화투 고급 판단 「마지막 두 장」 단원(docs/60-curriculum-minhwatu.md M14)의 장면과 판정.
 *
 * - 장면은 `YakScene` 꼴이지만 차례가 다르다: 내가 판에서 **맨 나중에** 내는 자리이고, 내 손패는 두 장, 남은 저마다 한 장이다.
 *   더미는 앞으로 낼 카드 수(내 두 장 + 남의 한 장씩)만큼 남아 있다. 그래서 `yak-quiz.ts`의 `countsOf`는 쓰지 않는다.
 * - 두 장 모두 바닥에 짝이 없고 달이 다르다. 하나는 지금 바닥에 놓고, 하나는 판의 마지막 손패로 남긴다.
 * - 판정(단원이 가르치는 차례): 못 본 짝이 적은 카드를 남긴다 → 같으면 짝과 함께 누군가의 약이 되는 카드를 남긴다 → 어느 쪽도
 *   약이 아니면 카드와 못 본 짝의 점수 합이 큰 카드를 남긴다. 두 쪽 모두 약이면 약으로 주고받을 점수까지 더해 견주고, 셋이
 *   칠 때 한쪽만 내 약이면 내 약 쪽을 남긴다. 정답은 이 판정이 아니라 엔진으로 모든 경우를 둬 정한다(last-select-suite.ts).
 *   이 판정·긴 셈·엔진 정답이 모두 같은 장면만 문제로 쓴다.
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

import { feedTarget, keepYaks } from "./strategy-quiz";
import {
  ME,
  type Move,
  playersOf,
  rulesOf,
  unseenOf,
  YAKS,
  type YakScene,
  yakHave,
  yakValue,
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

/**
 * 그 카드를 쥐는 값: 카드와 못 본 짝의 점수 합 + 내가 이루는 약으로 받을 점수(약 점수 × 다른 사람 수) + 남이 이루지 못해 내지
 * 않을 점수(남이 여럿이면 가장 큰 한 사람 몫. 놓은 카드는 한 사람만 먹는다)
 */
export function keepWorth(scene: YakScene, card: string): number {
  const yakSum = (seat: number) =>
    newYaks(scene, seat, card).reduce((n, y) => n + yakValue(y), 0);
  const others = scene.captured.flatMap((_, s) =>
    s === ME ? [] : [yakSum(s)],
  );
  return (
    pairPoints(scene, card) +
    yakSum(ME) * (playersOf(scene) - 1) +
    Math.max(...others)
  );
}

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

/** 두 카드의 값을 견줘 지금 놓을 카드(값이 큰 쪽을 남긴다). 같으면 null */
function putSmaller(
  scene: YakScene,
  worth: (card: string) => number,
): 0 | 1 | null {
  const [a, b] = scene.hand.map(worth);
  if (a === undefined || b === undefined)
    throw new Error("손패 두 장이 아니다");
  return a === b ? null : a > b ? 1 : 0;
}

/** 두 카드 모두 짝과 함께 누군가의 약이 되는가 */
export const bothYak = (scene: YakScene): boolean =>
  scene.hand.every((c) => yakMakers(scene, c).length > 0);

/** 그 카드가 짝과 함께 내 약이 되는가 */
const isMine = (scene: YakScene, card: string) =>
  yakMakers(scene, card).some((m) => m.seat === ME);

/** 두 카드가 모두 약일 때: 셋이 칠 때 한쪽만 내 약이면 내 약 쪽을, 아니면 약 점수까지 더해 큰 쪽을 남긴다 */
const putOfYaks = (scene: YakScene): 0 | 1 | null =>
  (playersOf(scene) > 2
    ? putSmaller(scene, (c) => (isMine(scene, c) ? 1 : 0))
    : null) ?? putSmaller(scene, (c) => keepWorth(scene, c));

/** 그 앎으로 지금 놓을 카드(0·1번 손패). 가릴 수 없으면 null */
export function putWith(
  scene: YakScene,
  k: LastKnows,
  half: HalfSum = "own",
): 0 | 1 | null {
  if (k.has("mates")) {
    const put = putSmaller(scene, (c) => -matesOf(scene, c).length);
    if (put !== null) return put;
  }
  if (k.has("yak")) {
    if (bothYak(scene)) return putOfYaks(scene);
    const put = putSmaller(scene, (c) => yakMakers(scene, c).length);
    if (put !== null) return put;
  }
  return putSmaller(scene, (c) => pointsWith(scene, c, k, half));
}

/** 두 카드가 갈리는 칸(짝 수, 약, 점수 합). 가릴 수 없거나, 짝 수가 같고 두 카드가 모두 약이면 null */
export function decidedBy(scene: YakScene): LastConcept | null {
  const [a, b] = scene.hand as [string, string];
  if (matesOf(scene, a).length !== matesOf(scene, b).length) return "mates";
  if (bothYak(scene)) return null;
  if (yakMakers(scene, a).length + yakMakers(scene, b).length > 0) return "yak";
  return pairPoints(scene, a) === pairPoints(scene, b) ? null : "both";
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

/** 그 카드가 드는 약 가운데 아직 누군가 이룰 수 있는 것(아무도 먹지 않은 약도 든다) */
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

/** 그 카드가 내가 혼자 모으는 약의 카드인가(약 카드를 먹은 사람이 나뿐이고 아직 이룰 수 있다) */
const mineAlone = (scene: YakScene, card: string) =>
  keepYaks(scene, card, true).some(
    (id) => yakHave(scene.captured[ME] ?? [], id) > 0,
  );

/**
 * 「바닥에 둘 때」에서 배운 것과 반대로 고르는 자리: 놓을 카드는 남이 혼자 모으는 약의 카드이고, 남길 카드는 누가 혼자 모으는
 * 약의 카드도 아니다. 아무도 먹지 않은 약은 세지 않는다(그 단원이 바닥에 두지 말라고 한 것은 혼자 모으는 약의 카드다)
 */
export function againstFloorLesson(scene: YakScene, put: 0 | 1): boolean {
  const [out, held] = [scene.hand[put], scene.hand[1 - put]] as [
    string,
    string,
  ];
  return (
    feedTarget(scene, out, true) !== null &&
    feedTarget(scene, held, true) === null &&
    !mineAlone(scene, held)
  );
}

/* ───────────────────────── 지름길 ───────────────────────── */

/** 이 장면의 수: 손패 두 장 가운데 지금 놓을 카드 */
export const lastMoves = (scene: YakScene): Move[] =>
  scene.hand.map((card) => ({ card }));

/** 약 문제에서 늘 맞는 지름길(`lastShortcutHits`) */
const BIG_SUM = "카드와 짝의 점수 합이 큰 쪽을 놓는다";

/**
 * 보기가 둘뿐이라 카드 겉모습은 점수가 큰·작은 쪽, 짝 점수, 약 카드인지, 피인지까지 본다. 점수를 보는 요령은 뒤집은 것도
 * 센다(배운 요령을 거꾸로 눌러 보는 풀이)
 */
export function lastShortcuts(): Shortcut<Move, YakScene>[] {
  const yakCard = (id: string) =>
    YAKS.some((y) => YAK_CARDS[y.id].includes(id));
  const byPoints = (sign: 1 | -1) => (shown: readonly Move[]) => {
    const top = Math.max(...shown.map((m) => sign * cardPoints(m.card)));
    return matching(shown, (m) => sign * cardPoints(m.card) === top);
  };
  const byScene =
    (sign: 1 | -1, points: (scene: YakScene, card: string) => number) =>
    (shown: readonly Move[], scene?: YakScene) => {
      if (!scene) return shown.map((_, i) => i);
      const top = Math.max(...shown.map((m) => sign * points(scene, m.card)));
      return matching(shown, (m) => sign * points(scene, m.card) === top);
    };
  const matePoints = (scene: YakScene, card: string) =>
    sumPoints(matesOf(scene, card));
  return [
    { name: "점수가 큰 카드를 놓는다", pick: byPoints(1) },
    { name: "점수가 작은 카드를 놓는다", pick: byPoints(-1) },
    { name: "짝 점수가 작은 쪽을 놓는다", pick: byScene(-1, matePoints) },
    { name: "짝 점수가 큰 쪽을 놓는다", pick: byScene(1, matePoints) },
    { name: BIG_SUM, pick: byScene(1, pairPoints) },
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

/**
 * 가져오는 카드는 없다(두 장 모두 바닥에 놓인다). 약 문제만 모은 묶음에서는 「합이 큰 쪽을 놓는다」를 빼고 센다: 약 문제는 약을
 * 모르면(점수 합이 큰 쪽을 남기면) 틀리는 자리라, 정답이 언제나 합이 큰 쪽이다. 단원 전체에서는 다른 것과 똑같이 센다
 */
export function lastShortcutHits(
  problems: readonly ShortcutProblem<Move, YakScene>[],
) {
  const hits = sharedShortcutHits<Move, YakScene>(problems, lastShortcuts);
  if (problems.every((p) => p.scene && decidedBy(p.scene) === "yak"))
    hits.delete(BIG_SUM);
  return hits;
}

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
