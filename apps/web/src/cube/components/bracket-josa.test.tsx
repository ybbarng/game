// 큐브 강 글도 닫는 괄호·낫표 뒤 조사에서 줄이 바뀌지 않게 묶는지 본다(고정 규칙 3절 줄바꿈, 2026-12-06).
// `break-keep`도 「(오른쪽 면) / 을」·「「위험한 회전」 / 이」처럼 닫는 괄호 뒤에서 줄을 바꾼다(Chrome으로 잼, #555).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { glueGroups, KeepJosa } from "@/components/KeepJosa";
import { glueParts, hasGlue } from "@/lib/bracket-josa";
import { COURSES } from "../learn/courses";
import { CubeIntroSteps, MORE_STEPS, READ_STEPS } from "./CubeIntroApp";
import { moveTextItems } from "./MoveChip";

/** 그린 HTML에서 태그를 걷어 낸 글 */
const plain = (html: string) =>
  html.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'");
const KEEP = '<span class="whitespace-nowrap" data-keep-josa="true">';
/** 안에 다른 태그가 없는 묶음 */
const KEPT_SPAN = new RegExp(`${KEEP}[^<]*</span>`, "g");
/** 줄바꿈 없는 묶음 안의 글(묶음 안에 칩 span이 있어도 짝을 세어 자른다) */
function kept(html: string): string[] {
  const out: string[] = [];
  for (let at = html.indexOf(KEEP); at >= 0; at = html.indexOf(KEEP, at)) {
    let depth = 0;
    let i = at;
    do {
      const open = html.indexOf("<span", i + 1);
      const close = html.indexOf("</span>", i + 1);
      if (open >= 0 && open < close) {
        depth++;
        i = open;
      } else {
        depth--;
        i = close;
      }
    } while (depth >= 0 && i >= 0);
    out.push(plain(html.slice(at, i)));
    at = i;
  }
  return out;
}

describe("glueParts: 글을 묶음 경계에서 자른다", () => {
  it("묶음 자리와 그 밖을 나누고, 이으면 원래 글이다(낫표 안에 빈칸이 있으면 닫는 낫표부터)", () => {
    const text = "앞면(초록)을 보고 「위험한 회전」이 뭔지 봐요";
    const parts = glueParts(text);
    expect(parts.map((p) => p.text).join("")).toBe(text);
    expect(parts.filter((p) => p.glue >= 0).map((p) => p.text)).toEqual([
      "앞면(초록)을",
      "」이",
    ]);
  });

  it("글 일부만 잘라도 묶음 번호는 글 전체에서 찾은 것과 같다(공식 칩 사이 조각)", () => {
    const text = "앞면(F)을 보고 「R U」를 쳐요";
    // 「R U」의 U 뒤부터: 둘째 묶음(」를)은 번호 1
    const from = text.indexOf("」");
    expect(glueParts(text, undefined, from, text.length)).toEqual([
      { text: "」를", glue: 1 },
      { text: " 쳐요", glue: -1 },
    ]);
  });
});

describe("KeepJosa: 날글을 묶음을 넣어 그리고, 글자는 그대로다", () => {
  it("묶음은 whitespace-nowrap, 보이는 글은 원래 글과 같다", () => {
    const text = "흰 십자(아랫면)를 맞춘 뒤 「첫층」이 와요.";
    const html = renderToStaticMarkup(<KeepJosa text={text} />);
    expect(plain(html)).toBe(text);
    expect(kept(html)).toEqual(["십자(아랫면)를", "「첫층」이"]);
  });
});

describe("강 본문(MoveText): 공식 칩이 섞여도 괄호·낫표 뒤 조사를 묶는다", () => {
  const render = (text: string) =>
    renderToStaticMarkup(
      <div>{glueGroups(moveTextItems(text, false, null))}</div>,
    );

  it("괄호 안이 수 하나면 칩까지 한 묶음(「(R)을」), 글자는 그대로다", () => {
    const text = "오른쪽 면(R)을 돌려요.";
    const html = render(text);
    expect(plain(html)).toBe(text);
    expect(kept(html)).toEqual(["면(R)을"]);
    expect(html).toContain('data-move-chip="R"');
  });

  it("괄호 안에 빈칸이 있는 공식이면 앞 낱말과 첫 칩(「공식(R」), 닫는 괄호와 조사(「)을」)를 따로 묶는다", () => {
    const text = "공식(R U R' U')을 네 번 쳐요.";
    const html = render(text);
    expect(plain(html)).toBe(text);
    expect(kept(html)).toEqual(["공식(R", ")을"]);
  });

  // 칩 뒤 여는 괄호 앞도 끊긴다(「[R] / (오른쪽 면)을」, Chrome으로 잼, 2026-12-09)
  it("칩 바로 뒤 여는 괄호는 칩과 괄호 안 첫 조각까지 한 묶음이다(「R(오른쪽」)", () => {
    const html = render("R(오른쪽 면)을 돌려요.");
    expect(kept(html)).toEqual(["R(오른쪽", ")을"]);
    expect(html).toContain('data-move-chip="R"');
  });

  it("낫표 뒤 조사도 묶는다", () => {
    const html = render("「바보토끼이빨」을 2R로 고쳐요.");
    expect(kept(html)).toEqual(["「바보토끼이빨」을", "2R로"]);
  });

  // 칩(inline-flex)은 한 덩이라 `break-keep`도 칩과 뒤 한글 사이를 끊는다(Chrome으로 잼, 「[R] / 을」)
  it("칩 바로 뒤 조사는 칩과 한 묶음이다(「R을」·「U′를」), 글자는 그대로다", () => {
    const text = "R을 치고 U'를 쳐요.";
    const html = render(text);
    expect(plain(html)).toBe(text);
    expect(kept(html)).toEqual(["R을", "U'를"]);
    expect(html).toContain('data-move-chip="R"');
  });

  it("숫자가 든 칩 뒤 조사도 한 묶음이다(「R2를」)", () => {
    const html = render("R2를 두 번 쳐요.");
    expect(kept(html)).toEqual(["R2를"]);
    expect(html).toContain('data-move-chip="R2"');
  });

  it("칩 뒤가 빈칸이면 묶지 않는다", () => {
    expect(kept(render("R U R' U' 순서로 쳐요."))).toEqual([]);
  });

  // 칩과 「·」 사이도 앞뒤 모두 끊긴다(「R / ·U」, Chrome으로 잼, 2026-12-09)
  it("칩 뒤 가운뎃점은 칩과 한 묶음이고, 「·」 뒤 칩은 묶음 밖이다(「R·」 / 「U」)", () => {
    const text = "R·U 차례로 쳐요.";
    const html = render(text);
    expect(plain(html)).toBe(text);
    expect(kept(html)).toEqual(["R·"]);
    expect(html).toContain('data-move-chip="U"');
  });

  it("칩·칩 뒤 조사가 붙으면 낱말 통째로 한 묶음이다(「R·U를」)", () => {
    expect(kept(render("R·U를 쳐요."))).toEqual(["R·U를"]);
  });

  it("숫자·단위 뒤 조사도 칩과 함께 묶는다", () => {
    const html = render("R을 2번은 쳐요.");
    expect(kept(html)).toEqual(["R을", "2번은"]);
  });
});

