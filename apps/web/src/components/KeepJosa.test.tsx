// JSX로 쓴 배우기 본문(보안 배우기·별 따기 배우기)도 닫는 괄호·낫표 뒤 조사에서 줄이 바뀌지 않게 묶는지 본다
// (고정 규칙 3절 줄바꿈, 2026-12-06). 이 두 곳은 `RichText`를 쓰지 않아 #555의 묶음이 빠져 있었다.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { keepJosaTree } from "./KeepJosa";
import { LESSONS } from "./learn/LearnPage";

const KEEP = '<span class="whitespace-nowrap" data-keep-josa="true">';
const plain = (html: string) => html.replace(/<[^>]+>/g, "");
/** 묶음 안 글(이 시험의 글은 묶음 안에 다른 span이 없다) */
const kept = (html: string) =>
  html
    .split(KEEP)
    .slice(1)
    .map((s) => plain(s.slice(0, s.indexOf("</span>"))));

function Mono({ children }: { children: string }) {
  return <code>{children}</code>;
}

describe("keepJosaTree: JSX 글 마디마다 묶음을 넣는다", () => {
  it("글 마디와 HTML 태그 안 글을 묶고, 글자는 그대로다", () => {
    const html = renderToStaticMarkup(
      <p>
        {keepJosaTree(
          <>
            계산하는 프로그램(엔진)을 돌리고 <b>「약속」이</b> 먼저예요.
          </>,
        )}
      </p>,
    );
    expect(kept(html)).toEqual(["프로그램(엔진)을", "「약속」이"]);
    expect(plain(html)).toBe(
      "계산하는 프로그램(엔진)을 돌리고 「약속」이 먼저예요.",
    );
  });

  it("괄호와 조사가 태그로 갈리면 글 마디마다 「지문(」과 「)를」을 따로 묶는다", () => {
    const html = renderToStaticMarkup(
      <p>
        {keepJosaTree(
          <>
            지문(<b>해시</b>)를 넣어요.
          </>,
        )}
      </p>,
    );
    expect(kept(html)).toEqual(["지문(", ")를"]);
  });

  it("컴포넌트 안으로는 내려가지 않는다(그 컴포넌트가 따로 그린다)", () => {
    const html = renderToStaticMarkup(
      <p>{keepJosaTree(<Mono>값(해시)를</Mono>)}</p>,
    );
    expect(kept(html)).toEqual([]);
  });
});

describe("보안 배우기 본문", () => {
  it("단원 본문의 괄호 풀이 뒤 조사를 묶어 그린다(수십 곳)", () => {
    const html = LESSONS.map((l) => renderToStaticMarkup(<>{l.body}</>)).join(
      "",
    );
    expect(kept(html)).toContain("프로그램(엔진)을");
    expect(kept(html).length).toBeGreaterThan(20);
  });
});

// 요약·핵심 줄·확인 문제 글을 날글로 그리면 묶음이 빠진다
const screens: Record<string, string> = import.meta.glob(
  [
    "./learn/LearnPage.tsx",
    "./learn/Quiz.tsx",
    "../stardraw/learn/StardrawLearn.tsx",
    "../stardraw/learn/ui.tsx",
  ],
  { query: "?raw", import: "default", eager: true },
);

describe("보안 배우기·별 따기 배우기 화면", () => {
  it("넷을 읽는다", () => {
    expect(Object.keys(screens)).toHaveLength(4);
  });

  it("요약·핵심 줄·문제·보기·풀이를 날글로 그리지 않는다", () => {
    const raw =
      /(?<![=?:(`$]\s*)\{\s*(?:l\.hook|x\.body|item\.q|item\.why|p|o)\s*\}|<SuitText text=\{l\.hook\}/g;
    const bad = Object.entries(screens).flatMap(([file, src]) =>
      [...src.matchAll(raw)].map((m) => `${file}: ${m[0]}`),
    );
    expect(bad).toEqual([]);
  });

  it("문단 틀 P는 글 마디를 묶는다", () => {
    const ps = Object.entries(screens).filter(([, src]) =>
      /function P\(/.test(src),
    );
    expect(ps.map(([f]) => f).sort()).toEqual([
      "../stardraw/learn/ui.tsx",
      "./learn/LearnPage.tsx",
    ]);
    for (const [, src] of ps)
      expect(src.slice(src.indexOf("function P("))).toMatch(
        /^function P\([\s\S]*?keepJosaTree\(children\)/,
      );
  });
});
