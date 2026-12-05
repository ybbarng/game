import type { Metadata } from "next";

import { MethodsApp } from "@/cube/components/MethodsApp";
import { pageMeta } from "@/lib/page-meta";

export const metadata: Metadata = pageMeta({
  title: "해법 배우기 · 큐브 맞추기",
  description:
    "큐브 해법을 골라 배우고 연습한다. 초보자 해법(2×2~5×5), 프리드리히(CFOP)·루·ZZ·페트루스·야우, 블라인드. 해법마다 강의와 공식 훈련·십자 훈련·내 공식.",
  path: "/cube/methods",
});

export default function CubeMethodsPage() {
  return <MethodsApp />;
}
