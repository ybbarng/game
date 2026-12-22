/**
 * 수 배우기 목록에서 이름이 `title`인 묶음에 든 문제(연습·수순) 수. 화면의 「푼 수/전체」에서 전체를 자료에서 읽어,
 * 문제를 더해도 화면 시험이 깨지지 않게 한다. 없는 이름이면 멈춘다
 */
export function setSize<S extends { title: string }>(
  sets: readonly S[],
  title: string,
  itemsOf: (set: S) => readonly unknown[],
): number {
  const set = sets.find((s) => s.title === title);
  if (!set) throw new Error(`없는 묶음: ${title}`);
  return itemsOf(set).length;
}
