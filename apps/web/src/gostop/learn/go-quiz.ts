/*
 * 고스톱 「고 할까 스톱할까」 문제(docs/60-curriculum-gostop.md 4절 ⑦, G13)의 장면과 판정.
 *
 * - 장면은 맞고에서 내 점수가 기준에 닿아 고·스톱을 골라야 할 때 내 자리에서 보이는 것(`GoScene`)이다. 손으로 짓지 않고,
 *   컴퓨터 중수 둘이 둔 판에서 장면 고르기 도구(go-select-suite.ts)가 골라 기록(go-bench.json)에 남긴다.
 * - 정답은 컴퓨터 비교(1절 정의)다. 스톱하면 지금 정산이 바로 정해지니 엔진 정산으로 세고(못 본 카드와 상관없어 표준오차 0),
 *   고는 못 본 카드를 고르게 채운 판에서 모두를 중수처럼 판 끝까지 둬 본 평균이다(1절 「두 추정값 견주기」).
 * - 문제마다 가르치는 개념(`GoConcept`)을 적는다. 판정 `goWith`(아는 개념 묶음 → 고·스톱)는 사람이 쓰는 어림이다. 모든 개념을
 *   알면 컴퓨터 비교의 정답을 고르고, 그 개념 하나만 모르면 다른 쪽을 고르는 장면만 문제로 쓴다.
 * - 판정의 차례: ① 남은 차례 ② 상대 점수. 하나라도 스톱을 가리키면 스톱, 아니면 고.
 *   - turns(남은 차례): 고를 부르면 점수를 더 내야 다시 스톱할 수 있다. 내 손패가 한 장이라도 남았으면 낼 기회가 있다.
 *     모르면: 손패가 셋보다 적으면 고를 부르지 않는다(컴퓨터 중수와 같은 버릇). 이 개념을 모르는 풀이만 스톱 쪽으로 기운다.
 *     그래서 이 개념의 문제는 정답이 모두 고다.
 *   - threat(상대 점수): 상대가 기준 점수에 가까우면 고를 부른 뒤 상대가 먼저 나서 고박을 쓸 수 있다. 모르면 상대 점수를 보지 않는다.
 *   상대 점수의 문제는 정답이 모두 스톱이다. 개념 하나를 모르면 판정이 한쪽으로만 기울기 때문이다(go-select-suite.ts 머리 주석).
 * - 「지금 스톱하면 상대가 박을 쓰니 스톱」은 개념에서 뺐다(2026-12-12 HQ 리뷰 뒤 다시 잼). 굴려 보기 기록(`agreement.byRule.bak`)
 *   에서 그런 장면은 고가 뚜렷하게 나은 곳이 스톱이 나은 곳보다 훨씬 많아, 규칙으로 가르치면 틀린 것을 가르친다. 설명 쪽에서
 *   그 숫자와 함께 단서로만 말한다.
 */
import {
  type Bak,
  createGostopScenario,
  type GostopState,
  goThreshold,
  MATGO_RULES,
  scoreCaptured,
  settlementFor,
} from "@game/gostop-engine";
import { HWATU_DECK } from "@game/hwatu";

import { DEFAULT_GUKJIN } from "../settings";

/* ───────────────────────── 장면 ───────────────────────── */

export const ME = 0;
export const OPP = 1;

export const GO_RULES = { ...MATGO_RULES, gukjin: DEFAULT_GUKJIN };

/** 맞고에서 내 점수가 기준에 닿아 고·스톱을 고를 때 내 자리에서 보이는 것 */
export interface GoScene {
  /** 내 손패(이번 차례에 낸 뒤) */
  hand: string[];
  floor: string[];
  /** 나·상대의 먹은 패 */
  captured: [string[], string[]];
  /** 상대 손패 장수 */
  oppHand: number;
  /** 내가 이 판에서 앞서 부른 고 수 */
  goCount: number;
  /** 내가 마지막으로 고를 부를 때의 점수(고가 없으면 0) */
  lastGoScore: number;
}

/** 더미 장수: 맞고에서 흔들기·폭탄이 없으면 두 사람 손패 장수의 합이다(처음 10·10·바닥 8·더미 20, 한 차례에 더미 한 장) */
export const deckOf = (scene: GoScene) => scene.hand.length + scene.oppHand;

const ALL_IDS = HWATU_DECK.map((c) => c.id);

/** 내 자리에서 보이는 카드 */
export const visibleOf = (scene: GoScene) => [
  ...scene.hand,
  ...scene.floor,
  ...scene.captured[ME],
  ...scene.captured[OPP],
];

/** 내 자리에서 못 본 카드(상대 손패와 더미에 있다) */
export function unseenOf(scene: GoScene): string[] {
  const seen = new Set(visibleOf(scene));
  return ALL_IDS.filter((id) => !seen.has(id));
}

