// 닫는 괄호·낫표 바로 뒤 조사에서 줄이 바뀌지 않게 묶는지 본다(고정 규칙 3절 줄바꿈, 2026-12-06).
// `break-keep`도 「카드(손패) / 가」·「「원카드!」 / 를」처럼 닫는 괄호 뒤에서는 줄을 바꾼다(Chrome으로 잼).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EVEN_QUIZZES, OUTSIDE_QUIZZES } from "@/baseball/tutorial-questions";
import {
  bracketJosaRanges,
  formulaRanges,
  GLUE_MAX_CHARS,
  glueRanges,
  hasBracketJosa,
  hasGlue,
  hyphenRanges,
  middotRanges,
  minusRanges,
  openBracketRanges,
  symbolRanges,
  unitJosaRanges,
} from "@/lib/bracket-josa";
import { sourceTexts } from "@/lib/source-texts";
import { tie } from "@/tutorial/score-lessons";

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

  it(`낱말 통째 묶음이 ${GLUE_MAX_CHARS}자를 넘으면 닫는 괄호와 뒤 글만 묶고, 그것도 넘으면 묶지 않는다`, () => {
    // 큐브 ZZ 엣지 방향 강: 24자 통째 묶음이 본문 200px에서 261px로 넘쳤다(2026-12-09)
    expect(
      glued("넷을 앞면 네 자리(앞-오른쪽·앞-왼쪽·위-앞·아래-앞)에 모아요"),
    ).toEqual([")에"]);
    expect(glued(`가(나)${"다".repeat(GLUE_MAX_CHARS - 1)} 라`)).toEqual([
      `)${"다".repeat(GLUE_MAX_CHARS - 1)}`,
    ]);
    expect(glued(`가(나)${"다".repeat(GLUE_MAX_CHARS)} 라`)).toEqual([]);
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

describe("formulaRanges: 숫자 셈식은 기호 뒤에서 줄이 바뀌지 않게 묶는다", () => {
  const formulas = (text: string) =>
    formulaRanges(text).map(([s, e]) => text.slice(s, e));

  it("짧은 셈식은 뒤 쉼표·조사까지 통째로 묶는다", () => {
    expect(formulas("서연이 프렌드일 확률은 8 ÷ 15, 약 53%예요.")).toEqual([
      "8 ÷ 15,",
    ]);
    expect(formulas("나누면 3 ÷ 43과 같은 약 7%예요.")).toEqual(["3 ÷ 43과"]);
    expect(formulas("5 × 4 × 3")).toEqual(["5 × 4 × 3"]);
  });

  it("숫자·기호·빈칸은 한글보다 좁아, 글자 수가 12자를 넘어도 한글 12자 폭 안이면 통째로 묶는다", () => {
    expect(formulas("흑은 C와 A에 먼저 둬요. 6 + 6 = 12점이에요.")).toEqual([
      "6 + 6 = 12점이에요.",
    ]);
    expect(formulas("D2 하나예요. 1 × 2 = 2점짜리예요.")).toEqual([
      "1 × 2 = 2점짜리예요.",
    ]);
    expect(formulas("못 본 카드는 53 − 10 = 43장이에요.")).toEqual([
      "53 − 10 = 43장이에요.",
    ]);
  });

  it("한글 12자 폭을 넘는 셈식은 괄호 밖의 기호 앞에서만 나눈다", () => {
    expect(formulas("(17 − 15) × 2 + (18 − 15) = 7점이에요.")).toEqual([
      "(17 − 15) × 2",
      "+ (18 − 15)",
      "= 7점이에요.",
    ]);
    // 숫자와 기호는 0.7자, 빈칸은 0.25자로 센다: 숫자·기호 16자와 빈칸 둘이 상한이다
    expect(formulas("1234567 + 12345678")).toEqual(["1234567 + 12345678"]);
    expect(formulas("1234567 + 123456789")).toEqual(["+ 123456789"]);
    // 「기호 숫자」 하나가 상한을 넘으면 묶지 않는다
    expect(formulas("2 = 43,252,003,274,489,856,000가지예요.")).toEqual([]);
  });

  it("괄호까지 든 조각이 상한을 넘을 때만 괄호 안의 기호 앞에서도 나눈다", () => {
    expect(formulas("(3×3 + 2×2 + 1×1 + 1×1 + 2×2) ÷ 9 = 2개예요.")).toEqual([
      "(3×3 + 2×2 + 1×1",
      "+ 1×1 + 2×2) ÷ 9",
      "= 2개예요.",
    ]);
    // 괄호 안이라도 줄바꿈 없는 빈칸으로 이은 기호 앞에서는 나누지 않는다
    expect(formulas("(3×3 + 2×2\xa0+\xa01×1\xa0+\xa01×1 + 2×2) ÷ 9")).toEqual([
      "+ 2×2\xa0+\xa01×1\xa0+\xa01×1",
      "+ 2×2) ÷ 9",
    ]);
  });

  it("한글 낱말에 붙은 괄호로 시작하는 셈식은 그 낱말부터 묶어, 첫 기호가 줄 끝에 남지 않는다", () => {
    expect(
      formulas("× 12 + H 모양(8 + 8 + 12 + 12) = 472예요. 표는 묶음마다"),
    ).toEqual(["모양(8 + 8 + 12 + 12)", "= 472예요."]);
    // 상한을 넘으면 괄호 안의 기호 앞에서 나눈다
    expect(formulas("여섯 모양의 합(1234 + 1234 + 1234 + 1234)")).toEqual([
      "합(1234 + 1234",
      "+ 1234 + 1234)",
    ]);
    // 괄호 앞 낱말이 있어도 기호 뒤가 숫자가 아니면 셈식이 아니다
    expect(formulas("자리(0 = 시작)를")).toEqual([]);
  });

  it("별빛 「✦520」과 어림한 값 「약 2.7개」도 숫자로 보고 기호와 묶는다", () => {
    expect(formulas("✦520 − ✦300 = ✦220이에요.")).toEqual([
      "✦520 − ✦300",
      "= ✦220이에요.",
    ]);
    expect(formulas("(4×4 + 1×1) ÷ 7 = 약 2.4개예요.")).toEqual([
      "(4×4 + 1×1) ÷ 7",
      "= 약 2.4개예요.",
    ]);
    expect(formulas("계약 3장은 약 5분")).toEqual([]);
  });

  it("숫자야구 질문 풀이의 셈식은 하나도 풀리지 않는다", () => {
    const loose = [...EVEN_QUIZZES, ...OUTSIDE_QUIZZES].flatMap(({ quiz }) => {
      const text = quiz.explain.replaceAll("**", "");
      const ranges = formulaRanges(text);
      const signs = [...text.matchAll(/ [+÷=] /g)].map((m) => m.index + 2);
      expect(signs.length).toBeGreaterThan(0);
      return signs
        .filter((at) => !ranges.some(([s, e]) => s < at && at < e))
        .map((at) => text.slice(at - 12, at + 8));
    });
    expect(loose).toEqual([]);
  });

  it("줄바꿈 없는 빈칸으로 이은 기호 앞은 나누는 자리로 쓰지 않는다", () => {
    expect(formulas(tie("(16 − 13) × 2 + (20 − 16) = 10점이에요."))).toEqual([
      "(16\xa0−\xa013)\xa0×\xa02",
      "+ (20\xa0−\xa016)",
      "= 10점이에요.",
    ]);
    // 괄호가 없어도 같다. 묶음 둘이 U+00A0으로 이어지면 끊을 곳 없는 한 덩이가 된다
    expect(formulas(tie("50 + 560 − 810 × 2 = 40이에요."))).toEqual([
      "50 + 560\xa0−\xa0810\xa0×\xa02",
      "= 40이에요.",
    ]);
  });

  it("숫자가 아닌 말이 낀 식과 기호 없는 수는 묶지 않는다", () => {
    expect(formulas("1 ÷ 남은 후보 수")).toEqual([]);
    expect(formulas("그 사람이 든 장수 ÷ 못 본 카드 장수예요.")).toEqual([]);
    expect(formulas("4 5 6 이어요")).toEqual([]);
  });

  it("glueRanges도 셈식을 묶는다", () => {
    const text = "4/19 × 15/18 × 3이에요. 43 × 42 × 41 ÷ 6 = 12,341가지예요.";
    expect(allGlued(text)).toEqual([
      "4/19 × 15/18",
      "× 3이에요.",
      "43 × 42 × 41 ÷ 6",
      "= 12,341가지예요.",
    ]);
  });
});

describe("unitJosaRanges: 숫자·단위와 뒤에 붙은 조사를 한 묶음으로 찾는다", () => {
  it("% 뒤 조사는 숫자부터 낱말 끝까지 묶는다(윷 배우기 「모 2.6%예요.」)", () => {
    expect(unitGlued("윷 13.0%, 도 11.5%, 모 2.6%예요.")).toEqual([
      "2.6%예요.",
    ]);
    expect(unitGlued("기본값은 50%로 둬요")).toEqual(["50%로"]);
    expect(unitGlued("30°는 기울기예요")).toEqual(["30°는"]);
  });

  it("「몇 %일까요?」·「그 %와」는 앞 낱말부터 묶어 「% / 일까요?」로도 「몇 / %일까요?」로도 갈리지 않는다", () => {
    expect(unitGlued("확률은 약 몇 %일까요?")).toEqual(["몇 %일까요?"]);
    expect(unitGlued("별 값의 몇 %를 낼지 정하고 5판을 둬요.")).toEqual([
      "몇 %를",
      "5판을",
    ]);
    expect(unitGlued("별 값에 그 %와 1.5배를 함께 곱해요.")).toEqual([
      "그 %와",
      "1.5배를",
    ]);
    expect(unitGlued("몇 장인지 세요")).toEqual([]);
  });

  it("별의 온도는 숫자와 K, 뒤 조사까지 한 묶음이다", () => {
    expect(allGlued("푸른색 12,500 K")).toEqual(["12,500 K"]);
    expect(allGlued("1만 K가 넘는 별, 4,000~7,500 K인 별")).toEqual([
      "1만 K가",
      "7,500 K인",
    ]);
    expect(allGlued("아주 뜨거운 별(30,000 K)은 푸릅니다.")).toEqual([
      "별(30,000 K)은",
    ]);
    expect(allGlued("카드는 J, Q, K 석 장")).toEqual([]);
    expect(allGlued("카드는 9, 10, K 석 장")).toEqual([]);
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
      "빽도(뒤로",
      "1칸)를",
    ]);
  });
});

