/**
 * 하늘의 별 따기 링크 미리보기(카카오톡·메신저가 읽는 og:title·og:description·og:site_name). 별 따기 layout(모든 별 따기
 * 주소)과 첫 화면 page(`pageMeta`)가 같은 값을 쓴다. 이야기 말만 쓰고(docs/41 4절), 「로또」는 넣지 않는다: 미리보기에서
 * 로또 놀이라는 정체가 먼저 드러나 아쉬웠다(2026-11-03 사용자). 점검: 화면 시험 `stardraw-intro.spec.ts` 「링크 미리보기…」
 */
export const STARDRAW_PREVIEW = {
  siteName: "하늘의 별 따기",
  title: "하늘의 별 따기",
  description:
    "카노푸스 우주국이 다음에 빛날 별을 가장 잘 예측하는 우주인을 찾고 있습니다. 서울 하늘의 밝은 별 45개 가운데 다음에 빛날 별 6개를 맞혀 보세요.",
} as const;
