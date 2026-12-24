/** 몇 판을 이기면 게임이 끝나는지(판 게임 옵션 「판 수」). 오목·장기·바둑·체스·숫자야구가 같이 쓴다 */
export const WINS_OPTIONS = [
  { value: 1, label: "한 판" },
  { value: 2, label: "3판 2승" },
  { value: 3, label: "5판 3승" },
] as const;

/**
 * 규칙 요약에 적는 두는 차례: 누가 먼저 두는지와 언제 바꾸는지. 한 판이면 바꿀 판이 없지만, 비길 수 있는 게임은
 * 이긴 사람이 나올 때까지 바꿔서 다시 둔다(엔진 `endRound`가 이긴 판만 센다)
 */
export function turnOrderLabel(
  winsToFinish: number,
  {
    first,
    swap,
    draws,
  }: {
    /** 먼저 두는 쪽(조사까지). 예: "흑(먼저 둠)은" */
    first: string;
    /** 바꾸는 것. 예: "흑백" */
    swap: string;
    /** 비기는 판이 있는 규칙인지 */
    draws: boolean;
  },
): string {
  if (winsToFinish > 1) return `첫 판 ${first} 무작위 · 판마다 ${swap} 바꿈`;
  return draws
    ? `${first} 무작위 · 비기면 ${swap} 바꿔서 다시`
    : `${first} 무작위`;
}

/** 규칙 요약에 적는 판 수. 옵션 화면에 없는 값은 이겨야 하는 판 수로 적는다 */
export const winsLabel = (winsToFinish: number) =>
  WINS_OPTIONS.find((w) => w.value === winsToFinish)?.label ??
  `${winsToFinish}승 먼저`;
