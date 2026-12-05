// 사이트맵에 싣는 주소(docs/47 16-77). 게임 목록(등록부)·큐브 강·해법 화면 자료에서 뽑는다.
// 싣지 않는 것: 숨긴·비공개 화면(개발용 lab, Cubie 앱 창 `/cube/mini`·`/cubie`, 별 따기 데모, 효과음 견본), 이 기기 기록만
// 보이는 화면(내 기록·복기), 옛 주소를 넘기기만 하는 페이지(`/cube/learn`). 날짜(lastModified)는 넣지 않는다: 같은 커밋이면
// 같은 `out/`이 나와야 한다(재현 빌드, docs/36 11-8).
import {
  allLessonIds,
  allMethodIds,
  methodHasLessons,
} from "@/cube/learn/page-text";
import { lessonPath, methodPath } from "@/cube/nav/learn-paths";
import { GAMES } from "@/games/registry";

/** 게임 밖에서 싣는 읽을거리 페이지(보안 설명·보안 배우기, 큐브 배우기·공식) */
const READING_PAGES = [
  "/security",
  "/learn",
  "/cube/methods",
  "/cube/basics",
  "/cube/intro",
  "/cube/algs",
  "/cube/train",
  "/cube/math",
] as const;

/** 사이트맵 주소(사이트 안 경로, 차례대로·겹침 없이) */
export function sitemapPaths(): string[] {
  return [
    ...new Set([
      "/",
      ...GAMES.map((g) => g.path),
      ...READING_PAGES,
      ...allMethodIds().filter(methodHasLessons).map(methodPath),
      ...allLessonIds().map(lessonPath),
    ]),
  ];
}

/** 사이트 주소(루트 layout의 `metadataBase`와 같은 값) */
export const siteUrl = (): string =>
  (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3456").replace(
    /\/$/,
    "",
  );
