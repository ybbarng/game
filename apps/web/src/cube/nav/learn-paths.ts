// 강·해법 화면 주소 규칙(docs/47 16-77). 강은 `/cube/learn/<강 id>`, 해법 화면은 `/cube/methods/<해법 id>`로 주소마다
// 따로 정적 HTML을 내어 검색 결과에 제 제목·설명이 나가게 한다. 옛 쿼리 주소(`/cube/learn?lesson=`, `/cube/methods?method=`,
// `?m=<강의>`)는 이미 퍼진 링크·배포된 앱이 열 수 있어 계속 받아 새 주소로 넘긴다(정적 내보내기라 클라이언트에서 replace).
// 이 파일은 강 자료를 부르지 않는다: 옛 주소를 풀 때 필요한 찾기는 부르는 쪽이 넘긴다.

/** 강 화면 주소 */
export const lessonPath = (id: string): string => `/cube/learn/${id}`;

/** 해법 화면 주소 */
export const methodPath = (id: string): string => `/cube/methods/${id}`;

/** 주소 한 마디로 써도 되는 id인지(소문자·숫자·붙임표). 강·해법 id는 모두 이 꼴이어야 한다 */
export const isPathId = (id: string): boolean =>
  /^[a-z0-9][a-z0-9-]*$/.test(id);

function withQuery(path: string, q: URLSearchParams, hash = ""): string {
  const s = q.toString();
  return `${path}${s ? `?${s}` : ""}${hash}`;
}

/**
 * 옛 강 주소(`/cube/learn?lesson=<id>&…`)가 갈 곳. `canonical`은 강 id(옛 이름 포함)를 지금 강 id로 바꾸고 없는 강이면
 * null을 낸다. 강이 있으면 새 강 주소(나머지 쿼리는 그대로), 없거나 `lesson`이 없으면 해법 배우기(쿼리 그대로)
 */
export function oldLessonTarget(
  search: string,
  canonical: (id: string) => string | null,
  hash = "",
): string {
  const q = new URLSearchParams(search);
  const raw = q.get("lesson");
  const id = raw ? canonical(raw) : null;
  if (!id) return withQuery("/cube/methods", q, hash);
  q.delete("lesson");
  return withQuery(lessonPath(id), q, hash);
}

/**
 * 옛 해법 화면 주소가 갈 곳. `?method=<해법>`이면 그 해법 화면, `?m=<강의>`(더 예전 강의 주소)이면 그 강의의 주인 해법
 * 화면(`owner`가 찾는다). 지도(`?view=map`)이거나 해법을 모르면 null(해법 배우기 첫 화면이 그대로 받는다)
 */
export function oldMethodTarget(
  search: string,
  isMethod: (id: string) => boolean,
  owner: (courseId: string) => string | undefined,
  hash = "",
): string | null {
  const q = new URLSearchParams(search);
  if (q.get("view") === "map") return null;
  const method = q.get("method");
  if (method && isMethod(method)) {
    q.delete("method");
    q.delete("m");
    return withQuery(methodPath(method), q, hash);
  }
  const course = q.get("m");
  const own = course ? owner(course) : undefined;
  if (own) {
    q.delete("m");
    q.delete("method");
    return withQuery(methodPath(own), q, hash);
  }
  return null;
}
