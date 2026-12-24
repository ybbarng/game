/**
 * 마이티에서 화면에 보이는 돈. 엔진과 내 기록은 100에서 시작하는 돈을 담고, 화면은 어느 규칙이든 그 열 배(1000에서 시작)로
 * 보인다. 돈을 보이는 자리는 모두 이 함수를 거친다
 */
export const shownMoney = (money: number): number => money * 10;
