import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LearnApp } from "@/cube/components/LearnApp";
import { PageIntro } from "@/cube/components/PageIntro";
import { allLessonIds, lessonPageText } from "@/cube/learn/page-text";
import { lessonPath } from "@/cube/nav/learn-paths";
import { pageMeta } from "@/lib/page-meta";

// 강마다 정적 페이지 하나(docs/47 16-77). 목록에 없는 강 주소는 만들지 않는다(정적 내보내기)
export const dynamicParams = false;

export function generateStaticParams(): { lesson: string }[] {
  return allLessonIds().map((lesson) => ({ lesson }));
}

interface Props {
  params: Promise<{ lesson: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lesson } = await params;
  const text = lessonPageText(lesson);
  if (!text) return {};
  return pageMeta({
    title: text.title,
    description: text.description,
    path: lessonPath(lesson),
  });
}

export default async function CubeLessonPage({ params }: Props) {
  const { lesson } = await params;
  const text = lessonPageText(lesson);
  if (!text) notFound();
  return (
    <LearnApp lessonId={lesson}>
      <PageIntro text={text} />
    </LearnApp>
  );
}
