/*
 * 민화투 「약 막기와 죽은 약」 단원(docs/60-curriculum-minhwatu.md 4절 ③, M7)의 장면·수·판정.
 *
 * - 장면(`YakScene`)은 셋이서 하는 첫 판에서 내가 선일 때 내 차례를 시작하는 모습이다: 내 손패, 바닥, 자리마다 먹은 패.
 *   내가 선이라 모두 손패 장수가 같고, 더미는 손패 장수 × 인원이다. 장면은 손으로 짓지 않고, 컴퓨터끼리 둬 본 판에서
 *   장면 고르기 도구(yak-select-suite.ts)가 골라 기록(yak-bench.json)에 남긴다.
 * - 약이 살았는지는 엔진 약 판정(`yaksOf`)으로 본다(`canMake`): 그 사람 먹은 패에, 약 카드 가운데 다른 사람이 먹지 않은
 *   카드를 모두 더했을 때 엔진이 그 약을 이뤘다고 보면 그 사람은 아직 그 약을 이룰 수 있다.
 * - 막을지는 컴퓨터 비교로 정한다(화투 공용 `hwatu/learn/strategy-select-suite.ts`). 판정 `pickWith`(아는 개념 묶음 → 고를 수)는
 *   사람이 쓰는 어림 셈이다. 모든 개념을 알면 컴퓨터 비교의 정답과 같은 수를 고르고, 그 개념 하나를 모르면 다른 보기를
 *   고르는 장면만 문제로 쓴다. 카드 점수는 엔진 `cardPoints`로 센다.
 */
import { cardOf, HWATU_DECK } from "@game/hwatu";
import {
  cardPoints,
  floorMatches,
  type MinhwatuRules,
  matchOnFloor,
  type PlayerCount,
  STANDARD_RULES,
  sumPoints,
  YAK_CARDS,
  type YakId,
  yakList,
  yaksOf,
} from "@game/minhwatu-engine";

import {
  CARD_KINDS,
  cardKind,
  clearGapOver,
  matching,
  problemKey,
  type Shortcut,
  type ShortcutProblem,
  screenOrder,
  shortcutHits as sharedShortcutHits,
  shortcutOk,
} from "@/hwatu/learn/strategy-pick";

/* ───────────────────────── 장면과 규칙 ───────────────────────── */

/** 셋이서 한 판, 기본 규칙(옵션 화면 처음 값). 약 막기·무엇을 먹을까 단원의 인원이다 */
export const YAK_RULES: MinhwatuRules = { ...STANDARD_RULES, rounds: 1 };
export const PLAYERS = YAK_RULES.players;
export const ME = 0;
/** 자리 이름(차례대로: 나 다음이 지우, 그다음 하준) */
export const SEAT_NAMES = ["나", "지우", "하준"] as const;

/** 내 차례를 시작할 때 내 자리에서 보이는 것(내가 선이라 모두 손패 장수가 같다) */
export interface YakScene {
  hand: string[];
  floor: string[];
  /** 자리마다 먹은 패(0 나, 1 지우, 2 하준, 넷이서면 3 서연). 줄 수가 인원이다 */
  captured: string[][];
}

/** 장면의 인원: 먹은 패 줄 수(「바닥에 둘 때」는 둘이서·넷이서 장면도 쓴다) */
export const playersOf = (scene: Pick<YakScene, "captured">): PlayerCount =>
  scene.captured.length as PlayerCount;
/** 장면의 규칙: 인원만 장면대로, 나머지는 기본 규칙 */
export const rulesOf = (scene: Pick<YakScene, "captured">): MinhwatuRules => ({
  ...YAK_RULES,
  players: playersOf(scene),
});

/** 남의 손패 장수와 더미 장수(내가 선이라 손패는 모두 같고, 더미는 손패 × 인원) */
export const countsOf = (scene: YakScene) => ({
  hand: scene.hand.length,
  deck: scene.hand.length * playersOf(scene),
});

/* ───────────────────────── 수 ───────────────────────── */

/** 내 차례의 수: 손패 한 장을 낸다. 바닥에 같은 달이 둘이면 먹을 바닥 카드도 고른다 */
export interface Move {
  card: string;
  target?: string;
}
export const sameMove = (a: Move, b: Move) =>
  a.card === b.card && a.target === b.target;

