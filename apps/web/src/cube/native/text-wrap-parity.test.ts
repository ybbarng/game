// 사이트와 Cubie 앱이 줄바꿈 묶음 기준을 같은 값으로 쓰는지 본다(docs/47 16-88, 고정 규칙 3절 줄바꿈). 붙임표 덩이 상한은
// 사이트 `GLUE_MAX_CHARS`와 앱 `TextWrap.hyphenMaxChars`에 따로 있고, 「 · 」 이음(「·」 앞 줄바꿈 없는 빈칸)은 사이트 `NAME_DOT`과
// 앱 말풍선 제목(`BubbleLines.swift`, 코어 `place.rs`·`drill.rs`)에 따로 있다. 한쪽만 바꾸면 이 시험이 깨진다.
import { describe, expect, it } from "vitest";

import { GLUE_MAX_CHARS, NAME_DOT } from "@/lib/bracket-josa";

declare global {
  interface ImportMeta {
    glob<T>(
      pattern: string | string[],
      options: { query: "?raw"; import: "default"; eager: true },
    ): Record<string, T>;
  }
}

const FILES = import.meta.glob<string>(
  [
    "../../../../cubie/Sources/CubieCore/TextWrap.swift",
    "../../../../cubie/Sources/CubieCore/BubbleLines.swift",
    "../../../../../native/cubie-native/src/place.rs",
    "../../../../../native/cubie-native/src/drill.rs",
  ],
  { query: "?raw", import: "default", eager: true },
);

function source(name: string): string {
  const key = Object.keys(FILES).find((k) => k.endsWith(name));
  expect(key, `${name}을 못 읽음`).toBeDefined();
  return FILES[key as string] as string;
}

describe("사이트·앱 줄바꿈 묶음 기준", () => {
  it("붙임표 덩이 상한: 앱 TextWrap.hyphenMaxChars = 사이트 GLUE_MAX_CHARS", () => {
    const m = /static let hyphenMaxChars = (\d+)/.exec(
      source("TextWrap.swift"),
    );
    expect(Number(m?.[1])).toBe(GLUE_MAX_CHARS);
  });

  it("「 · 」 이음: 사이트 NAME_DOT이 「·」 앞 줄바꿈 없는 빈칸이고, 앱 말풍선 제목 셋이 같은 글을 쓴다", () => {
    expect(NAME_DOT).toBe("\xa0· ");
    expect(source("BubbleLines.swift")).toContain(
      "\\(stage)\\u{00A0}· \\(name)",
    );
    expect(source("place.rs")).toContain('format!("{}\\u{a0}· {}"');
    expect(source("drill.rs")).toContain('format!("title\\t{}\\u{a0}· {}"');
  });
});
