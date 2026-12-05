import { describe, expect, it } from "vitest";

import { STARDRAW_PREVIEW } from "@/stardraw/link-preview";
import { pageMeta, SHARE_IMAGE_FOLDERS, shareImagePath } from "./page-meta";

/** 공유 그림 파일이 있는 게임 폴더(`app/<폴더>/opengraph-image.tsx`) */
const FOLDERS_WITH_IMAGE = Object.keys(
  import.meta.glob("../app/*/opengraph-image.tsx"),
)
  .map((f) => f.split("/")[2])
  .sort();

describe("페이지 metadata 도우미", () => {
  it("공유 그림 폴더 목록이 실제 opengraph-image 파일과 같다", () => {
    expect([...SHARE_IMAGE_FOLDERS].sort()).toEqual(FOLDERS_WITH_IMAGE);
  });

  it("주소 첫 마디 게임의 공유 그림, 없으면 사이트 그림", () => {
    expect(shareImagePath("/cube/learn/333-start")).toBe(
      "/cube/opengraph-image/share.png",
    );
    expect(shareImagePath("/security")).toBe("/opengraph-image/share.png");
    expect(shareImagePath("/")).toBe("/opengraph-image/share.png");
  });

  it("제목·설명 하나로 대표 주소·og·twitter를 함께 만든다", () => {
    const m = pageMeta({
      title: "십자를 아래에서 · CFOP 해법 · 큐브 맞추기",
      description: "흰 십자를 아래에 바로 만들어요.",
      path: "/cube/learn/cfop-cross",
    });
    expect(m.title).toEqual({
      absolute: "십자를 아래에서 · CFOP 해법 · 큐브 맞추기",
    });
    expect(m.alternates?.canonical).toBe("/cube/learn/cfop-cross");
    expect(m.openGraph).toMatchObject({
      title: "십자를 아래에서 · CFOP 해법 · 큐브 맞추기",
      description: "흰 십자를 아래에 바로 만들어요.",
      url: "/cube/learn/cfop-cross",
      images: [{ url: "/cube/opengraph-image/share.png" }],
    });
    expect(m.twitter).toMatchObject({
      card: "summary_large_image",
      title: "십자를 아래에서 · CFOP 해법 · 큐브 맞추기",
    });
  });

  it("링크 미리보기를 따로 정해 둔 곳(별 따기)은 og·twitter에 그 값을 쓰고 검색 제목·설명은 그대로", () => {
    const m = pageMeta({
      title: "하늘의 별 따기 · Stardraw",
      description: "검색 결과 설명.",
      path: "/stardraw",
      share: STARDRAW_PREVIEW,
    });
    expect(m.title).toEqual({ absolute: "하늘의 별 따기 · Stardraw" });
    expect(m.description).toBe("검색 결과 설명.");
    expect(m.openGraph).toMatchObject({
      title: "하늘의 별 따기",
      siteName: "하늘의 별 따기",
      description: STARDRAW_PREVIEW.description,
      images: [{ url: "/stardraw/opengraph-image/share.png" }],
    });
    expect(m.twitter).toMatchObject({ title: "하늘의 별 따기" });
  });
});
