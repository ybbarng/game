/*
 * 고스톱 「기본 전략」 문제(docs/60-curriculum-gostop.md 4절 ⑥, G7·G8·G9)의 수와 판정.
 *
 * - 장면은 「남은 패 세기·확률」과 같은 꼴(`CountScene`)이다: 맞고에서 내 차례를 시작할 때 내 자리에서 보이는 것.
 *   장면은 손으로 짓지 않고, 컴퓨터끼리 둬 본 판에서 이 단원이 묻는 판단이 나오는 장면을 장면 고르기 도구
 *   (strategy-select-suite.ts)가 골라 기록(strategy-bench.json)에 남긴다.
 * - 정답은 컴퓨터 비교(1절 정의)로 정한다: 후보 수마다 못 본 카드를 고정 씨앗으로 여러 번 채우고 판 끝까지
 *   모든 자리를 중수 방법으로 둬 본 평균(strategy-rollout-suite.ts). 그 셈과 차이 기준은 bench가 다시 재고,
 *   단위 시험은 기록이 기준을 넘는지와 기록이 기댄 소스 지문을 본다.
 * - 문제마다 가르치는 개념(`StrategyConcept`)을 적는다. 판정 `pickWith`(아는 개념 묶음 → 고를 수)는 사람이 쓰는
 *   어림 셈이다. 모든 개념을 알면 컴퓨터 비교의 정답과 같은 수를 고르고, 그 개념 하나를 모르면 다른 보기를 고르는
 *   장면만 문제로 쓴다(장면 고르기 도구가 같은 판정으로 고르고, 시험이 다시 본다).
 */
import {
  createGostopScenario,
  GUKJIN,
  MATGO_RULES,
  PIBAK_UNDER,
  piCountOf,
  scoreCaptured,
  step,
} from "@game/gostop-engine";
import {
  CHEONGDAN,
  CHODAN,
  cardOf,
  GODORI,
  HONGDAN,
  HWATU_DECK,
  monthOf,
} from "@game/hwatu";

import {
  CARD_KINDS,
  type CardKind,
  cardKind,
  clearGapOver,
  matching,
  problemKey,
  SE_TIMES,
  type Shortcut,
  screenOrder,
  shortcutHits as sharedShortcutHits,
  shortcutOk,
  shortcutsFor,
} from "@/hwatu/learn/strategy-pick";

import { DEFAULT_GUKJIN } from "../settings";

import { type CountScene, countDeal, ME } from "./count-quiz";

/* ───────────────────────── 수 ───────────────────────── */

/** 내 차례의 수: 손패 한 장을 낸다. 바닥에 같은 달이 둘이면 먹을 바닥 카드도 고른다 */
export interface Move {
  card: string;
  take?: string;
}

export const sameMove = (a: Move, b: Move) =>
  a.card === b.card && a.take === b.take;
export const moveKey = (m: Move) => (m.take ? `${m.card}>${m.take}` : m.card);

/** 엔진에 넣을 판(그림에 없는 카드는 남은 카드로 채운다. 낸 카드로 무엇을 먹는지만 보므로 채움은 상관없다) */
function probeState(scene: CountScene) {
  const deal = countDeal(scene);
  const base = createGostopScenario({
    rules: { ...MATGO_RULES, gukjin: DEFAULT_GUKJIN },
    hands: [[...scene.hand], deal.opp],
    floor: scene.floor,
    deck: deal.deck,
    captured: [[...scene.captured[0]], [...scene.captured[1]]],
  });
  const revealed = scene.revealed ?? [];
  return {
    ...base,
    shakes: [0, revealed.length > 0 ? 1 : 0],
    revealed: [[], [...revealed]],
  };
}

