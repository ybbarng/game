// 닫는 괄호·낫표 바로 뒤 조사에서 줄이 바뀌지 않게 묶는지 본다(고정 규칙 3절 줄바꿈, 2026-12-06).
// `break-keep`도 「카드(손패) / 가」·「「원카드!」 / 를」처럼 닫는 괄호 뒤에서는 줄을 바꾼다(Chrome으로 잼).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  bracketJosaRanges,
  GLUE_MAX_CHARS,
  glueRanges,
  hasBracketJosa,
  hasGlue,
  unitJosaRanges,
} from "@/lib/bracket-josa";

import { RichText, richRuns } from "./RichText";

/** 묶은 자리의 글 */
const glued = (text: string) =>
  bracketJosaRanges(text).map(([s, e]) => text.slice(s, e));

describe("bracketJosaRanges: 닫는 괄호·낫표와 뒤에 붙은 조사를 한 묶음으로 찾는다", () => {
  it("짧은 괄호 풀이는 앞 낱말부터 뒤 조사까지 한 묶음이다(「카드 / (손패)가」로도 갈리지 않게)", () => {
    expect(glued("손에 든 카드(손패)가 늘어나요")).toEqual(["카드(손패)가"]);
    expect(glued("버린 사람(방장)에게는 보여요")).toEqual(["사람(방장)에게는"]);
  });

  it("괄호 안에 빈칸이 있으면 그 안은 줄을 바꿀 수 있게 닫는 괄호부터 묶는다", () => {
    expect(glued("뽕 바가지(옵션에서 고른 20점이나 30점)를 더 받아요")).toEqual(
      [")를"],
    );
  });

  it("낫표 뒤 조사도 묶는다", () => {
    expect(glued("「원카드!」를 외쳐요. 이것을 「먹는다」고 해요.")).toEqual([
      "「원카드!」를",
      "「먹는다」고",
    ]);
  });

  it("뒤가 빈칸이거나 조사가 아니면 묶지 않는다(큰따옴표 뒤는 브라우저가 끊지 않는다)", () => {
    expect(glued("카드(손패) 가운데")).toEqual([]);
    expect(glued("점수(10·J·Q·K·A).")).toEqual([]);
    expect(glued('"원카드!"를 외쳐요')).toEqual([]);
  });

  it("굵은 글씨 표시는 괄호와 조사 사이에 있어도 건너뛰어 본다", () => {
    expect(hasBracketJosa("**「원카드!」**를 외쳐요")).toBe(true);
    expect(hasBracketJosa("카드(**손패**)가")).toBe(true);
    expect(hasBracketJosa("**손패**가 늘어요")).toBe(false);
  });
});

// `break-keep`도 「2.6% / 예요」처럼 %·° 같은 단위 기호 뒤에서는 줄을 바꾼다
const unitGlued = (text: string) =>
  unitJosaRanges(text).map(([s, e]) => text.slice(s, e));
const allGlued = (text: string) =>
  glueRanges(text).map(([s, e]) => text.slice(s, e));

describe("unitJosaRanges: 숫자·단위와 뒤에 붙은 조사를 한 묶음으로 찾는다", () => {
  it("% 뒤 조사는 숫자부터 낱말 끝까지 묶는다(윷 배우기 「모 2.6%예요.」)", () => {
    expect(unitGlued("윷 13.0%, 도 11.5%, 모 2.6%예요.")).toEqual([
      "2.6%예요.",
    ]);
    expect(unitGlued("기본값은 50%로 둬요")).toEqual(["50%로"]);
    expect(unitGlued("30°는 기울기예요")).toEqual(["30°는"]);
  });

  it("숫자와 한글 단위(번·칸·점·가지)와 뒤 조사도 한 묶음이다", () => {
    expect(unitGlued("모 1가지, 2번은 3칸을 가고 10점이에요.")).toEqual([
      "1가지,",
      "2번은",
      "3칸을",
      "10점이에요.",
    ]);
  });

  it("뒤에 한글이 붙지 않은 숫자·단위 기호는 묶지 않는다", () => {
    expect(unitGlued("개 34.6%, 걸 34.6% 예요")).toEqual([]);
    expect(unitGlued("20:00.00 기록")).toEqual([]);
  });

  it(`보이는 글자가 ${GLUE_MAX_CHARS}자를 넘는 낱말은 묶지 않는다(묶으면 좁은 상자 밖으로 넘친다)`, () => {
    expect(unitGlued("평균 2,000,000번이면 돼요")).toEqual(["2,000,000번이면"]);
    expect(unitGlued("평균 20,000,000번이면 돼요")).toEqual([]);
    expect(unitGlued("배치는 43,252,003,274,489,856,000가지, 많아요")).toEqual(
      [],
    );
  });

  it("굵은 글씨 표시를 숫자와 조사 사이에 두어도 건너뛰어 본다", () => {
    expect(hasGlue("모 **2.6%**예요.")).toBe(true);
    expect(hasBracketJosa("모 **2.6%**예요.")).toBe(false);
  });
});