/** 그 사람의 먹은 패 점수(기본 설정 「국진은 유리하게」) */
export const scoreOf = (cards: readonly string[]) =>
  scoreCaptured(cards, DEFAULT_GUKJIN).total;

/** 고·스톱을 묻는 점수(맞고 7점, 엔진) */
export const threshold = () => goThreshold(GO_RULES);

/**
 * 장면을 엔진 상태로: 못 본 카드 `unseen`(차례대로 상대 손패, 나머지 더미)을 채우고, 내가 고·스톱을 고를 차례로 둔다
 */
export function goState(
  scene: GoScene,
  unseen: readonly string[],
): GostopState {
  const opp = unseen.slice(0, scene.oppHand);
  const deck = unseen.slice(scene.oppHand);
  if (deck.length !== deckOf(scene))
    throw new Error("못 본 카드 장수가 상대 손패·더미와 맞지 않는다");
  const base = createGostopScenario({
    rules: GO_RULES,
    hands: [[...scene.hand], opp],
    floor: scene.floor,
    deck,
    captured: [[...scene.captured[ME]], [...scene.captured[OPP]]],
    goCount: [scene.goCount, 0],
  });
  return {
    ...base,
    stage: "goStop",
    turn: ME,
    lastGoScore: [scene.lastGoScore, 0],
    lastGoSeat: scene.goCount > 0 ? ME : null,
    goOrder: [scene.goCount > 0 ? 1 : 0, 0],
  };
}

/** 지금 스톱하면 받는 정산(못 본 카드와 상관없다: 정산은 먹은 패·고 수만 본다) */
export const stopSettlement = (scene: GoScene) =>
  settlementFor(goState(scene, unseenOf(scene)), ME);

/** 지금 스톱하면 상대가 쓰는 박(피박·광박·멍박. 상대는 고를 부르지 않았으니 고박은 없다) */
export function stopBaks(scene: GoScene): Bak[] {
  return [...(stopSettlement(scene).baks[OPP] ?? [])];
}

/* ───────────────────────── 개념과 판정 ───────────────────────── */

export type GoMove = "go" | "stop";
export const GO_MOVES: readonly GoMove[] = ["go", "stop"];

export type GoConcept = "turns" | "threat";
export const GO_CONCEPTS: readonly GoConcept[] = ["turns", "threat"];

export type Knows = ReadonlySet<GoConcept>;
export const FULL: Knows = new Set(GO_CONCEPTS);
export const knowingWithout = (...missing: GoConcept[]): Knows =>
  new Set(GO_CONCEPTS.filter((c) => !missing.includes(c)));
export const NONE: Knows = knowingWithout(...GO_CONCEPTS);

/** 남은 차례를 모르는 풀이: 손패가 이보다 적으면 고를 부르지 않는다(컴퓨터 중수 `sensibleGo`의 손패 기준과 같다) */
export const CAUTIOUS_HAND = 3;
/**
 * 상대가 기준 점수까지 이 점수 이하만 남았으면 「가깝다」(맞고 7점에서 상대 3점부터). 컴퓨터 중수(`sensibleGo`)는 상대 4점부터
 * 스톱해 1점 다르다. 굴려 보기 기록(go-bench.json `agreement.byOpp`)에서 손패가 있고 박이 없는 장면 가운데 상대 3점인 장면은
 * 스톱이 뚜렷하게 나은 곳이 고가 나은 곳보다 많아(시험이 본다) 3점부터 가깝다고 본다
 */
export const GO_NEAR = 4;

/** 상대 점수가 기준 점수에 가깝다 */
export const oppNear = (scene: GoScene) =>
  scoreOf(scene.captured[OPP]) >= threshold() - GO_NEAR;

/** 판정: 그 앎으로 고를지 스톱할지. 단원 정답과 시험이 함께 쓴다 */
export function goWith(scene: GoScene, k: Knows): GoMove {
  const hand = scene.hand.length;
  if (k.has("turns") ? hand === 0 : hand < CAUTIOUS_HAND) return "stop";
  if (k.has("threat") && oppNear(scene)) return "stop";
  return "go";
}

/** 그 장면을 실제로 가르는 개념: 그 개념 하나만 모르면 판정이 모든 개념을 아는 판정과 다른 쪽을 고르는 개념 모두 */
export const goSplitting = (scene: GoScene): GoConcept[] =>
  GO_CONCEPTS.filter(
    (c) => goWith(scene, knowingWithout(c)) !== goWith(scene, FULL),
  );

/* ───────────────────────── 보기 ───────────────────────── */

export const GO_LABEL: Record<GoMove, string> = { go: "고", stop: "스톱" };
/** 보기 글(원래 차례: 고, 스톱. 화면 차례는 배우기 틀이 정한다) */
export const GO_OPTIONS = GO_MOVES.map((m) => GO_LABEL[m]);