// `break-keep`도 한글·칩 뒤 여는 괄호 앞은 끊는다(「활로 / (숨 쉴 곳)라고」, Chrome으로 잼, 2026-12-09)
const openGlued = (text: string) =>
  openBracketRanges(text).map(([s, e]) => text.slice(s, e));

describe("openBracketRanges: 낱말 바로 뒤 여는 괄호는 앞 낱말과 괄호 안 첫 조각까지 묶는다", () => {
  it("괄호 안에 빈칸이 있으면 앞 낱말부터 첫 조각까지(「활로(숨」)", () => {
    expect(openGlued("빈 점을 활로(숨 쉴 곳)라고 해요")).toEqual(["활로(숨"]);
  });

  it("괄호 안에 빈칸이 없으면 낱말 통째로(「카드(손패)가」), 여는 낫표도 같다", () => {
    expect(openGlued("손에 든 카드(손패)가 늘어나요")).toEqual([
      "카드(손패)가",
    ]);
    expect(openGlued("이것을「원카드」라 해요")).toEqual([
      "이것을「원카드」라",
    ]);
  });

  it("낱말의 첫 여는 괄호 앞에 다른 글자가 있을 때만 묶는다(괄호 앞 빈칸, 괄호로 시작하는 낱말은 묶지 않는다)", () => {
    expect(openGlued("빈 점을 활로 (숨 쉴 곳)라고 해요")).toEqual([]);
    expect(openGlued("「원카드」를 외쳐요")).toEqual([]);
    expect(openGlued("(가)나(다 라")).toEqual([]);
  });

  it(`${GLUE_MAX_CHARS}자를 넘는 낱말은 묶지 않는다`, () => {
    const fits = `${"가".repeat(GLUE_MAX_CHARS - 2)}(나`;
    expect(openGlued(`${fits} 다`)).toEqual([fits]);
    expect(openGlued(`가${fits} 다`)).toEqual([]);
  });

  it("「·」로 이은 긴 낱말은 조각마다 묶는다(체스 해설 「퀸(d4)·나이트 / (g2)는」으로 갈리지 않게)", () => {
    expect(openGlued("풀어도 퀸(d4)·나이트(g2)는 남아요")).toEqual([
      "퀸(d4)·",
      "나이트(g2)는",
    ]);
    // 짧으면 전처럼 낱말 통째로, 괄호 안의 「·」에서 나뉜 뒤 조각은 여는 괄호가 없어 묶지 않는다
    expect(openGlued("킹(a8)·퀸(b5)을")).toEqual(["킹(a8)·퀸(b5)을"]);
    expect(openGlued("자리(앞-왼쪽·앞-오른쪽)에")).toEqual(["자리(앞-왼쪽·"]);
  });

  it("RichText는 굵은 글씨 표시를 글자 수에 넣지 않고, 굵은 앞 낱말과 괄호 안 첫 조각을 한 묶음으로 그린다", () => {
    const front = "가".repeat(GLUE_MAX_CHARS - 2);
    expect(richRuns(`**${front}**(나 다)`)).toEqual([
      { text: front, bold: true, glue: 0 },
      { text: "(나", bold: false, glue: 0 },
      { text: " 다)", bold: false, glue: -1 },
    ]);
  });

  it(`glueRanges에서 긴 괄호 낱말은 「·」 조각과 「)에」로 나뉘어 묶음마다 ${GLUE_MAX_CHARS}자 안이다`, () => {
    const parts = allGlued("자리(앞-오른쪽·앞-왼쪽·위-앞·아래-앞)에 모아요");
    // 「·」 뒤 마지막 조각의 붙임표 덩이(「아래-앞」, hyphenRanges)도 따로 묶인다
    expect(parts).toEqual([
      "자리(앞-오른쪽·",
      "앞-왼쪽·",
      "위-앞·",
      "아래-앞",
      ")에",
    ]);
  });

  it("glueRanges에서 「·」·괄호 뒤 조사 묶음과 겹쳐도 한 낱말을 넘지 않는다", () => {
    expect(allGlued("위·아래(가)를 봐요")).toEqual(["위·아래(가)를"]);
    expect(allGlued("점을 활로(숨 쉴 곳)라고 해요")).toEqual([
      "활로(숨",
      ")라고",
    ]);
  });
});

