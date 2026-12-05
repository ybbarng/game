import type { Metadata } from "next";

import { SITE } from "@/components/brand/brand";
import { LearnPage } from "@/components/learn/LearnPage";
import { pageMeta } from "@/lib/page-meta";

export const metadata: Metadata = pageMeta({
  title: `보안 배우기 · ${SITE.name}`,
  description:
    "서버 없는 카드 게임이 엿보기·섞기 조작·거짓말을 어떻게 막고 잡는지, 14단원 체험과 퀴즈로 배운다",
  path: "/learn",
});

export default function Learn() {
  return <LearnPage />;
}
