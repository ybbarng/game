import type { Metadata } from "next";

import { SITE } from "@/components/brand/brand";
import { GameCenterHome } from "@/components/GameCenterHome";
import { pageMeta } from "@/lib/page-meta";

export const metadata: Metadata = pageMeta({
  title: `${SITE.name} · ${SITE.englishName}`,
  description: SITE.description,
  path: "/",
});

export default function Home() {
  return <GameCenterHome />;
}
