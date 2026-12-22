import { expect, it } from "vitest";

declare global {
  interface ImportMeta {
    glob<T>(
      pattern: string | string[],
      options: { query: "?raw"; import: "default"; eager: true },
    ): Record<string, T>;
  }
}

/** 큐브 화면 코드. `./nav/`가 아니라 `cube/` 기준 경로로 바꿔 둔다 */
const SOURCES = new Map(
  Object.entries(
    import.meta.glob<string>(
      ["../**/*.{ts,tsx}", "!../**/*.test.{ts,tsx}", "!../**/*-test-util.ts"],
      { query: "?raw", import: "default", eager: true },
    ),
  ).map(([file, text]) => [
    new URL(file, "file:///cube/nav/").pathname.slice(1),
    text,
  ]),
);

/** 그 파일이 부르는 큐브 파일(동적 import 포함, 타입만 부르는 것은 빼고) */
function targets(file: string): string[] {
  const text = (SOURCES.get(file) ?? "").replace(
    /^(?:import|export) type [^;]*;/gm,
    "",
  );
  return [
    ...text.matchAll(
      /(?:from|import)\s*\(?\s*["']((?:\.|@\/cube\/)[^"']*)["']/g,
    ),
  ].flatMap(([, spec = ""]) => {
    const base = new URL(
      spec.replace(/^@\/cube\//, "/cube/"),
      `file:///${file}`,
    ).pathname.slice(1);
    return ["", ".ts", ".tsx", "/index.ts"]
      .map((tail) => base + tail)
      .filter((f) => SOURCES.has(f));
  });
}

/** 시작 파일에서 닿는 파일 → 그 파일을 부른 파일 */
function reach(start: string): Map<string, string | null> {
  const from = new Map<string, string | null>([[start, null]]);
  for (const file of from.keys())
    for (const to of targets(file)) if (!from.has(to)) from.set(to, file);
  return from;
}

/** 강 글을 통째로 만드는 파일 */
const HEAVY = /^cube\/learn\/(?:courses|index|solve-map|lessons-[^/]*)\.ts$/;

const heavyPaths = (start: string): string[] => {
  const from = reach(start);
  return [...from.keys()]
    .filter((f) => HEAVY.test(f))
    .map((f) => {
      const path: string[] = [];
      for (let at: string | null = f; at; at = from.get(at) ?? null)
        path.unshift(at);
      return path.join(" → ");
    });
};

it.each([
  ["첫 화면", "cube/components/CubeHome.tsx"],
  ["사이트 쓰는 법", "cube/components/CubeGuideApp.tsx"],
  ["큐브의 기초", "cube/components/BasicsApp.tsx"],
])("%s: 강 글을 불러오지 않는다(부르면 열 때 멈춘다)", (_, start) => {
  expect(heavyPaths(start)).toEqual([]);
});

it("해법 배우기는 강 글에 닿는다(이 검사가 길을 따라간다)", () => {
  expect(heavyPaths("cube/components/MethodsApp.tsx")).toContain(
    "cube/components/MethodsApp.tsx → cube/learn/courses.ts",
  );
});