describe("KeepJosa: 숫자·단위 뒤 조사도 묶는다", () => {
  it("「34.6%예요.」·「6가지,」를 줄바꿈 없는 묶음으로 그린다", () => {
    const text = "모양은 6가지, 확률은 34.6%예요.";
    const html = renderToStaticMarkup(<KeepJosa text={text} />);
    expect(plain(html)).toBe(text);
    expect(kept(html)).toEqual(["6가지,", "34.6%예요."]);
  });
});

// 강 자료의 글 칸에 실제로 묶을 자리가 많다(없으면 이 시험이 아무것도 지키지 않는다)
describe("큐브 강 자료", () => {
  const steps = COURSES.flatMap((c) => c.lessons.flatMap((l) => l.steps));
  it("쪽 글 수백 곳에 괄호·낫표나 숫자·단위 뒤 조사가 있다", () => {
    const n = steps.flatMap((s) => s.body.split("\n")).filter(hasGlue).length;
    expect(n).toBeGreaterThan(300);
  });
});

// 사이트 쓰는 법은 글이 자료가 아니라 화면 안에 있어, 그린 HTML에서 묶음 밖에 묶을 글이 남았는지 본다(2026-12-23 「✓ / 예요」)
describe("사이트 쓰는 법(CubeIntroSteps): 문단·목록 글은 묶음을 거쳐 그린다", () => {
  it.each([...READ_STEPS, ...MORE_STEPS])("%s", (id) => {
    const html = renderToStaticMarkup(<CubeIntroSteps only={[id]} />);
    let left = html;
    for (const block of html.match(KEPT_SPAN) ?? [])
      left = left.replace(block, "<br>");
    const texts = [...left.matchAll(/<(p|li)[ >].*?<\/\1>/g)]
      // 단축키 모음의 할 일 칩은 글이 flex 상자의 바로 아래라 나누면 사이가 벌어진다. 짧은 이름이라 줄을 바꾸지 않는다
      .filter((m) => !m[0].includes("data-intro-task="))
      .flatMap((m) => m[0].split(/<[^>]+>/));
    expect(texts.join("").length).toBeGreaterThan(20);
    expect(texts.filter(hasGlue)).toEqual([]);
  });
});

// 강 화면과 그 안의 표·시트가 강 자료 글을 날글로 그리면 묶음이 빠진다
const screens: Record<string, string> = import.meta.glob(
  [
    "./LearnApp.tsx",
    "./LessonActs.tsx",
    "./TryPanel.tsx",
    "./AlgChunks.tsx",
    "./RealCubeSetup.tsx",
    "./MethodLessons.tsx",
    "./BeginnerCasesSheet.tsx",
    "./TwoLookSheets.tsx",
    "./LlSheet.tsx",
  ],
  { query: "?raw", import: "default", eager: true },
);

describe("큐브 강 화면: 강 자료 글은 KeepJosa·MoveText로 그린다", () => {
  it("화면 아홉을 읽는다", () => {
    expect(Object.keys(screens)).toHaveLength(9);
  });

  it("글 칸(제목·요약·문제·설명·목표 등)을 날글로 그리지 않는다", () => {
    // JSX 글 자리의 `{값}`(속성 `x={값}`·삼항·템플릿 안은 뺀다). 강 자료 글 칸 이름이나 그 칸을 받은 지역 이름
    const raw =
      /(?<![=?:(`$]\s*)\{\s*(?:(?:quiz|step|lesson|l|c|g|n|b|done|beside|course|sheet|node|setup|taughtHint|group)\.(?:title|summary|question|why|retry|caption|says|look|grip|note|label|lead)|GOALS\[goal\]|passedText|cell|h|c|l)\s*\}/g;
    const bad = Object.entries(screens).flatMap(([file, src]) =>
      [...src.matchAll(raw)].map((m) => `${file}: ${m[0]}`),
    );
    expect(bad).toEqual([]);
  });
});