/** 낼 수 있는 수 모두(엔진이 고르라고 할 때만 먹을 카드를 나눈다) */
export function movesOf(scene: CountScene): Move[] {
  const s = probeState(scene);
  const out: Move[] = [];
  for (const card of scene.hand) {
    const r = step(s, ME, { type: "play", card });
    if (!r.ok) throw new Error(`낼 수 없는 카드: ${card} ${r.error}`);
    if (r.state.stage === "chooseHand")
      for (const take of r.state.pending?.options ?? [])
        out.push({ card, take });
    else out.push({ card });
  }
  return out;
}

/**
 * 그 수로 낸 카드가 먹는 카드(낸 카드 포함). 바닥에 둘 때는 빈 배열. 뒤집을 카드는 모르니 넣지 않는다:
 * 더미를 비운 판에 두어 뒤집기 없이 차례를 마치게 하고, 내 먹은 패에 새로 든 낸 카드의 달 카드를 본다
 */
export function capturesOf(scene: CountScene, move: Move): string[] {
  const s = { ...probeState(scene), deck: [] };
  const before = new Set(s.captured[ME]);
  let r = step(s, ME, { type: "play", card: move.card });
  if (!r.ok) throw new Error(r.error);
  if (r.state.stage === "chooseHand") {
    if (!move.take) throw new Error(`먹을 카드를 고르지 않았다: ${move.card}`);
    r = step(r.state, ME, { type: "choose", card: move.take });
    if (!r.ok) throw new Error(r.error);
  }
  const m = monthOf(move.card);
  return (r.state.captured[ME] ?? []).filter(
    (id) => !before.has(id) && monthOf(id) === m,
  );
}

/* ───────────────────────── 컴퓨터 비교 기준 ───────────────────────── */

/**
 * 차이가 큰 장면(docs/60-curriculum-gostop.md 1절): 정답 수와 다른 보기의 굴려 보기 평균 차이가 그 차이의
 * 표준오차의 `SE_TIMES`배를 넘고, `MIN_GAP`점을 넘는다(화투 공용 기준 `clearGapOver`). 단원 글도 같은 「넘게」로 쓴다
 */
export { SE_TIMES };
export const MIN_GAP = 0.5;
export const clearGap = (g: { diff: number; se: number }) =>
  clearGapOver(g, MIN_GAP);

/* ───────────────────────── 약과 박 ───────────────────────── */

export type SetName = "godori" | "hongdan" | "cheongdan" | "chodan";
export const SETS: Record<SetName, readonly string[]> = {
  godori: GODORI,
  hongdan: HONGDAN,
  cheongdan: CHEONGDAN,
  chodan: CHODAN,
};
export const SET_NAMES: readonly SetName[] = [
  "godori",
  "hongdan",
  "cheongdan",
  "chodan",
];
export const setOf = (id: string): SetName | undefined =>
  SET_NAMES.find((n) => SETS[n].includes(id));

/*
 * 피 장수는 엔진으로 센다(설정 기본값 「국진은 유리하게」).
 * - 피박을 가를 때(진 사람): `piCountOf`. 국진(9월 열끗)이 있으면 늘 피 두 장을 더한다.
 * - 피 점수를 셀 때(이긴 사람): `scoreCaptured(...).counts.pi`. 국진은 점수가 더 나는 쪽으로 센다.
 */
export const piForBak = (ids: readonly string[]) =>
  piCountOf(ids, DEFAULT_GUKJIN);
export const piForScore = (ids: readonly string[]) =>
  scoreCaptured(ids, DEFAULT_GUKJIN).counts.pi;
export const piScored = (ids: readonly string[]) =>
  scoreCaptured(ids, DEFAULT_GUKJIN).pi > 0;
export const gwangOf = (ids: readonly string[]) =>
  ids.filter((id) => cardOf(id).kind === "gwang").length;
const kindOf = (ids: readonly string[], kind: "animal" | "ribbon") =>
  ids.filter((id) => cardOf(id).kind === kind).length;

/** 국진(9월 열끗): 설정에 따라 피로도 센다(엔진 상수) */
export { GUKJIN };

