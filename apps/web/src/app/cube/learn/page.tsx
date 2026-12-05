import type { Metadata } from "next";

import { OldLessonRedirect } from "@/cube/components/LearnApp";

// 옛 강 주소 `/cube/learn?lesson=<id>`(docs/47 16-77): 이미 퍼진 링크·배포된 앱이 열 수 있어 남겨 두고 새 강 주소로 넘긴다.
// 넘기기만 하는 페이지라 검색에는 싣지 않는다
export const metadata: Metadata = {
  title: { absolute: "큐브 강" },
  robots: { index: false, follow: true },
};

export default function CubeLearnPage() {
  return <OldLessonRedirect />;
}
