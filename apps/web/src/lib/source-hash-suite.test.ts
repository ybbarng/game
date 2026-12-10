import { describe, expect, it } from "vitest";

import { codeOnly, sourceHash } from "./source-hash-suite";

const BASE = [
  "// 머리 주석: 무엇을 하는 파일인지",
  "import { a } from './a';",
  "",
  "/** 값을 두 배로 */",
  "export function twice(x: number): number {",
  "  return x * 2; // 두 배",
  "}",
  "",
].join("\n");

describe("codeOnly: 주석과 빈 줄을 뺀 코드", () => {
  it("줄 주석·블록 주석·빈 줄·줄 끝 빈칸을 뺀다", () => {
    expect(codeOnly(BASE)).toBe(
      [
        "import { a } from './a';",
        "export function twice(x: number): number {",
        "  return x * 2;",
        "}",
      ].join("\n"),
    );
  });

  it("따옴표 문자열 안의 // 와 /* 는 그대로 둔다", () => {
    expect(
      codeOnly(`const u = "https://a.b/*x*/"; // 주소\nconst v = 'a // b';`),
    ).toBe(`const u = "https://a.b/*x*/";\nconst v = 'a // b';`);
  });

  it('문자열 안의 따옴표 탈출(\\")은 문자열을 끝내지 않는다', () => {
    expect(codeOnly(`const s = "a\\" // b"; // c`)).toBe(
      `const s = "a\\" // b";`,
    );
  });

  // 아래 두 시험은 소스 글 속 템플릿 자리를 다루므로 따옴표 문자열 안에 템플릿 자리 꼴을 일부러 쓴다
  it("템플릿 글 안의 // 와 빈 줄은 그대로 두고, 템플릿 자리 안의 주석은 뺀다", () => {
    const text =
      // biome-ignore lint/suspicious/noTemplateCurlyInString: 소스 글 속 템플릿 자리
      "const t = `a // b\n\n  ${x /* 주석 */ + `in // ${y}`} c /* d */`; // 끝";
    expect(codeOnly(text)).toBe(
      // biome-ignore lint/suspicious/noTemplateCurlyInString: 소스 글 속 템플릿 자리
      "const t = `a // b\n\n  ${x  + `in // ${y}`} c /* d */`;",
    );
  });

  it("템플릿 자리 안의 중괄호는 템플릿을 닫지 않는다", () => {
    // biome-ignore lint/suspicious/noTemplateCurlyInString: 소스 글 속 템플릿 자리
    expect(codeOnly("const t = `${f({ a: 1 })} // 글`; // 주석")).toBe(
      // biome-ignore lint/suspicious/noTemplateCurlyInString: 소스 글 속 템플릿 자리
      "const t = `${f({ a: 1 })} // 글`;",
    );
  });

  it("정규식 안의 // 와 [/] 는 그대로 둔다", () => {
    expect(
      codeOnly(
        "const r = /\\/\\/[/]x/g; // 주석\nif (/a/.test(s)) return /b\\//;",
      ),
    ).toBe("const r = /\\/\\/[/]x/g;\nif (/a/.test(s)) return /b\\//;");
  });

  it("값 뒤의 / 는 나누기로 보고 뒤의 줄 주석을 뺀다", () => {
    expect(
      codeOnly("const h = (a + b) / 2 / c; // 'x' 반\nconst k = n / m;"),
    ).toBe("const h = (a + b) / 2 / c;\nconst k = n / m;");
  });

  it("주석이 없는 JSON은 빈 줄과 줄 끝 빈칸만 뺀다", () => {
    expect(codeOnly('{\n  "url": "https://x//y",  \n\n  "n": 1\n}\n')).toBe(
      '{\n  "url": "https://x//y",\n  "n": 1\n}',
    );
  });
});

describe("sourceHash: 코드만 센 지문", () => {
  const hash = (text: string) => sourceHash({ "./a.ts": text });

  it("주석만 고치거나 더하고 빈 줄을 바꾼 소스는 지문이 같다", () => {
    const commentsChanged = BASE.replace(
      "머리 주석: 무엇을 하는 파일인지",
      "머리 주석 고침",
    )
      .replace("/** 값을 두 배로 */", "/**\n * 값을 두 배로 돌려준다\n */\n\n")
      .replace("// 두 배", "// 곱하기 2   ");
    expect(commentsChanged).not.toBe(BASE);
    expect(hash(commentsChanged)).toBe(hash(BASE));
  });

  it("코드 한 글자를 바꾸면 지문이 달라진다", () => {
    expect(hash(BASE.replace("x * 2", "x * 3"))).not.toBe(hash(BASE));
  });

  it("문자열 안의 // 뒤 글자를 바꾸면 지문이 달라진다", () => {
    expect(hash('const u = "a // b";')).not.toBe(hash('const u = "a // c";'));
  });

  it("경로가 다르면 내용이 같아도 지문이 다르다", () => {
    expect(sourceHash({ "./b.ts": BASE })).not.toBe(hash(BASE));
  });

  it("지문은 16자리 16진수다", () => {
    expect(hash(BASE)).toMatch(/^[0-9a-f]{16}$/);
  });
});

/** 게임마다의 지문 파일(이 파일과 시험 빼고) */
const HASH_SUITES: Record<string, string> = import.meta.glob(
  ["../**/*-hash-suite.ts", "!./source-hash-suite.ts"],
  { query: "?raw", import: "default", eager: true },
);

describe("모든 bench 기록 지문 파일이 이 공용 셈을 쓴다", () => {
  it("지문 파일이 여럿 있다", () => {
    expect(Object.keys(HASH_SUITES).length).toBeGreaterThanOrEqual(11);
  });

  it.each(Object.keys(HASH_SUITES))(
    "%s: 지문을 따로 세지 않고 sourceHash를 부른다",
    (path) => {
      const text = HASH_SUITES[path] ?? "";
      expect(text).toContain("sourceHash(");
      expect(text).not.toContain("0x811c9dc5");
    },
  );
});
