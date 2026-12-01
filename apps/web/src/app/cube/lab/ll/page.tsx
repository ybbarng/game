import type { Metadata } from "next";

import { LlSheetsLab } from "@/cube/lab/LlSheetsLab";

export const metadata: Metadata = {
  title: { absolute: "OLL·PLL 열람 표 시험" },
  robots: { index: false, follow: false },
};

/** 전체 OLL·PLL 묶음 열람 표 시험 화면(docs/57 6절 2번). 숨은 주소: 링크가 없고 검색에 싣지 않는다 */
export default function LlSheetsLabPage() {
  return <LlSheetsLab />;
}