// `break-keep`도 한글과 「·」 사이는 앞뒤 모두 끊는다(「제철 하늘 / ·달의 길」, Chrome으로 잼, 2026-12-09)
const dotGlued = (text: string) =>
  middotRanges(text).map(([s, e]) => text.slice(s, e));

describe("middotRanges: 가운뎃점은 앞 조각과 묶고, 뒤는 줄바꿈 자리로 남긴다", () => {
  it("「·」와 바로 앞 조각을 묶는다(「더블· / 소행성대」는 되고 「더블 / ·소행성대」는 안 된다)", () => {
    expect(dotGlued("제철 하늘·달의 길")).toEqual(["하늘·"]);
    expect(dotGlued("더블·소행성대를 봐요")).toEqual(["더블·"]);
  });

  it("긴 나열은 조각마다 따로 묶어 「·」 뒤에서 줄을 바꿀 수 있다(상자를 넘치지 않게)", () => {
    expect(dotGlued("하나·둘·셋·넷·다섯")).toEqual([
      "하나·",
      "둘·",
      "셋·",
      "넷·",
    ]);
  });

  it("앞이 빈칸이거나 글 첫머리면 묶지 않는다(꼬리표 「12수째 · 따낸 돌」)", () => {
    expect(dotGlued("1판 12수째 · 따낸 돌")).toEqual([]);
    expect(dotGlued("·하나")).toEqual([]);
  });

  it(`앞 조각과 「·」가 「·」까지 ${GLUE_MAX_CHARS}자를 넘으면 묶지 않는다`, () => {
    expect(dotGlued(`${"가".repeat(GLUE_MAX_CHARS - 1)}·나`)).toHaveLength(1);
    expect(dotGlued(`${"가".repeat(GLUE_MAX_CHARS)}·나`)).toEqual([]);
  });

  it("RichText는 굵은 글씨 표시를 글자 수에 넣지 않고, 굵은 앞 조각과 「·」를 한 묶음으로 그린다", () => {
    const front = "가".repeat(GLUE_MAX_CHARS - 1);
    expect(richRuns(`**${front}**·나`)).toEqual([
      { text: front, bold: true, glue: 0 },
      { text: "·", bold: false, glue: 0 },
      { text: "나", bold: false, glue: -1 },
    ]);
  });

  it("glueRanges에서 괄호·숫자 묶음 안에 든 「·」는 그 묶음에 합쳐져 길어지지 않는다", () => {
    expect(allGlued("길(하늘·달)을 봐요")).toEqual(["길(하늘·달)을"]);
    expect(allGlued("1번·2번은 같아요")).toEqual(["1번·2번은"]);
    expect(allGlued("더블·소행성대를 봐요")).toEqual(["더블·"]);
  });
});