/**
 * 피 점수가 나려면 보통 피를 몇 장 더 먹어야 하는지(이미 났으면 0). 엔진 점수 셈에 보통 피를 한 장씩 더해 본다.
 * 국진이 있으면 엔진이 피로 셀 때 점수가 더 나는 순간 피로 세므로, 국진 몫까지 들어간다
 */
export function piToScore(ids: readonly string[]): number {
  const extra = HWATU_DECK.filter(
    (c) => c.kind === "pi" && (c.piValue ?? 1) === 1 && !ids.includes(c.id),
  ).map((c) => c.id);
  for (let n = 0; n <= extra.length; n++)
    if (scoreCaptured([...ids, ...extra.slice(0, n)], DEFAULT_GUKJIN).pi > 0)
      return n;
  throw new Error("피 점수를 낼 수 없다");
}

/** 그 약을 이루는 카드 가운데 그 사람이 먹은 장수 */
export const setHave = (ids: readonly string[], set: SetName) =>
  SETS[set].filter((id) => ids.includes(id)).length;

/* ───────────────────────── 개념과 판정 ───────────────────────── */

/**
 * 문제가 가르치는 개념과, 모르면 하는 셈
 * 무엇을 먹을까(G7)
 * - finish: 내 약을 끝내는 카드는 그 약 점수만큼 귀하다(모르면: 약 카드도 낱장 값으로만 본다)
 * - block: 상대가 두 장 모은 약의 남은 카드를 먹으면 상대 약을 막는다(모르면: 상대가 모은 카드를 보지 않는다)
 * 바닥에 둘 때(G8)
 * - feed: 바닥에 둔 카드는 상대가 먹을 수 있다. 상대 약에 드는 카드·상대가 모으는 광은 내주지 않는다
 *   (모르면: 내게 덜 귀한 카드부터 둔다. 낱장 값은 내 먹은 패에 그 종류가 많을수록 크다)
 * 박 피하기(G9)
 * - pibak: 상대가 피 점수에 가까운데 내 피가 문턱 아래면 피가 더 귀하다(모르면: 박을 보지 않는다)
 * - gwangbak: 상대가 광 점수에 가까운데 내 광이 없으면 광이 더 귀하다(모르면: 박을 보지 않는다)
 *
 * 처음에 둔 두 개념 「쌍피는 피 두 장」·「그 달 나머지가 모두 보이면 바닥에 둬도 상대가 먹지 못한다」는 뺐다
 * (2026-12-09): 그때 판정으로 둬 본 3천 판(씨앗 50,000부터)의 내 차례 장면을 모두 셌을 때, 두 개념 모두 그 개념만
 * 모르는 판정이 다른 수를 고르는 장면이 하나도 없었다(docs/60 G7·G8 「없는 것」).
 */
export type StrategyConcept =
  | "finish"
  | "block"
  | "feed"
  | "pibak"
  | "gwangbak";

export const STRATEGY_CONCEPTS: readonly StrategyConcept[] = [
  "finish",
  "block",
  "feed",
  "pibak",
  "gwangbak",
];

export type Knows = ReadonlySet<StrategyConcept>;
export const FULL: Knows = new Set(STRATEGY_CONCEPTS);
export const knowingWithout = (...missing: StrategyConcept[]): Knows =>
  new Set(STRATEGY_CONCEPTS.filter((c) => !missing.includes(c)));

const scoreOf = (ids: readonly string[]) => scoreCaptured(ids, DEFAULT_GUKJIN);

/** 약 점수(고도리 5점, 단 3점)는 엔진 점수 셈으로 센다 */
export function setPoints(set: SetName): number {
  return scoreOf([...SETS[set]])[set];
}

/** 상대가 피 점수에 가깝다: 피 점수가 생기는 장수(10장)에서 이만큼 안쪽 */
export const PI_NEAR = 3;
/** 상대가 광 점수에 가깝다: 광 점수가 생기는 장수(3장)에서 하나 모자람 */
export const GWANG_NEAR = 1;

