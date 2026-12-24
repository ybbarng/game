// 큐브 배우기 화면 글에 고정 규칙 1절이 막은 틀 문장·가리킴말과 2절이 화면 글에서 뺀 낱말 「과정」·「단원」이 없는지 본다
// (docs/standing-rules.md 1·2절, 2026-11-28 사용자 「문제를 찾았으면 고쳐야지」). 배우기 구조 이름은 해법 > 강의 > n강 > 쪽,
// 맞추는 차례는 단계·걸음이다(docs/47 1-1). 글은 강의마다 강의 이름·요약, 강 이름·요약, 쪽 글(문제·설명·덩어리 포함)과
// 해 보기 목표 글(GOALS)이다.
import { describe, expect, it } from "vitest";

import { sourceTexts } from "@/lib/source-texts";
import { GLUED_SENTENCE } from "@/study/tone";

import { COURSES } from "./courses";
import { stepText } from "./term-places";
import { GOALS } from "./types";

interface Place {
  where: string;
  text: string;
}

function places(): Place[] {
  const out: Place[] = [];
  for (const c of COURSES) {
    out.push({
      where: `${c.id} 강의 이름·요약`,
      text: `${c.title}\n${c.summary}`,
    });
    for (const s of c.stages ?? [])
      out.push({ where: `${c.id} 단계 ${s.title}`, text: s.title });
    for (const l of c.lessons) {
      out.push({
        where: `${l.id} 강 이름·요약`,
        text: `${l.title}\n${l.summary}`,
      });
      for (const [i, s] of l.steps.entries())
        out.push({ where: `${l.id} ${i + 1}쪽`, text: stepText(s) });
    }
  }
  for (const [name, text] of Object.entries(GOALS))
    out.push({ where: `목표 ${name}`, text });
  return out;
}

