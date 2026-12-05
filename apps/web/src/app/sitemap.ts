import type { MetadataRoute } from "next";

import { sitemapPaths, siteUrl } from "@/lib/sitemap-entries";

// 정적 내보내기에서 `out/sitemap.xml` 파일로 나온다(docs/47 16-77)
export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return sitemapPaths().map((path) => ({
    url: `${base}${path === "/" ? "" : path}`,
  }));
}
