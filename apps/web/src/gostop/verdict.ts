import type { Verdict } from "@/game/kit";

/*
 * 고스톱 다시 보기 해설의 평가 경계. 해설(kit.ts `explainGostop`)과 배우기 「복기」 단원 글(learn/review-lessons.ts)이 함께 쓴다.
 * 고수와 같은 수면 좋은 수다. 다르면 낼 카드 차례는 두 수의 고수 어림 값(`greedyValue`에 `tableOf(view, true)`, 중수 값에
 * 박 피하기와 상대가 기준에 가까울 때 막기를 더 따짐) 차이(고수의 수 − 내 수)로 나눈다(이하):
 * 괜찮은 수 0.3점, 아쉬운 수 1.2점, 넘으면 나쁜 수. 고·스톱이 다르면 아쉬운 수, 먹을 바닥 카드 고르기가 다르면 괜찮은 수다.
 */
export const VERDICT_STEPS = { fine: 0.3, slip: 1.2 } as const;

/** 낼 카드 차례에서 고수와 다른 수의 평가(차이가 0 이하여도 괜찮은 수) */
export function playVerdictOf(loss: number): Verdict {
  return loss <= VERDICT_STEPS.fine
    ? "fine"
    : loss <= VERDICT_STEPS.slip
      ? "slip"
      : "bad";
}

/** 고·스톱이 고수와 다를 때의 평가 */
export const GO_STOP_VERDICT: Verdict = "slip";
/** 먹을 바닥 카드 고르기가 고수와 다를 때의 평가 */
export const CHOOSE_VERDICT: Verdict = "fine";
