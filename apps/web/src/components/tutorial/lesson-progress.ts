/**
 * 단원 화면 위쪽 막대가 찬 비율(0~1). 막대는 「이 단원에서 지금 몇 번째 쪽인지」를 보인다:
 * 전체 N쪽 가운데 k번째 쪽(index = k − 1)이면 k/N, 단원을 마쳤으면 1.
 * 예전에는 넘긴 쪽 수(index/N)로 채워 첫 쪽이 늘 비어 있었다(2026-12-09).
 */
export function lessonProgress(
  index: number,
  total: number,
  finished: boolean,
): number {
  if (total <= 0) return 0;
  if (finished) return 1;
  return Math.min(index + 1, total) / total;
}
