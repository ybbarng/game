import type { Verdict } from "@/game/kit";

/**
 * 민화투 다시 보기 해설의 평가 경계(점): 고수와 다른 수를 뒀을 때, 중수 어림 값(`greedyValue`)으로 본 두 수의 차이가 이 값
 * 이하면 좋은·괜찮은·아쉬운 수, 넘으면 나쁜 수. 해설(kit.ts `explainMinhwatu`)과 배우기 「복기」 단원 글이 함께 쓴다
 */
export const VERDICT_STEPS = { good: 2, fine: 10, slip: 25 } as const;

/** 중수 어림 값의 차이(점)로 평가한다 */
export function verdictOf(loss: number): Verdict {
  if (loss <= VERDICT_STEPS.good) return "good";
  if (loss <= VERDICT_STEPS.fine) return "fine";
  if (loss <= VERDICT_STEPS.slip) return "slip";
  return "bad";
}