/** 피 점수·광 점수가 생기는 장수(엔진 점수 셈으로 찾는다) */
export function piScoreAt(): number {
  for (let n = 1; n <= 24; n++) {
    const ids = HWATU_DECK.filter(
      (c) => c.kind === "pi" && (c.piValue ?? 1) === 1,
    )
      .slice(0, n)
      .map((c) => c.id);
    if (scoreOf(ids).pi > 0) return n;
  }
  throw new Error("피 점수 장수를 찾지 못했다");
}
export function gwangScoreAt(): number {
  const plain = HWATU_DECK.filter(
    (c) => c.kind === "gwang" && c.special !== "rainGwang",
  ).map((c) => c.id);
  for (let n = 1; n <= plain.length; n++)
    if (scoreOf(plain.slice(0, n)).gwang > 0) return n;
  throw new Error("광 점수 장수를 찾지 못했다");
}

/** 판의 형편: 상대가 피·광 점수에 가까운지, 내가 문턱 아래인지 */
export function dangerOf(scene: CountScene) {
  const [mine, theirs] = scene.captured;
  return {
    piThreat: piToScore(theirs) <= PI_NEAR && piForBak(mine) < PIBAK_UNDER,
    gwangThreat:
      gwangOf(theirs) >= gwangScoreAt() - GWANG_NEAR && gwangOf(mine) === 0,
  };
}

/**
 * 카드 낱장 값: 내 먹은 패에 그 종류가 많을수록(점수가 가까울수록) 귀하다. 사람이 흔히 쓰는 어림으로
 * 광 > 열끗·띠 > 피, 쌍피는 피 두 장
 */
function plainValue(id: string, mine: readonly string[]): number {
  const c = cardOf(id);
  if (c.kind === "gwang") return 1 + (gwangOf(mine) >= 2 ? 0.5 : 0);
  if (c.kind === "animal" || c.kind === "ribbon") {
    const have = kindOf(mine, c.kind);
    return 0.4 + (have >= 4 ? 0.6 : have >= 3 ? 0.3 : 0);
  }
  return (0.25 + (piForBak(mine) >= 7 ? 0.15 : 0)) * (c.piValue ?? 1);
}

/** 내가 그 카드들을 먹을 때 값 */
function gainOf(scene: CountScene, cards: readonly string[], k: Knows) {
  const [mine, theirs] = scene.captured;
  const danger = dangerOf(scene);
  let v = cards.reduce((n, id) => n + plainValue(id, mine), 0);
  for (const set of SET_NAMES) {
    const got = cards.filter((id) => SETS[set].includes(id));
    if (got.length === 0) continue;
    // 내 약 끝내기: 먹고 나면 그 약 카드가 모두 내 것
    if (k.has("finish") && setHave(mine, set) + got.length === SETS[set].length)
      v += setPoints(set);
    // 상대 약 막기: 상대가 하나만 빼고 다 모았고(나는 하나도 없다) 남은 하나를 내가 먹는다
    if (
      k.has("block") &&
      setHave(theirs, set) === SETS[set].length - 1 &&
      setHave(mine, set) === 0
    )
      v += setPoints(set);
  }
  if (k.has("pibak") && danger.piThreat) {
    const before = piForBak(mine);
    const after = piForBak([...mine, ...cards]);
    v += Math.min(after, PIBAK_UNDER) - before;
  }
  if (k.has("gwangbak") && danger.gwangThreat && gwangOf(cards) > 0) v += 2;
  return v;
}

/** 그 카드를 바닥에 둘 때 잃는 값 */
function lossOf(scene: CountScene, id: string, k: Knows): number {
  let loss = plainValue(id, scene.captured[0]);
  if (k.has("feed")) {
    const theirs = scene.captured[1];
    const set = setOf(id);
    // 상대가 그 약 카드를 모으고 있고(내가 하나도 없다) 이 카드가 들면 상대에게 그만큼 귀하다
    if (set && setHave(scene.captured[0], set) === 0)
      loss += (setPoints(set) * setHave(theirs, set)) / (SETS[set].length - 1);
    if (cardOf(id).kind === "gwang")
      loss += gwangOf(theirs) >= gwangScoreAt() - GWANG_NEAR ? 2 : 0.5;
  }
  return loss;
}

