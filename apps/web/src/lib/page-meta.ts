import type { Metadata } from "next";

import { SITE } from "@/components/brand/brand";

/**
 * 공유 그림(`app/<폴더>/opengraph-image.tsx`)이 있는 게임 폴더. 하위 페이지가 openGraph를 따로 두면 Next가 위 폴더의 공유
 * 그림을 물려주지 않아 여기서 직접 붙인다. 목록과 파일이 같은지는 `page-meta.test.ts`가 본다
 */
export const SHARE_IMAGE_FOLDERS = [
  "baduk",
  "baseball",
  "chess",
  "cube",
  "galaxy",
  "gostop",
  "hearts",
  "janggi",
  "mighty",
  "minhwatu",
  "nyrongppong",
  "omok",
  "onecard",
  "stardraw",
  "yut",
] as const;

/** 공유 그림 크기(`components/brand/game-share-image.tsx` `SHARE_SIZE`와 같다) */
const SHARE_SIZE = { width: 1200, height: 630 };

/** 이 주소에 붙일 공유 그림 주소: 첫 마디 게임 폴더의 그림, 없으면 사이트 그림 */
export function shareImagePath(path: string): string {
  const first = path.split("/")[1] ?? "";
  const folder = (SHARE_IMAGE_FOLDERS as readonly string[]).includes(first)
    ? `/${first}`
    : "";
  return `${folder}/opengraph-image/share.png`;
}

/**
 * 페이지 metadata 한 벌(docs/47 16-77): 제목·설명 하나에서 검색 결과(`<title>`·description)·대표 주소(canonical)·공유
 * 미리보기(openGraph·twitter)를 함께 만든다. 이것을 쓰지 않은 하위 페이지는 루트 layout의 og 제목·설명(「게임 · Games」)을
 * 물려받아, 공유 미리보기가 페이지와 달랐다. 공유 그림은 게임마다 둔 그림(`shareImagePath`)을 그대로 쓴다.
 * `path`는 사이트 안 주소(`/cube/learn/333-start`), 루트 layout의 `metadataBase`가 앞에 사이트 주소를 붙인다.
 * `share`: 링크 미리보기를 검색 결과와 따로 정해 둔 곳(별 따기 `STARDRAW_PREVIEW`, docs/41)은 그 제목·설명·사이트 이름을
 * og·twitter에 그대로 쓴다.
 */
export function pageMeta({
  title,
  description,
  path,
  share,
}: {
  title: string;
  description: string;
  path: string;
  share?: { title: string; description: string; siteName: string };
}): Metadata {
  const og = {
    title: share?.title ?? title,
    description: share?.description ?? description,
  };
  const image = { url: shareImagePath(path), ...SHARE_SIZE, alt: og.title };
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      locale: "ko_KR",
      siteName: share?.siteName ?? SITE.name,
      ...og,
      url: path,
      images: [image],
    },
    twitter: { card: "summary_large_image", ...og, images: [image] },
  };
}