/** 낼 수 있는 수 모두(바닥에 같은 달이 둘일 때만 먹을 카드를 나눈다, 컴퓨터 `candidateActions`와 같다) */
export function movesOf(scene: YakScene): Move[] {
  return scene.hand.flatMap((card) => {
    const matches = floorMatches(scene.floor, card);
    return matches.length === 2
      ? matches.map((target) => ({ card, target }))
      : [{ card }];
  });
}

/** 그 수로 낸 카드가 먹는 카드(낸 카드 포함, 엔진 `matchOnFloor`). 바닥에 놓이면 빈 배열. 뒤집을 카드는 모르니 넣지 않는다 */
export function capturesOf(scene: YakScene, move: Move): string[] {
  const r = matchOnFloor(scene.floor, move.card, move.target);
  if (!r.ok) throw new Error(r.error);
  return r.took;
}

/** 내 자리에서 못 본 카드(남의 손패와 더미) */
export function unseenOf(scene: YakScene): string[] {
  const seen = new Set([
    ...scene.hand,
    ...scene.floor,
    ...scene.captured.flat(),
  ]);
  return HWATU_DECK.map((c) => c.id).filter((id) => !seen.has(id));
}

/**
 * 그 수로 먹을 바닥 카드를, 지금 먹지 않으면 남이 가져갈 수 있는가: 먹을 바닥 카드 가운데 같은 달 카드가 못 본 카드
 * (남의 손패나 더미)에 남은 것이 있다. 그 달 나머지가 모두 보이면(내 손패에 있거나 이미 먹혔으면) 다음 차례에도 나만 먹을 수 있다
 */
export function othersCanTake(scene: YakScene, move: Move): boolean {
  const unseen = unseenOf(scene);
  return capturesOf(scene, move)
    .filter((id) => id !== move.card)
    .some((id) => unseen.some((u) => cardOf(u).month === cardOf(id).month));
}

/* ───────────────────────── 약이 살았나 ───────────────────────── */

/** 이 단원 규칙에서 약(엔진 `yakList`): 이름표와 점수 */
export const YAKS = yakList(YAK_RULES);
export const yakValue = (yak: YakId): number => {
  const y = YAKS.find((x) => x.id === yak);
  if (!y) throw new Error(`기본 규칙에 없는 약: ${yak}`);
  return y.value;
};
/** 그 사람이 먹은 그 약 카드 장수 */
export const yakHave = (pile: readonly string[], yak: YakId) =>
  YAK_CARDS[yak].filter((id) => pile.includes(id)).length;

/**
 * `seat`이 아직 그 약을 이룰 수 있나: 그 사람 먹은 패에, 약 카드 가운데 다른 사람이 먹지 않은 카드를 모두 더해
 * 엔진 약 판정(`yaksOf`)이 그 약을 내는가. `knowsDead`가 없으면(죽은 약을 모르면) 다른 사람이 먹은 카드도 더한다
 */
export function canMake(
  captured: readonly (readonly string[])[],
  seat: number,
  yak: YakId,
  knowsDead: boolean,
): boolean {
  const others = knowsDead
    ? captured.flatMap((pile, s) => (s === seat ? [] : pile))
    : [];
  const free = YAK_CARDS[yak].filter((id) => !others.includes(id));
  return yaksOf([...(captured[seat] ?? []), ...free], YAK_RULES).some(
    (y) => y.id === yak,
  );
}

/** 그 약을 아직 이룰 수 있는 자리 모두 */
export const makersOf = (
  captured: readonly (readonly string[])[],
  yak: YakId,
  knowsDead: boolean,
): number[] =>
  captured.flatMap((_, seat) =>
    canMake(captured, seat, yak, knowsDead) ? [seat] : [],
  );

/** 약의 형편: 아무도 못 이룸(죽은 약) · 한 사람만 · 누구나 */
export type YakStatus =
  | { kind: "none" }
  | { kind: "only"; seat: number }
  | { kind: "anyone" };
export function statusOf(
  captured: readonly (readonly string[])[],
  yak: YakId,
  knowsDead: boolean,
): YakStatus {
  const seats = makersOf(captured, yak, knowsDead);
  if (seats.length === 0) return { kind: "none" };
  if (seats.length === captured.length) return { kind: "anyone" };
  if (seats.length === 1) return { kind: "only", seat: seats[0] as number };
  throw new Error(`약을 이룰 수 있는 사람이 ${seats.length}명`);
}

/* ───────────────────────── 개념과 판정 ───────────────────────── */

