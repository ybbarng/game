/*
 * 하트 입문 3 「스페이드 Q와 하트 깨기」의 선일 때 낼 수 있는 카드 문제(docs/60-curriculum-hearts.md 입문 3).
 * 문제마다 가르치는 개념 하나(`concept`)를 적고, 오답은 그 개념을 모르는 셈과 이름 붙은 틀린 생각에서만 나온다.
 * 정답은 엔진 `playableCards`로 정한다(`playQuiz`).
 */
import { isHeart, isPenaltyCard } from "@game/hearts-engine";
import type { Card } from "@game/mighty-engine";

import {
  cardNames,
  playableIn,
  playQuiz,
  type SceneQuiz,
  type TrickScene,
} from "./tutorial-tricks";

export type LeadConcept =
  /** 하트가 깨지기 전에는 선이 하트를 낼 수 없다 */
  | "closed"
  /** 하트가 깨진 뒤에는 낼 수 있다 */
  | "broken"
  /** 손에 하트밖에 없으면 예외로 낼 수 있다 */
  | "onlyHearts"
  /** 손에 ♠Q가 있으면 그 예외가 아니다 */
  | "heartsAndQueen"
  /** ♠Q가 나온 것은 하트가 깨진 것이 아니다 */
  | "queenNotBreak";

export interface LeadQuiz extends SceneQuiz {
  /** 이 문제가 가르치는 개념 하나 */
  concept: LeadConcept;
  /** 물음이 다시 알려 주는 앞 개념 */
  tells: readonly LeadConcept[];
  /** 그 개념을 모르는 셈 말고, 틀린 생각의 이름 → 그 생각이 고르는 카드 */
  wrongs: Readonly<Record<string, readonly Card[]>>;
}

/** 아는 개념 묶음으로 센, 선이 낼 수 있는 카드. 모두 알면 엔진과 같다 */
export function leadPlayableBy(
  { hand = [], heartsBroken, queenOut }: TrickScene,
  knows: (concept: LeadConcept) => boolean,
): Card[] {
  if (!knows("closed")) return hand;
  const open = heartsBroken
    ? knows("broken")
    : queenOut && !knows("queenNotBreak");
  if (open) return hand;
  const others = hand.filter((c) => !isHeart(c));
  if (others.length === 0) return knows("onlyHearts") ? hand : [];
  if (others.every(isPenaltyCard) && !knows("heartsAndQueen")) return hand;
  return others;
}

/** 내가 선인 장면: 앞 턴까지 나온 점수 카드만 알려 주고 하트가 깨졌는지는 말하지 않는다 */
function leadQuiz(
  concept: LeadConcept,
  scene: Omit<TrickScene, "leader" | "plays"> & { hand: Card[] },
  before: string,
  wrongs: LeadQuiz["wrongs"],
): LeadQuiz {
  const full: TrickScene = { ...scene, leader: 0, plays: [] };
  const label = (cards: readonly Card[]) =>
    cards.length === 0
      ? "낼 카드가 없어요"
      : cards.length === scene.hand.length
        ? `${cards.length}장 모두`
        : cardNames(cards);
  // 첫 문제가 가르친 것은 뒤 문제가 모두 다시 알려 준다(있고 없음이 답을 가리키지 않게)
  const tells: LeadConcept[] = concept === "closed" ? [] : ["closed"];
  const told =
    tells.length > 0 ? " 하트가 깨지기 전에는 하트로 시작할 수 없어요." : "";
  return {
    ...playQuiz(
      full,
      `내가 선이에요.${told} ${before} 낼 수 있는 카드는?`,
      [
        playableIn(full),
        leadPlayableBy(full, (c) => c !== concept),
        ...Object.values(wrongs),
      ].map((cards) => ({ label: label(cards), cards: [...cards] })),
    ),
    concept,
    tells,
    wrongs,
  };
}

const NO_PENALTY = "앞 턴까지 점수 카드는 한 장도 나오지 않았어요.";

/**
 * 선일 때 낼 수 있는 카드 다섯: 하트가 깨지기 전·깨진 뒤·손에 하트뿐일 때·하트와 ♠Q뿐일 때·♠Q만 나온 뒤.
 * 장면은 엔진으로 둔 판에서 골랐다(`tutorial-tricks.test.ts` `LEAD_ORIGINS`)
 */
export const LEAD_QUIZZES: readonly LeadQuiz[] = [
  leadQuiz("closed", { hand: ["D4", "D6", "H4", "HQ", "HA"] }, NO_PENALTY, {
    "선이 하트를 내서 깨야 한다": ["H4", "HQ", "HA"],
  }),
  leadQuiz(
    "broken",
    { hand: ["S4", "SQ", "H3", "H9"], heartsBroken: true },
    "앞 턴까지 점수 카드는 하트 두 장만 나왔어요.",
    { "하트가 깨지면 하트로 시작해야 한다": ["H3", "H9"] },
  ),
  leadQuiz(
    "onlyHearts",
    { hand: ["H4", "H7", "H8", "H10", "HK"] },
    NO_PENALTY,
    { "예외여도 가장 낮은 하트만 낸다": ["H4"] },
  ),
  leadQuiz(
    "heartsAndQueen",
    { hand: ["SQ", "H2", "H6", "H10", "HK"] },
    NO_PENALTY,
    { "13점짜리 ♠Q로는 시작할 수 없다": ["H2", "H6", "H10", "HK"] },
  ),
  leadQuiz(
    "queenNotBreak",
    { hand: ["D6", "DJ", "H5", "H6", "HK"], queenOut: true },
    "앞 턴까지 점수 카드는 스페이드 Q만 나왔어요.",
    { "점수 카드가 나오면 하트로 시작해야 한다": ["H5", "H6", "HK"] },
  ),
];
