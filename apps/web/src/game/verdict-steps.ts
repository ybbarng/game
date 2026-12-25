/**
 * 해설이 돈 손해로 평가하는 경계(가장 좋은 수의 평균 − 고른 수의 평균): 좋은·괜찮은·아쉬운 수의 위 끝. 엔진의 돈이고, 화면에는
 * 그 열 배로 보인다(`shownMoney`). 해설(`mighty-commentary.ts`)과 이 경계를 가르치는 단원이 함께 쓴다. 단원이 컴퓨터 셈까지
 * 불러오지 않게 따로 둔다
 */
export const MIGHTY_VERDICT_STEPS = [0.15, 0.5, 1.5] as const;