/** 사이트 큐브 화면 소스(시험·시험 자료는 뺀다). 강 글 자료도 들지만 위 `places`가 이미 보는 글과 같다 */
const CUBE_SOURCES: Record<string, string> = import.meta.glob(
  [
    "../**/*.{ts,tsx}",
    "../../app/cube/**/*.{ts,tsx}",
    "!../**/*.test.{ts,tsx}",
    "!../**/*-fixture.ts",
    "!../**/__test__/**",
    // 네이티브 공통 시험 자료(화면 글이 아니다)
    "!../native/**",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 화면 글에서 뺀 낱말(2절 배우기 구조 이름). 「과정」은 일반어 꼴(「맞추는 과정」 등)도 쓰지 않아 예외가 없다 */
const BANNED_WORDS = /과정|단원/;

/**
 * 1절 틀 문장·가리킴말: 「이번 ○○에서는」, 「이 ○○에서는」, 「화면의 큐브는 …상태예요」. 「앞 단원에서」·「앞 과정」은
 * 낱말 시험이 잡는다. 앞 강의 내용을 가리켜야 하면 「앞 강」·「○강 「…」」처럼 구조 이름으로 부른다
 */
const FRAMES = [
  /이번 (강|강의|쪽)에서는/,
  /이 (강|강의|쪽)에서는/,
  /화면의 \S+는[^.]*상태예요/,
  // 2026-12-05 처음 온 사람 점검: 「이번 큐브는 …」, 「화면의 큐브는 맞춘 큐브에서 …」도 같은 틀이다
  /이번 큐브는/,
  /화면의 \S+는 맞춘 큐브에서/,
  // 2026-12-06 ZZ 강 점검(docs/47 16-82): 「화면은 …상태예요」·「화면은 …큐브예요」도 같은 틀이다
  /화면은 [^.]*(상태예요|큐브예요)/,
];

/** 걸린 곳마다 그 문장(실패 글에 고칠 문장이 바로 보이게) */
const hits = (re: RegExp) =>
  places().flatMap((p) =>
    p.text
      .split(/(?<=[.?!])\s+|\n/)
      .filter((s) => re.test(s))
      .map((s) => `${p.where}: ${s}`),
  );

describe("큐브 배우기 화면 글의 구조 낱말과 첫머리 틀(standing-rules 1·2절)", () => {
  it("화면 글에 「과정」·「단원」을 쓰지 않는다(강의·강·쪽으로 부른다)", () => {
    expect(hits(BANNED_WORDS)).toEqual([]);
  });

  it("큐브 화면 소스의 글(단추·제목·안내, 시연 출처 메모 `source` 빼고)에도 「과정」·「단원」이 없다", () => {
    const found = Object.entries(CUBE_SOURCES).flatMap(([file, src]) =>
      sourceTexts(src)
        .filter((t) => t.key !== "source" && BANNED_WORDS.test(t.text))
        .map((t) => `${file}:${t.line}: ${t.text}`),
    );
    expect(found).toEqual([]);
  });

  it("해법 별칭(「신광사 해법」·「프리드리히 해법」)은 해법 자료의 둘째 이름 칸과 그 이름의 유래를 밝히는 강 글에만 있다", () => {
    // 해법을 이름으로 부르는 곳(이동 경로·다음 해법·이어서 하기 등)은 공식 이름 「○○ 해법」만 쓰고, 별칭은 해법 카드와
    // 해법 화면 머리(`MapMethod.alias`를 그리는 `MethodAlias`)에만 보인다(2026-11-28 사용자, docs/47 16-38).
    // CFOP 한눈에 첫 쪽은 이름의 유래를 밝히는 글이라 둔다
    const ALLOWED = [
      "./lessons-cfop.ts: 프리드리히 해법",
      "./solve-map.ts: 신광사 해법",
      "./solve-map.ts: 프리드리히 해법",
    ];
    const found = Object.entries(CUBE_SOURCES).flatMap(([file, src]) =>
      sourceTexts(src).flatMap((t) =>
        ["신광사 해법", "프리드리히 해법"]
          .filter((alias) => t.text.includes(alias))
          .map((alias) => `${file}: ${alias}`),
      ),
    );
    expect([...new Set(found)].sort()).toEqual(ALLOWED);
  });

  it("되돌린 옛 이름 「마지막 층을 공식으로」로 해법·강의를 부르지 않는다: 이름은 「2단계 OLL·PLL」", () => {
    // 2026-11-29 사용자 확정: 다른 해법도 공식을 써서 이 해법만 공식이라는 뜻으로 읽힌다(docs/47 16-39). 하는 일을
    // 풀어 쓰는 일반 문장(「마지막 층을 공식으로 바꿔」)은 이름이 아니라 괜찮다
    const found = Object.entries(CUBE_SOURCES).flatMap(([file, src]) =>
      sourceTexts(src)
        .filter((t) =>
          /「마지막 층을 공식으로」|마지막 층을 공식으로 해법/.test(t.text),
        )
        .map((t) => `${file}: ${t.text}`),
    );
    expect(found).toEqual([]);
  });

  it("「이번 강에서는」·「이 강의에서는」 같은 가리킴 틀과 「화면의 큐브는 …상태예요」로 열지 않는다", () => {
    expect(FRAMES.flatMap(hits)).toEqual([]);
  });

  it("마침표 뒤에 다음 문장을 빈칸 없이 붙이지 않는다", () => {
    expect(hits(GLUED_SENTENCE)).toEqual([]);
  });

  it("2×2 해 보기 목표 글은 색끼리 맞추는 「옆색」 대신 제자리·방향으로, 층은 「위 층」·「아래 층」으로 띄어 쓴다", () => {
    // 2026-12-05 2×2 처음 온 사람 점검: 「흰 코너 넷이 옆색까지 맞음」, 「아래층과 이어지는 자리」. 2×2는 센터 블럭이
    // 없어 옆색이 무엇과 맞는지 기준이 없다(서두 개념은 조각을 제자리에 바른 방향으로)
    const goals = Object.entries(GOALS);
    expect(
      goals.filter(([k, t]) => k.startsWith("2x2-") && t.includes("옆색")),
    ).toEqual([]);
    expect(goals.filter(([, t]) => /윗층|위층|아래층/.test(t))).toEqual([]);
  });

  it("강 안의 다른 쪽을 「단계」로 가리키지 않는다(「다음 쪽에서 봐요」, 「단계」는 맞추는 차례)", () => {
    // 2026-12-05 2×2 처음 온 사람 점검: 2×2 윗면·위 층 자리 첫 쪽의 「다음 단계에서 이때 무엇을 칠지 봐요」, 야우의
    // 「뒤 단계에서 봐요」·「앞 단계에서 2U'를 친」이 다음·앞 쪽을 가리켰다
    expect(hits(/(다음|앞|뒤) 단계에서 (이때|봐요|\S+를 친|\S+를 쳤)/)).toEqual(
      [],
    );
  });
});
