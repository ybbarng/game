import { expect, it } from "vitest";

const [restamp = ""]: string[] = Object.values(
  import.meta.glob("./restamp.strength.ts", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
);
const RECORDS: Record<string, { source?: string }> = import.meta.glob(
  "./*.json",
  { import: "default", eager: true },
);

it("소스 지문이 있는 기록은 모두 restamp.strength.ts가 지문을 갱신한다", () => {
  const names = Object.entries(RECORDS)
    .filter(([, record]) => record.source)
    // 묶음이 둘인 기록은 이름 끝의 -a·-b를 뺀다
    .map(([path]) => path.replace(/^\.\/|(-[ab])?\.json$/g, ""));
  expect(names).toContain("basics-bench");
  const read = new Set(
    [...restamp.matchAll(/read\(\s*["`]([a-z-]+?)(?:-\$\{group\})?["`]/g)].map(
      ([, name]) => name,
    ),
  );
  expect(names.filter((name) => !read.has(name))).toEqual([]);
});
