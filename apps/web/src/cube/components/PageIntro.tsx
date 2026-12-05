import type { PageText } from "../learn/page-text";

/**
 * 강·해법 정적 페이지에 미리 그려 두는 머리·첫 쪽 글(docs/47 16-77). 검색 엔진과 스크립트가 돌기 전 화면이 읽고, 이 기기
 * 진도를 읽은 뒤에는 강 화면(`LearnApp`)·해법 화면(`MethodsApp`)으로 바뀐다. 서버에서만 그린다(클라이언트 묶음에 들지 않음)
 */
export function PageIntro({ text }: { text: PageText }) {
  return (
    <article className="flex flex-col gap-3 break-keep" data-page-intro>
      <nav
        aria-label="이동 경로"
        className="flex flex-wrap items-center gap-x-1.5 text-white/65 text-xs sm:text-sm"
      >
        {text.crumbs.map((c, i) => (
          <span key={c.href} className="inline-flex items-center gap-1.5">
            {i > 0 && (
              <span aria-hidden className="text-white/30">
                ›
              </span>
            )}
            <a href={c.href} className="underline-offset-2 hover:underline">
              {c.label}
            </a>
          </span>
        ))}
      </nav>
      <h1 className="font-bold text-lg">{text.heading}</h1>
      {text.summary && <p className="text-white/80">{text.summary}</p>}
      {text.paragraphs.map((p) => (
        <p key={p} className="text-base text-white/70 leading-relaxed">
          {p}
        </p>
      ))}
    </article>
  );
}