/**
 * 문제가 가르치는 개념과, 모르면 하는 셈
 * - block: 남이 혼자 모으는 약 카드를 먹으면 그 약을 막는다(모르면: 남이 모으는 약을 보지 않는다)
 * - dead: 약 카드를 다른 사람이 한 장이라도 먹으면 그 사람 말고는 그 약을 못 이룬다(모르면: 남이 먹은 약 카드를 보지 않고
 *   약이 모두 살아 있다고 본다. 이미 죽은 약을 막거나 쫓는다)
 */
export type YakConcept = "block" | "dead";
export const YAK_CONCEPTS: readonly YakConcept[] = ["block", "dead"];

export type Knows = ReadonlySet<YakConcept>;
export const FULL: Knows = new Set(YAK_CONCEPTS);
export const knowingWithout = (...missing: YakConcept[]): Knows =>
  new Set(YAK_CONCEPTS.filter((c) => !missing.includes(c)));

/**
 * 내 약 진행의 값: 이루면 약 점수 × 받는 사람 수, 덜 이뤘으면 그 값의 `OWN_SHARE` × (모은 몫)². 사람이 쓰는 어림이고,
 * 컴퓨터 중수(`greedyScorer`)는 약 점수 × 인원을 쓰는 등 값이 달라 같은 셈이 아니다
 */
const OWN_SHARE = 0.35;
function ownValue(have: number, yak: YakId, players: number): number {
  const worth = yakValue(yak) * (players - 1);
  const size = YAK_CARDS[yak].length;
  return have >= size ? worth : worth * OWN_SHARE * (have / size) ** 2;
}

/** 내가 그 카드들을 먹을 때 값: 카드 점수 + 내 약 진행 + (막기를 알면) 남이 혼자 모으는 약 막기 */
function gainOf(scene: YakScene, took: readonly string[], k: Knows): number {
  const dead = k.has("dead");
  let v = sumPoints(took);
  for (const { id } of YAKS) {
    const add = took.filter((c) => YAK_CARDS[id].includes(c)).length;
    if (add === 0) continue;
    const mine = yakHave(scene.captured[ME] ?? [], id);
    const n = playersOf(scene);
    if (canMake(scene.captured, ME, id, dead))
      v += ownValue(mine + add, id, n) - ownValue(mine, id, n);
    if (k.has("block")) {
      // 남이 모으는 약(그 사람이 아직 이룰 수 있다)을 막는 값: 약 점수 × 그 사람이 모은 몫
      let block = 0;
      for (let s = 0; s < playersOf(scene); s++) {
        if (s === ME) continue;
        const have = yakHave(scene.captured[s] ?? [], id);
        if (have > 0 && canMake(scene.captured, s, id, dead))
          block = Math.max(block, (yakValue(id) * have) / YAK_CARDS[id].length);
      }
      v += block;
    }
  }
  return v;
}

