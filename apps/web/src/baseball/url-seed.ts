/**
 * 주소의 `?seed=`(화면 시험이 같은 판을 다시 할 때, 민화투·고스톱과 같은 길). 혼자 하기 첫 판과 배우기 미션이 쓴다.
 * 없거나 0 이상의 정수가 아니면 undefined
 */
export function seedFromUrl(): number | undefined {
  const raw = new URLSearchParams(window.location.search).get("seed");
  const seed = raw === null ? Number.NaN : Number(raw);
  return Number.isInteger(seed) && seed >= 0 ? seed : undefined;
}
