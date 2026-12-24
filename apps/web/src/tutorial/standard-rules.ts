/** 물음이 어느 규칙으로 두는 판인지 알리는 첫 문장 */
export const STANDARD_SETTING = "표준 규칙으로 두는 판이에요.";

/** 문제 자료에 두는 표시 */
export interface AsksStandard {
  /**
   * 다섯이 하는 다른 기본 제공 규칙 가운데 답이 다른 것이 있어, 물음 앞에 표준 규칙이라고 적는다. 어느 문제가 그런지는
   * standard-rule-lines.test.ts가 엔진으로 답을 다시 구해 본다
   */
  standard?: true;
}

export const asStandard = (
  { standard }: AsksStandard,
  question: string,
): string => (standard ? `${STANDARD_SETTING} ${question}` : question);