/** 그 앎으로 본 수의 값 */
export function valueWith(scene: CountScene, move: Move, k: Knows): number {
  const got = capturesOf(scene, move);
  if (got.length > 0) return gainOf(scene, got, k);
  return -lossOf(scene, move.card, k);
}

/** 판정: 보기 가운데 그 앎으로 가장 값이 큰 수(같으면 앞 보기). 단원 정답과 시험이 함께 쓴다 */
export function pickWith(
  scene: CountScene,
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
  scene: CountScene,
  options: readonly Move[],
  k: Knows,
): number {
  const values = options
    .map((m) => valueWith(scene, m, k))
    .sort((a, b) => b - a);
  return (values[0] ?? 0) - (values[1] ?? -Infinity);
}

/**
 * 그 문제를 실제로 가르는 개념: 그 개념 하나만 모르면 판정이 정답(보기 0번)이 아닌 보기를 고르는 개념 모두.
 * 문제는 이름 붙인 개념 하나로만 갈려야 한다(다른 개념만 모르는 판정은 정답을 고른다)
 */
export function splittingConcepts(
  scene: CountScene,
  options: readonly Move[],
): StrategyConcept[] {
  return STRATEGY_CONCEPTS.filter(
    (c) => pickWith(scene, options, knowingWithout(c)) !== 0,
  );
}

/* ───────────────────────── 단원과 화면 보기 차례 ───────────────────────── */

/** 단원마다 가르치는 개념(단원 차례) */
export const LESSON_CONCEPTS: Record<string, readonly StrategyConcept[]> = {
  "strategy-eat": ["finish", "block"],
  "strategy-floor": ["feed"],
  "strategy-bak": ["pibak", "gwangbak"],
};
export const lessonOf = (c: StrategyConcept): string => {
  const id = Object.keys(LESSON_CONCEPTS).find((l) =>
    LESSON_CONCEPTS[l]?.includes(c),
  );
  if (!id) throw new Error(`단원 없는 개념: ${c}`);
  return id;
};

/** 그 개념을 가르치는 단원의 개념을 모두 모르는 판정(박 피하기는 피박·광박 둘 다 모름)이 정답(보기 0번)을 고르는가 */
export const naiveAllRight = (
  scene: CountScene,
  options: readonly Move[],
  concept: StrategyConcept,
) =>
  pickWith(
    scene,
    options,
    knowingWithout(...(LESSON_CONCEPTS[lessonOf(concept)] ?? [])),
  ) === 0;

/** 단원의 정답 화면 자리를 정하는 씨앗(장면 고르기가 공용 `answerSlotsWhere`로 정해 기록에 남긴다) */
export const slotSeed = (lesson: string) => `gostop/${lesson}`;

/*
 * 화면 보기 차례(정답을 기록에 남긴 자리에)와 지름길 풀이(낼 카드의 종류를 고른다·피한다, 같은 카드를 피한다)는
 * 화투 공용 셈(`hwatu/learn/strategy-pick.ts`)을 쓴다. 고스톱 단원은 낼 카드만 보는 지름길을 쓴다
 */
export {
  CARD_KINDS,
  type CardKind,
  cardKind,
  problemKey,
  screenOrder,
  shortcutOk,
  shortcutsFor,
};
/**
 * 고스톱 문제에 더하는 지름길: 개념 없이 그 보기로 먹는 바닥 카드의 종류만 보는 풀이(먹는 카드에 그 종류가 있는 보기를
 * 고른다·피한다, 민화투 `takenShortcuts`와 같은 꼴). 장면이 없는 문제(지름길 셈 시험의 손으로 쓴 보기)는 고를 것이 없어
 * 모든 보기 가운데 아무거나로 센다
 */
