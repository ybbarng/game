/** 평균. 값이 없으면 0. 해설 글(commentary.ts)을 고쳐도 평균을 쓰는 기록이 낡지 않게 따로 둔다 */
export function mean(values: readonly number[]): number {
  return values.length === 0
    ? 0
    : values.reduce((a, b) => a + b, 0) / values.length;
}