// `break-keep`도 한글 사이 붙임표 뒤는 끊는다(F2L 공식 연습 고르기 카드 「엣지 블럭 위- / 오른쪽」, Chrome으로 잼, 2026-12-14)
const hyphenGlued = (text: string) =>
  hyphenRanges(text).map(([s, e]) => text.slice(s, e));

describe("hyphenRanges: 붙임표로 이은 한글 자리 이름은 한 묶음이다", () => {
  it("붙임표 양쪽 한글 덩이를 묶고 뒤 쉼표는 묶지 않는다", () => {
    expect(
      hyphenGlued("코너 블럭 흰색 앞 · 엣지 블럭 위-오른쪽, 초록이 위"),
    ).toEqual(["위-오른쪽"]);
    expect(hyphenGlued("앞-왼쪽 위에서 뒤-오른쪽 위로")).toEqual([
      "앞-왼쪽",
      "뒤-오른쪽",
    ]);
  });

  it("한쪽이 한글이 아니면 묶지 않는다(「R-U」·「3-4」)", () => {
    expect(hyphenGlued("R-U 다음 3-4판")).toEqual([]);
  });

  it(`붙임표 덩이가 ${GLUE_MAX_CHARS}자를 넘으면 묶지 않는다`, () => {
    expect(hyphenGlued(`가-${"나".repeat(GLUE_MAX_CHARS - 2)}`)).toHaveLength(
      1,
    );
    expect(hyphenGlued(`가-${"나".repeat(GLUE_MAX_CHARS - 1)}`)).toEqual([]);
  });

  it("glueRanges에서 가운뎃점·괄호 묶음과 겹치면 하나로 합친다", () => {
    expect(allGlued("앞-오른쪽·앞-왼쪽")).toEqual(["앞-오른쪽·", "앞-왼쪽"]);
    expect(allGlued("자리(위-앞)에")).toEqual(["자리(위-앞)에"]);
  });
});

