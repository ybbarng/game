import type { Metadata } from "next";
import type { ReactNode } from "react";

import {
  PasskeyStallNotice,
  WebviewBand,
} from "@/stardraw/components/InAppNotice";
import "@/app/stardraw/stardraw.css";
import { STARDRAW_PREVIEW } from "@/stardraw/link-preview";
import "@/stardraw/night.css";

/**
 * 하늘의 별 따기 링크 미리보기(카카오톡·메신저가 읽는 og:title·og:description, 값은 `stardraw/link-preview.ts`). 이것이
 * 없으면 별 따기의 모든 주소가 게임 센터의 미리보기(「게임 · Games」, 「방장도 남의 패를 모르게」)로 보였다(2026-11-03
 * 클로즈 베타 점검). 그림은 같은 폴더의 opengraph-image가 아래 주소 모두에 붙는다. 우주국이 별을 잘 예측하는 우주인을
 * 찾는다는 이야기로 시작하고, 로또와 견주는 말은 들어온 뒤 화면(머리 한 줄·설명 페이지)에 둔다
 */
export const metadata: Metadata = {
  openGraph: {
    type: "website",
    locale: "ko_KR",
    ...STARDRAW_PREVIEW,
  },
};

/** 별 따기 모든 화면: 웹뷰에서 패스키가 안 될 것 같으면 위쪽 띠(docs/36 11-54), 패스키 무응답 안내(11-55) */
export default function StardrawLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <WebviewBand />
      {children}
      <PasskeyStallNotice />
    </>
  );
}
