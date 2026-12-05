import type { MetadataRoute } from "next";

import { siteUrl } from "@/lib/sitemap-entries";

// 정적 내보내기에서 `out/robots.txt` 파일로 나온다(docs/47 16-77). 모두 허용하고 사이트맵을 알린다.
// 숨긴 화면은 사이트맵에 싣지 않는 것으로 두고 여기서 막지 않는다(막으면 그 주소의 noindex도 못 읽는다)
export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