export function takenShortcuts(): Shortcut<Move, CountScene>[] {
  const taken = (scene: CountScene | undefined, m: Move) =>
    scene ? capturesOf(scene, m).filter((id) => id !== m.card) : [];
  return CARD_KINDS.flatMap((k) => {
    const has = (scene: CountScene | undefined, m: Move) =>
      taken(scene, m).some((id) => cardKind(id) === k);
    return [
      {
        name: `먹는 카드 고른다 ${k}`,
        pick: (shown: readonly Move[], scene?: CountScene) =>
          scene
            ? matching(shown, (m) => has(scene, m))
            : shown.map((_, i) => i),
      },
      {
        name: `먹는 카드 피한다 ${k}`,
        pick: (shown: readonly Move[], scene?: CountScene) =>
          scene
            ? matching(shown, (m) => !has(scene, m))
            : shown.map((_, i) => i),
      },
    ];
  })
    .concat(yakTakeShortcuts())
    .concat(yakDropShortcuts());
}

/**
 * 약 카드를 가져오는(낸 카드나 먹는 바닥 카드에 약 카드가 있는) 보기를 고른다·피한다. 「약 카드를 먹으면 좋다」는 약 단원에서
 * 배운 겉모습이라 그것만으로 풀리는지 본다(민화투 `yakCardShortcuts`와 같은 꼴, 2026-12-12 HQ 둘째 리뷰). 장면이 없으면 모든
 * 보기 가운데 아무거나로 센다
 */
export function yakTakeShortcuts(): Shortcut<Move, CountScene>[] {
  const takesYak = (scene: CountScene, m: Move) =>
    capturesOf(scene, m).some((id) => setOf(id) !== undefined);
  return [
    {
      name: "약 카드를 먹는 보기",
      pick: (shown: readonly Move[], scene?: CountScene) =>
        scene
          ? matching(shown, (m) => takesYak(scene, m))
          : shown.map((_, i) => i),
    },
    {
      name: "약 카드를 먹지 않는 보기",
      pick: (shown: readonly Move[], scene?: CountScene) =>
        scene
          ? matching(shown, (m) => !takesYak(scene, m))
          : shown.map((_, i) => i),
    },
  ];
}

/**
 * 약 카드를 바닥에 두는(두지 않는) 보기를 고르는 풀이. 「바닥에 둘 때」(내주지 않기)의 정답은 약 카드를 두지 않는 수가 많고,
 * 복기 「나쁜 수 찾기」의 정답은 약 카드를 두는 수라, 이 겉모습만으로 풀리는지 본다(민화투 복기 지름길과 같은 꼴, 2026-12-12
 * HQ 리뷰). 장면이 없으면 모든 보기 가운데 아무거나로 센다
 */
export function yakDropShortcuts(): Shortcut<Move, CountScene>[] {
  const dropsYak = (scene: CountScene, m: Move) =>
    capturesOf(scene, m).length === 0 && setOf(m.card) !== undefined;
  return [
    {
      name: "약 카드를 바닥에 두는 보기",
      pick: (shown: readonly Move[], scene?: CountScene) =>
        scene
          ? matching(shown, (m) => dropsYak(scene, m))
          : shown.map((_, i) => i),
    },
    {
      name: "약 카드를 바닥에 두지 않는 보기",
      pick: (shown: readonly Move[], scene?: CountScene) =>
        scene
          ? matching(shown, (m) => !dropsYak(scene, m))
          : shown.map((_, i) => i),
    },
  ];
}

/** 단원 문제에서 지름길마다 맞힌 수(낼 카드의 종류·카드·달, 먹는 카드의 종류, 가져오는 카드) */
export const shortcutHits = (
  problems: readonly {
    options: readonly Move[];
    at: number;
    scene?: CountScene;
  }[],
) => sharedShortcutHits<Move, CountScene>(problems, takenShortcuts, capturesOf);
