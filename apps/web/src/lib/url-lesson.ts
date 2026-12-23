/**
 * 주소의 `?lesson=단원`(복기 화면이 그 단원을 바로 열 때). 그 게임에 있는 단원만 받는다.
 * 읽으면 주소에서 지운다: 단원을 닫고 목록이나 첫 화면에서 새로고침했을 때 단원이 다시 열리지 않게
 */
export function takeLessonFromUrl(
  lessons: readonly { id: string }[],
): string | null {
  const url = new URL(window.location.href);
  const id = url.searchParams.get("lesson");
  if (id === null) return null;
  url.searchParams.delete("lesson");
  window.history.replaceState(window.history.state, "", url);
  return lessons.some((l) => l.id === id) ? id : null;
}