// `break-keep`도 「✓ / 예요」·「× / 로」·「흰 / ↔노랑」처럼 기호와 한글 사이는 끊는다(Chrome으로 잼, 2026-12-23)
describe("symbolRanges: 기호 뒤에 한글이 붙은 낱말은 한 묶음이다", () => {
  const symbolGlued = (text: string) =>
    symbolRanges(text).map(([s, e]) => text.slice(s, e));

  it("표시·화살표·도형·곱셈 기호와 뒤 조사·어미를 묶는다", () => {
    expect(symbolGlued("마친 쪽은 ✓예요. ▶로 넘기고 ←로 돌아가요.")).toEqual([
      "✓예요.",
      "▶로",
      "←로",
    ]);
    expect(symbolGlued("금지 자리를 ×로 보이고 □와 이어져요. ★는 나")).toEqual([
      "×로",
      "□와",
      "★는",
    ]);
    expect(symbolGlued("돌 ●●●가 놓이면")).toEqual(["●●●가"]);
  });

  it("기호 앞에 한글이 붙어 있으면 앞 글까지 낱말 통째로 묶는다", () => {
    expect(symbolGlued("흰↔노랑, 초록↔파랑, 빨강↔주황이 맞은편")).toEqual([
      "흰↔노랑,",
      "초록↔파랑,",
      "빨강↔주황이",
    ]);
  });

  it("뒤가 빈칸·숫자·영문이거나, 끊지 않는 기호(①·+)이거나, 카드 무늬면 묶지 않는다", () => {
    expect(symbolGlued("정답 ✓ 다음 → 끝, 2×2, ×A")).toEqual([]);
    expect(symbolGlued("①은 +가 붙어요")).toEqual([]);
    expect(symbolGlued("♠는 ◆가 ♥를 ♣이")).toEqual([]);
  });

  it(`낱말이 ${GLUE_MAX_CHARS}자를 넘으면 기호부터 묶고, 그것도 넘으면 묶지 않는다`, () => {
    const front = "가".repeat(GLUE_MAX_CHARS);
    expect(symbolGlued(`${front}×로`)).toEqual(["×로"]);
    expect(symbolGlued(`×${"가".repeat(GLUE_MAX_CHARS - 1)}`)).toHaveLength(1);
    expect(symbolGlued(`×${front}`)).toEqual([]);
  });

  it("glueRanges에도 들어 괄호·낫표 묶음과 겹치면 하나로 합친다", () => {
    expect(allGlued("표시(✓)는 「×로」라고 적어요")).toEqual([
      "표시(✓)는",
      "「×로」라고",
    ]);
    expect(allGlued("마친 쪽은 ✓예요.")).toEqual(["✓예요."]);
  });
});

