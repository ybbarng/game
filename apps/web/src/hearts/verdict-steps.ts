/**
 * 해설이 점수 손해로 평가하는 경계(가장 좋은 카드의 평균 − 낸 카드의 평균): 좋은·괜찮은·아쉬운 수의 위 끝.
 * 해설(`commentary.ts`)과 이 경계를 가르치는 단원(`review-lessons.ts`)이 함께 쓴다. 단원이 컴퓨터 셈까지 불러오지 않게 따로 둔다
 */
export const HEARTS_VERDICT_STEPS = [0.5, 1.5, 4] as const;