/** 그 앎으로 본 수의 값. 바닥에 놓으면 남이 먹을 수 있어 카드 점수의 반을 잃는다고 본다 */
export function valueWith(scene: YakScene, move: Move, k: Knows): number {
  const got = capturesOf(scene, move);
  if (got.length > 0) return gainOf(scene, got, k);
  return -cardPoints(move.card) / 2;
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

/** 판정의 가름 폭: 고른 수와 다음 수의 값 차이(같은 값에 가까우면 문제로 쓰지 않는다) */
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

/** 판정 가름 폭이 이보다 작으면 갈렸다고 보지 않는다(카드 점수 단위 5점의 반) */
export const PICK_MARGIN = 2.5;

/** 그 앎으로 정답(보기 0번)을 다른 보기보다 가름 폭 넘게 높게 보는가(같은 값이라 앞 보기를 고른 것은 넣지 않는다) */
export function picksAnswer(
  scene: YakScene,
  options: readonly Move[],
  k: Knows,
): boolean {
  const [first, ...rest] = options.map((m) => valueWith(scene, m, k));
  return (first ?? -Infinity) - Math.max(...rest) >= PICK_MARGIN;
}

/**
 * 그 문제를 실제로 가르는 개념: 그 개념 하나만 모르면 판정이 정답(보기 0번)을 가름 폭 넘게 고르지 못하는 개념 모두.
 * 문제는 이름 붙인 개념 하나로만 갈려야 한다(다른 개념만 모르는 판정은 정답을 넉넉히 고른다)
 */
export function splittingConcepts(
  scene: YakScene,
  options: readonly Move[],
): YakConcept[] {
  return YAK_CONCEPTS.filter(
    (c) => !picksAnswer(scene, options, knowingWithout(c)),
  );
}

/** 아무도 이룰 수 없는 약(죽은 약) 가운데 그 카드들이 드는 약 */
export const deadYaksIn = (
  scene: YakScene,
  cards: readonly string[],
): YakId[] =>
  yaksTouched(cards).filter(
    (y) => statusOf(scene.captured, y, true).kind === "none",
  );

/** 이 단원 문제가 묻는 약(그 수가 먹는 약 카드의 약) */
export const yaksTouched = (cards: readonly string[]): YakId[] =>
  YAKS.filter(({ id }) => cards.some((c) => YAK_CARDS[id].includes(c))).map(
    (y) => y.id,
  );

/* ───────────────────────── 컴퓨터 비교 기준 ───────────────────────── */

/**
 * 차이가 큰 장면: 정답 수와 다른 보기의 굴려 보기 평균 차이가 `MIN_GAP`점을 넘고, 그 차이의 표준오차의 3배를 넘는다
 * (화투 공용 `clearGapOver`). 민화투 카드 점수는 5점(띠 한 장)이 가장 작은 단위라 그만큼을 기준으로 둔다
 */
export const MIN_GAP = 5;
export const clearGap = (g: { diff: number; se: number }) =>
  clearGapOver(g, MIN_GAP);

/* ───────────────────────── 단원과 지름길 ───────────────────────── */

/** 이 단원 하나가 두 개념을 가르친다 */
export const LESSON_ID = "block";
export const LESSON_CONCEPTS: Record<string, readonly YakConcept[]> = {
  [LESSON_ID]: YAK_CONCEPTS,
};
export const lessonOf = (_c: YakConcept) => LESSON_ID;
/**
 * 정답 화면 자리를 정하는 씨앗(공용 `tutorial/answer-slots.ts`). 문제는 장면 고르기가 `answerSlotsWhere`로 정해 기록에 남기고,
 * 약 판정 퀴즈는 단원이 `answerSlots`로 정한다
 */
export const slotSeed = (lesson: string) => `minhwatu/${lesson}`;
export const QUIZ_SLOT_SEED = `minhwatu/${LESSON_ID}/status`;
export { problemKey, screenOrder, shortcutOk };

/**
 * 민화투 문제에 더하는 지름길: 개념 없이 그 보기로 먹는 바닥 카드의 겉모습만 보는 풀이.
 * 먹는 카드에 그 종류가 있는 보기를 고른다·피한다, 먹는 카드 점수가 가장 큰 보기를 고른다
 */
export function takenShortcuts(): Shortcut<Move, YakScene>[] {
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
  out.push({
    name: "먹는 카드 점수가 가장 큰 보기",
    pick: (shown, scene) => {
      const pts = shown.map((m) => sumPoints(taken(scene, m)));
      const top = Math.max(...pts);
      return matching(shown, (_m) => false).filter((i) => pts[i] === top);
    },
  });
  out.push(...yakCardShortcuts());
  return out;
}

/**
 * 약 카드를 가져오는(낸 카드나 먹는 바닥 카드에 약 카드가 있는) 보기를 고른다·피한다. 「약 카드를 먹으면 좋다」는 약 단원에서
 * 배운 것이라, 전략 단원 문제는 그 셈만으로 풀리지 않게 오답 보기에도 약 카드를 먹는 장면이 섞여야 한다(고스톱 「먹는 카드
 * 종류」 지름길과 같은 결). 약 막기와 「무엇을 먹을까」가 함께 쓴다
 */
export function yakCardShortcuts(): Shortcut<Move, YakScene>[] {
  const takesYak = (scene: YakScene | undefined, m: Move) => {
    if (!scene) throw new Error("먹는 카드를 보는 지름길에 장면이 없다");
    return capturesOf(scene, m).some((id) =>
      YAKS.some(({ id: y }) => YAK_CARDS[y].includes(id)),
    );
  };
  return [
    {
      name: "약 카드를 먹는 보기",
      pick: (shown, scene) => matching(shown, (m) => takesYak(scene, m)),
    },
    {
      name: "약 카드를 먹지 않는 보기",
      pick: (shown, scene) => matching(shown, (m) => !takesYak(scene, m)),
    },
  ];
}

/** 단원 문제에서 지름길마다 맞힌 수(낼 카드의 종류·카드·달, 먹는 카드의 종류·점수, 약 카드, 가져오는 카드) */
export const shortcutHits = (
  problems: readonly ShortcutProblem<Move, YakScene>[],
) => sharedShortcutHits(problems, takenShortcuts, capturesOf);

export { cardKind };