// 한글과 빼기 기호(−) 사이도 끊는다(마이티 규칙 고치기 점수 식 「(공약 / −최소)×2」, Chrome으로 잼, 2026-12-23)
describe("minusRanges: 빈칸 없이 쓴 빼기는 한 묶음이다", () => {
  const minusGlued = (text: string) =>
    minusRanges(text).map(([s, e]) => text.slice(s, e));

  it("기호 양쪽 한글·숫자까지 묶는다", () => {
    expect(minusGlued("부르는 게 값 — (공약−최소+1)×2")).toEqual(["공약−최소"]);
    expect(minusGlued("(공약−최소)+(최소−득점)×2")).toEqual([
      "공약−최소",
      "최소−득점",
    ]);
    expect(minusGlued("득점−10")).toEqual(["득점−10"]);
  });

  it("앞이 한글이 아니거나 빈칸으로 띄운 빼기는 묶지 않는다", () => {
    expect(minusGlued("점수 카드 −1장, 공약 − 최소, 53−10")).toEqual([]);
  });

  it("glueRanges에도 들어 규칙 고치기 화면의 식에 걸린다", () => {
    expect(
      glueRanges("눈에는 눈 — 득점−공약").map(([s, e]) =>
        "눈에는 눈 — 득점−공약".slice(s, e),
      ),
    ).toEqual(["득점−공약"]);
  });
});

/** 규칙 고치기와 용어 사전·용어 풀이 화면 소스 */
const mightySheets: Record<string, string> = import.meta.glob(
  ["../rules/RuleEditor.tsx", "./GlossarySheet.tsx", "../TermHint.tsx"],
  { query: "?raw", import: "default", eager: true },
);

