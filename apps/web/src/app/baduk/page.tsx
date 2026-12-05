import type { Metadata, Viewport } from "next";

import { BadukApp } from "@/baduk/components/BadukApp";
import { pageMeta } from "@/lib/page-meta";

export const metadata: Metadata = {
  ...pageMeta({
    title: "바둑 · Baduk",
    description:
      "컴퓨터(입문·중수·고수·초고수)와 두는 웹 바둑. 9·13·19줄, 친구와 온라인 대전, PC와 휴대폰 모두.",
    path: "/baduk",
  }),
  applicationName: "바둑",
  appleWebApp: {
    capable: true,
    title: "바둑",
    statusBarStyle: "black-translucent",
  },
  keywords: ["바둑", "Baduk", "Go", "위기", "보드게임"],
};

/** 안드로이드 위아래 막대 색. 바둑 화면 바탕(#1c1917)과 맞춘다 */
export const viewport: Viewport = { themeColor: "#1c1917" };

export default function BadukPage() {
  return <BadukApp />;
}