describe("glueRanges: 괄호·낫표 묶음과 숫자·단위 묶음을 함께 찾는다", () => {
  it("둘을 글 차례대로 모두 돌려준다", () => {
    expect(allGlued("「고르게」는 50%, 「실제」에서 모는 2.6%예요")).toEqual([
      "「고르게」는",
      "「실제」에서",
      "2.6%예요",
    ]);
  });

  it("같은 낱말에 둘 다 있으면 넓은 쪽 하나로 합친다(「)를」과 「1칸)를」 → 「1칸)를」)", () => {
    expect(allGlued("모는 2.6%라 빽도(뒤로 1칸)를 더 자주 봐요")).toEqual([
      "2.6%라",
      "1칸)를",
    ]);
  });
});

describe("RichText: 묶은 자리는 줄이 바뀌지 않는 묶음으로 그리고, 글자는 그대로다", () => {
  it("% 뒤 조사도 whitespace-nowrap 묶음 하나에 넣는다", () => {
    const html = renderToStaticMarkup(<RichText text="모 2.6%예요." />);
    expect(html).toBe(
      '모 <span class="whitespace-nowrap" data-keep-josa="true">2.6%예요.</span>',
    );
  });

  it("굵은 글씨 경계를 넘는 묶음도 같은 번호로 나눈다", () => {
    expect(richRuns("**「원카드!」**를 외쳐요")).toEqual([
      { text: "「원카드!」", bold: true, glue: 0 },
      { text: "를", bold: false, glue: 0 },
      { text: " 외쳐요", bold: false, glue: -1 },
    ]);
  });

  it("괄호 풀이와 뒤 조사를 whitespace-nowrap 묶음 하나에 넣는다", () => {
    const html = renderToStaticMarkup(
      <RichText text="손에 든 카드(**손패**)가 늘어나요" />,
    );
    expect(html).toBe(
      '손에 든 <span class="whitespace-nowrap" data-keep-josa="true">카드(<b class="text-amber-200">손패</b>)가</span> 늘어나요',
    );
  });

  it("묶음을 넣어도 보이는 글은 원래 글과 같다(복사·찾기·화면 시험 글 찾기가 그대로)", () => {
    const text = "**「원카드!」**를 외치고, 카드(손패)가 늘어요.";
    const html = renderToStaticMarkup(<RichText text={text} />);
    expect(html.replace(/<[^>]+>/g, "")).toBe(text.replace(/\*\*/g, ""));
  });
});

// 모든 게임 배우기는 공통 단원 목록·단원 화면·미션 띠가 그린다. 단원 글(제목·요약·본문·보기·용어 풀이)을 날글로 그리면 묶음이 빠진다.
const tutorialScreens: Record<string, string> = import.meta.glob(
  ["./TutorialHome.tsx", "./LessonPlayer.tsx", "./MissionOverlay.tsx"],
  { query: "?raw", import: "default", eager: true },
);

describe("배우기 화면: 단원 글은 RichText로 그린다", () => {
  it("단원 목록·단원 화면·미션 띠 셋을 읽는다", () => {
    expect(Object.keys(tutorialScreens)).toHaveLength(3);
  });

  it("단원 글을 날글(`{lesson.title}`, `<SuitText text={option} />`)로 그리지 않는다", () => {
    const raw =
      /(?<!=)\{\s*(?:lesson|step|term|mission)\.(?:title|summary|question|explain|objective|hint|meaning|term)\s*\}|<SuitText text=\{\s*(?:option|line|term\.\w+)\s*\}/g;
    const bad = Object.entries(tutorialScreens).flatMap(([file, src]) =>
      [...src.matchAll(raw)].map((m) => `${file}: ${m[0]}`),
    );
    expect(bad).toEqual([]);
  });
});

// 모든 게임 규칙 화면(「○○은?」)의 설명 칸이 RichText를 거치는지 본다. 설명 글을 날글로 그리면 묶음이 빠진다.
const apps: Record<string, string> = import.meta.glob(
  "../../*/components/*App.tsx",
  { query: "?raw", import: "default", eager: true },
);

/** 파일에서 규칙 화면 함수 본문 */
function rulesScreens(src: string): { name: string; body: string }[] {
  return [...src.matchAll(/function (\w+RulesScreen)\b/g)].map((m) => {
    const start = m.index ?? 0;
    const end = src.indexOf("\n}\n", start);
    return { name: m[1] ?? "", body: src.slice(start, end) };
  });
}

describe("게임 규칙 화면: 설명 칸은 괄호·낫표 뒤 조사를 묶어 그린다", () => {
  const screens = Object.values(apps).flatMap(rulesScreens);

  it("규칙 화면 열두 곳을 찾는다(새 게임이 같은 이름으로 더해지면 늘어난다)", () => {
    expect(screens.length).toBeGreaterThanOrEqual(12);
  });

  it("설명 칸(dd)은 RichText로 그리거나, 고정 글이면 괄호·낫표 뒤에 조사를 붙이지 않는다", () => {
    const bad: string[] = [];
    for (const { name, body } of screens)
      for (const m of body.matchAll(/<dd[^>]*>([\s\S]*?)<\/dd>/g)) {
        const inner = (m[1] ?? "").trim();
        if (inner.startsWith("<RichText")) continue;
        if (/\{\s*meaning\s*\}/.test(inner) || hasGlue(inner))
          bad.push(`${name}: ${inner.slice(0, 40)}`);
      }
    expect(bad).toEqual([]);
  });
});