describe("규칙 고치기·용어 사전·용어 풀이: 설명 칸은 묶음을 거쳐 그린다", () => {
  it("화면 셋을 읽는다", () => {
    expect(Object.keys(mightySheets)).toHaveLength(3);
  });

  it("설명 칸(`{hint}`, `{o.label}`, `<SuitText text={t.meaning} />`, `{term.aka}` 등)을 날글로 그리지 않는다", () => {
    const raw =
      /(?<![=$])\{\s*(?:hint|label|o\.label|\w+\.(?:meaning|aka|general))\s*\}|<SuitText text=\{/g;
    expect(
      Object.values(mightySheets).flatMap((src) => src.match(raw) ?? []),
    ).toEqual([]);
  });
});

describe("RichText: 묶은 자리는 줄이 바뀌지 않는 묶음으로 그리고, 글자는 그대로다", () => {
  it("가운뎃점은 앞 조각과 묶음 하나에 넣고, 뒤 조각은 묶음 밖에 둔다", () => {
    const html = renderToStaticMarkup(<RichText text="제철 하늘·달의 길" />);
    expect(html).toBe(
      '제철 <span class="whitespace-nowrap" data-keep-josa="true">하늘·</span>달의 길',
    );
  });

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

// 수 배우기(체스·바둑·장기·오목) 화면 틀과 판 게임 결과 상자. 문제 해설·묶음 소개·수순 설명·결과 글을 날글로 그리면
// 「비숍(f3) / 을」처럼 닫는 괄호 뒤에서 줄이 바뀐다(2026-12-14 체스 전술 해설 #680 독자 점검)
const studyScreens: Record<string, string> = import.meta.glob(
  [
    "../study/PuzzleScreen.tsx",
    "../study/LineScreen.tsx",
    "../study/StudyHome.tsx",
    "../RoundOutcome.tsx",
  ],
  { query: "?raw", import: "default", eager: true },
);

describe("수 배우기 화면: 해설·소개·수순 설명·결과 글은 묶음을 거쳐 그린다", () => {
  it("문제·수순·묶음 목록 화면과 결과 상자 넷을 읽는다", () => {
    expect(Object.keys(studyScreens)).toHaveLength(4);
  });

  it("글을 날글(`{line}`, `{n.note}`, `{set.summary}`, `{status}`)로 그리지 않는다", () => {
    const raw =
      />\s*\{\s*(?:line|n\.note|line\.summary|unit\.summary|set\.summary|status|summary)\s*\}/g;
    const bad = Object.entries(studyScreens).flatMap(([file, src]) =>
      [...src.matchAll(raw)].map((m) => `${file}: ${m[0].trim()}`),
    );
    expect(bad).toEqual([]);
  });
});

// 게임마다 배우기 장면을 그리는 화면(장기 따라 두기·맞붙기, 화투 그림, 은하 공문 카드 등). 공용 틀만 보면 실제로 쓰는 장면
// 화면이 날글이어도 지나간다(2026-12-14 #683 리뷰: 장기 PlayScene의 맞혀 보기 까닭·수 설명이 날글이었고, 고친 곳은 부르지 않는
// 함수였다). 글을 담는 칸 이름(까닭·질문·수 설명·그림 설명·카드 글 등)을 날글로 그리면 실패한다
const sceneScreens: Record<string, string> = import.meta.glob(
  [
    "../../*/components/*-scenes.tsx",
    "../../*/components/*-tutorial.tsx",
    "../../*/learn/kit.tsx",
  ],
  { query: "?raw", import: "default", eager: true },
);

describe("게임 배우기 장면: 장면 글은 묶음을 거쳐 그린다", () => {
  it("장기 장면·맞붙기, 장기 배우기, 화투 배우기, 은하 배우기를 읽는다", () => {
    expect(Object.keys(sceneScreens)).toEqual(
      expect.arrayContaining([
        "../../janggi/components/janggi-scenes.tsx",
        "../../janggi/components/janggi-matchup-scenes.tsx",
        "../../janggi/components/janggi-tutorial.tsx",
        "../../hwatu/learn/kit.tsx",
        "../../galaxy/components/galaxy-tutorial.tsx",
      ]),
    );
  });

  it("글 칸(`{guess.why}`, `{scenario.notes?.[i]}`, `{result.reason}`, `{card.text}` 등)을 날글로 그리지 않는다", () => {
    const raw =
      /(?:>|\{" "\})\s*\{\s*[a-zA-Z]+(?:\??\.[a-zA-Z]+)*\??\.(?:why|ask|notes\??\.\[\w+\]|note|reason|caption|text|summary|explain|body|hint|status)\s*\}/g;
    const bad = Object.entries(sceneScreens).flatMap(([file, src]) =>
      [...src.matchAll(raw)].map((m) => `${file}: ${m[0].trim()}`),
    );
    expect(bad).toEqual([]);
  });
});

// 화면에 바로 적은 글(`<span>금지 자리를 ×로 보이기</span>`, `{me ? "★는 …" : ""}`)은 묶음을 거치지 않으면 「× / 로」로 갈린다
const allScreens: Record<string, string> = import.meta.glob(
  ["../../**/*.tsx", "!../../**/*.test.tsx"],
  { query: "?raw", import: "default", eager: true },
);

/** `KeepJosaTree`가 묶는 글을 뺀, JSX에 바로 적은 글 가운데 기호 뒤에 한글이 붙은 것 */
function rawSymbolTexts(src: string): string[] {
  const rest = src.replace(/<KeepJosaTree>[\s\S]*?<\/KeepJosaTree>/g, "");
  return sourceTexts(rest)
    .filter(({ start }) =>
      // JSX 글, `{"…"}`, `{a ? "…" : "…"}`, `{a && "…"}`, `{a || "…"}`, `{a ?? "…"}`(괄호로 감싼 것까지)
      /(?:[>}?:{]|&&|\|\|)\s*\(?\s*["'`]?$/.test(rest.slice(0, start)),
    )
    .filter(
      // `sourceTexts`는 템플릿의 `${…}` 자리를 「○」로 바꾼다. 값이 올 자리라 기호로 보지 않는다
      ({ text, key }) =>
        !key && symbolRanges(text.replaceAll("○", "0")).length > 0,
    )
    .map(({ text }) => text);
}

describe("화면에 바로 적은 글: 기호 뒤에 한글이 붙으면 묶음을 거쳐 그린다", () => {
  it("날글과 조건으로 고른 날글을 찾고, 묶음을 거친 글은 지나간다", () => {
    expect(
      rawSymbolTexts(
        '<p><span>금지 자리를 ×로 보이기</span>{me ? "★는 내 등록증" : ""}</p>',
      ),
    ).toEqual(["금지 자리를 ×로 보이기", "★는 내 등록증"]);
    expect(
      rawSymbolTexts(
        `<p>{me && "★는 등록증"}{"×로 보이기"}{me && ("✓예요")}{name ?? '△는 이름'}</p>`,
      ),
    ).toEqual(["★는 등록증", "×로 보이기", "✓예요", "△는 이름"]);
    expect(
      rawSymbolTexts(
        '<p><RichText text="×로" /><KeepJosaTree>{me ? "★는" : ""}</KeepJosaTree></p>',
      ),
    ).toEqual([]);
  });

  it("오목 옵션과 별 따기 랑데부를 비롯한 웹 화면에 날글이 없다", () => {
    expect(Object.keys(allScreens)).toEqual(
      expect.arrayContaining([
        "../../omok/components/OmokApp.tsx",
        "../../stardraw/learn/RendezvousToy.tsx",
      ]),
    );
    const bad = Object.entries(allScreens).flatMap(([file, src]) =>
      rawSymbolTexts(src).map((text) => `${file}: ${text}`),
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
