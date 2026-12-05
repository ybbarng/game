import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { MethodsApp } from "@/cube/components/MethodsApp";
import { PageIntro } from "@/cube/components/PageIntro";
import { allMethodIds, methodPageText } from "@/cube/learn/page-text";
import type { MapMethodId } from "@/cube/learn/solve-map";
import { methodPath } from "@/cube/nav/learn-paths";
import { pageMeta } from "@/lib/page-meta";

// 해법 화면마다 정적 페이지 하나(docs/47 16-77). 해법 카드 목록에 없는 해법 주소는 만들지 않는다
export const dynamicParams = false;

export function generateStaticParams(): { method: string }[] {
  return allMethodIds().map((method) => ({ method }));
}

interface Props {
  params: Promise<{ method: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { method } = await params;
  const text = methodPageText(method);
  if (!text) return {};
  return pageMeta({
    title: text.title,
    description: text.description,
    path: methodPath(method),
  });
}

export default async function CubeMethodPage({ params }: Props) {
  const { method } = await params;
  const text = methodPageText(method);
  if (!text) notFound();
  return (
    <MethodsApp method={method as MapMethodId}>
      <PageIntro text={text} />
    </MethodsApp>
  );
}
