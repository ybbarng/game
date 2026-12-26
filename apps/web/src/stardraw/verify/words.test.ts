import { describe, expect, it } from "vitest";

/**
 * 별 따기 기술 쪽 낱말과 검사 문구 말투(docs/41 3·5절, docs/36 11-74·11-75).
 *
 * 1. 화면 글·검사 문구에 「drand 회차」(→ drand 순번)와 「국장 열쇠」(→ 국장 패스키)가 없다.
 *    보는 곳: 별 따기 화면 코드, 규칙 패키지(core), 터미널 검사기. 주석과 식별자는 옛 말을 그대로 둔다.
 * 2. 장부 검사 문구(core `verify.ts`·`round-check.ts`의 `fail(…)`)는 합니다체 문장이고 마침표로 끝난다.
 *    검증 페이지와 터미널 검사기가 이 문구를 그대로 보인다.
 *
 * 파일은 `import.meta.glob`(?raw)으로 읽어 모듈 그래프에 잡히므로 `vitest --changed`도 이 시험을 돌린다.
 */

declare global {
  interface ImportMeta {
    glob<T>(
      pattern: string | string[],
      options: { query: "?raw"; import: "default"; eager: true },
    ): Record<string, T>;
  }
}

const SOURCES = import.meta.glob<string>(
  [
    "../**/*.{ts,tsx}",
    "../../app/stardraw/**/*.{ts,tsx}",
    "../../../../../packages/stardraw-core/src/*.ts",
    "../../../../../packages/stardraw-cli/src/*.ts",
    "!../**/*.test.{ts,tsx}",
    "!../../app/stardraw/**/*.test.{ts,tsx}",
    "!../../../../../packages/stardraw-core/src/*.test.ts",
    "!../../../../../packages/stardraw-cli/src/*.test.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

const CORE_CHECKS = import.meta.glob<string>(
  [
    "../../../../../packages/stardraw-core/src/verify.ts",
    "../../../../../packages/stardraw-core/src/round-check.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 주석 줄을 뺀 줄(파일 경로·줄 번호와 함께). 줄 끝 주석은 ` // ` 뒤를 자른다 */
function codeLines(files: Record<string, string>) {
  return Object.entries(files).flatMap(([path, src]) =>
    src.split("\n").flatMap((line, i) => {
      if (/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(line)) return [];
      return [
        { at: `${path}:${i + 1}`, text: line.replace(/\s\/\/\s.*$/, "") },
      ];
    }),
  );
}

describe("별 따기 기술 쪽 낱말", () => {
  it("읽어 들인 파일이 있다", () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(50);
    expect(Object.keys(CORE_CHECKS)).toHaveLength(2);
  });

  it.each([
    ["drand 회차", /drand 회차|quicknet 회차/],
    ["국장 열쇠", /국장 열쇠/],
  ])("화면 글·검사 문구에 「%s」가 없다", (_, re) => {
    const found = codeLines(SOURCES)
      .filter((l) => re.test(l.text))
      .map((l) => l.at);
    expect(found).toEqual([]);
  });

  it("장부 검사 문구는 합니다체 문장이고 마침표로 끝난다", () => {
    const messages = Object.values(CORE_CHECKS).flatMap((src) =>
      // verify.ts는 항목 이름을 먼저 받는다: fail("chain", "문장"). 문장을 변수로 넘기는 곳(fail("qualification", p))은 뺀다
      [
        ...src.matchAll(
          /fail\(\s*(?:"[a-z-]+",\s*)?(["`])((?![a-z-]+")[\s\S]*?)\1/g,
        ),
      ].map((m) => m[2] ?? ""),
    );
    expect(messages.length).toBeGreaterThan(40);
    // 「등록 …: ${problem}」처럼 다른 규칙의 문장을 이어 붙이는 것은 그 문장이 마침표를 갖는다
    const joined = /^[^:]+: \$\{[^}]+\}$/;
    expect(
      messages.filter((m) => !/(니다|\))\.$/.test(m) && !joined.test(m)),
    ).toEqual([]);
  });

  it("장부 검사 문구는 저마다 그 문구가 가리키는 항목에 실린다", () => {
    // 위에서부터 처음 맞는 것. `${label}`로 시작하는 문장은 별명이다
    const itemOf: [RegExp, string][] = [
      [/^등록 /, "registration"],
      [/^(별명 |\$\{label\})/, "nickname"],
      [/^소속 증서/, "qualification"],
      [/앵커/, "anchor"],
      [/기록 해시|회차 번호가|기록 형식/, "chain"],
      [/작업 증명/, "pow"],
      [/머클 루트|예측 수가/, "merkle"],
      [/^예측서 /, "ticket"],
      [/^봉인 시각 증거/, "seal-time"],
      [/^무효|무효여야|무효로/, "void"],
      [/drand/, "drand"],
      [/빛난 별|입상자 목록/, "draw"],
    ];
    const src =
      Object.entries(CORE_CHECKS).find(([path]) =>
        path.endsWith("/verify.ts"),
      )?.[1] ?? "";
    const problems = [
      ...src.matchAll(/fail\(\s*"([a-z-]+)",\s*(["`])([\s\S]*?)\2/g),
    ].map((m) => ({ item: m[1], message: m[3] ?? "" }));
    expect(problems.length).toBeGreaterThan(30);
    expect(
      problems.map((p) => ({
        ...p,
        item: itemOf.find(([re]) => re.test(p.message))?.[1],
      })),
    ).toEqual(problems);
  });
});
