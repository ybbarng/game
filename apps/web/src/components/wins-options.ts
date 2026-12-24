/** 몇 판을 이기면 게임이 끝나는지(판 게임 옵션 「판 수」). 오목·장기·바둑·체스·숫자야구가 같이 쓴다 */
export const WINS_OPTIONS = [
  { value: 1, label: "한 판" },
  { value: 2, label: "3판 2승" },
  { value: 3, label: "5판 3승" },
] as const;

/** 규칙 요약에 적는 판 수. 옵션 화면에 없는 값은 이겨야 하는 판 수로 적는다 */
export const winsLabel = (winsToFinish: number) =>
  WINS_OPTIONS.find((w) => w.value === winsToFinish)?.label ??
  `${winsToFinish}승 먼저`;
