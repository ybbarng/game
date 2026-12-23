import { useCallback, useRef } from "react";

type Lessons = readonly { id: string }[];

/**
 * 주소의 `?lesson=단원`(복기 화면이 그 단원을 바로 열 때). 그 게임에 있는 단원만 받는다.
 * 읽으면 주소에서 지운다: 단원을 닫고 목록이나 첫 화면에서 새로고침했을 때 단원이 다시 열리지 않게
 */
export function takeLessonFromUrl(lessons: Lessons): string | null {
  const url = new URL(window.location.href);
  const id = url.searchParams.get("lesson");
  if (id === null) return null;
  url.searchParams.delete("lesson");
  window.history.replaceState(window.history.state, "", url);
  return lessons.some((l) => l.id === id) ? id : null;
}

/**
 * 게임 화면이 뜰 때 부르는 `takeLessonFromUrl`. 읽은 단원을 기억해 다시 불러도 같은 단원을 준다: 개발 서버의
 * 엄격 모드는 처음 effect를 두 번 돌리는데, 두 번째에는 주소에서 이미 지워져 단원 대신 배우기 목록이 열렸다(2026-12-23)
 */
export function useLessonFromUrl(): (lessons: Lessons) => string | null {
  const taken = useRef<string | null>(null);
  return useCallback((lessons) => {
    taken.current ??= takeLessonFromUrl(lessons);
    return taken.current;
  }, []);
}
