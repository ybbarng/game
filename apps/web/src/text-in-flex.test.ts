// 글을 여러 조각으로 그리는 도우미(`KeepJosa`·`RichText`·`SuitText` 등)를 flex·grid 칸에 바로 두면 조각마다 칸이 나뉘어, 글이 좁은
// 기둥으로 갈라지고 낱말도 끊긴다(고정 규칙 3절). 글은 제 상자(`<span>`·`<p>`) 하나에 담아 둔다.
import { describe, expect, it } from "vitest";

const sources: Record<string, string> = import.meta.glob(
  ["./**/*.tsx", "!./**/*.test.tsx"],
  { query: "?raw", import: "default", eager: true },
);

/** 글이 아니라 공식 칩을 일부러 칸으로 띄워 늘어놓은 자리 */
const CHIP_ROWS: Record<string, string> = {
  "./cube/components/AlgCheckApp.tsx": "<MoveText text={answer} n={3} />",
};
const PIECES =
  /<(?:KeepJosa|KeepJosaTree|KeepName|RichText|SuitText|NoBreakTimes|MoveText)\b/g;
/** `sm:flex`처럼 어떤 폭에서만 flex가 되는 칸도 넣는다 */
const BOX = /(?<![\w-])(?:inline-)?(?:flex|grid)(?![\w-])/;
const indent = (line: string) => line.length - line.trimStart().length;

/** 그 줄을 바로 감싸는 태그의 여는 글. 서식(biome)이 자식을 두 칸 들여 쓰는 것에 기댄다. 조건·되풀이·빈 태그는 건너뛴다 */
function wrapper(lines: readonly string[], at: number): string {
  let depth = indent(lines[at] as string);
  for (let i = at - 1; i >= 0; i--) {
    const line = lines[i] as string;
    if (!line.trim() || indent(line) >= depth) continue;
    depth = indent(line);
    if (/^\s*<[\w.]+/.test(line)) return line;
    if (line.trim() !== ">") continue;
    // 여러 줄로 쓴 여는 태그: 같은 깊이의 `<이름` 줄까지 모은다
    let top = i - 1;
    while (indent(lines[top] as string) > depth) top--;
    return lines.slice(top, i + 1).join("\n");
  }
  return "";
}

/** 같은 줄 앞쪽에서 열고 아직 닫지 않은 가장 안쪽 태그. 그 앞에서 닫힌 형제는 넘어간다 */
function openTag(before: string): string | undefined {
  const open: string[] = [];
  for (const [tag, close] of before.matchAll(
    /<(\/?)[\w.]+(?:"[^"]*"|\{[^{}]*\}|[^<>"{}])*>/g,
  ))
    if (close) open.pop();
    else if (!tag.endsWith("/>")) open.push(tag);
  return open.at(-1);
}

/**
 * 글 조각이 flex·grid 칸에 바로 든 줄 번호. 태그에 적힌 글자만 보므로, `className`에 변수나 다른 곳의 상수를 넣어
 * flex가 되는 칸과 컴포넌트가 안에서 만드는 칸은 찾지 못한다
 */
function bare(src: string): number[] {
  const lines = src.split("\n");
  return lines.flatMap((line, i) =>
    [...line.matchAll(PIECES)].some((found) => {
      const tag =
        openTag(line.slice(0, found.index)) ?? wrapper(lines, i).trimStart();
      return /^<[a-z]/.test(tag) && BOX.test(tag);
    })
      ? [i + 1]
      : [],
  );
}

describe("글 조각은 flex·grid 칸에 바로 두지 않는다", () => {
  it("웹 화면 전체에 그런 자리가 없다", () => {
    const users = Object.entries(sources).filter(
      ([, src]) => src.search(PIECES) >= 0,
    );
    expect(users.length).toBeGreaterThan(50);
    const found = users.flatMap(([file, src]) =>
      bare(src).map((n) => {
        const line = src.split("\n")[n - 1]?.trim();
        return CHIP_ROWS[file] === line ? file : `${file}:${n}`;
      }),
    );
    expect(found).toEqual(Object.keys(CHIP_ROWS));
  });

  it("한 줄·여러 줄로 쓴 칸, 조건과 되풀이 안을 모두 찾고, 제 상자에 담은 글은 넘어간다", () => {
    const src = [
      `<ul className="flex flex-col">`,
      `  {points.map((p) => (`,
      `    <li key={p} className="flex gap-2">`,
      `      <span aria-hidden>●</span>`,
      `      <KeepJosa text={p} />`,
      `    </li>`,
      `  ))}`,
      `  <li`,
      `    onClick={() => pick()}`,
      `    className="inline-flex"`,
      `  >`,
      `    {note && (`,
      `      <RichText text={note} />`,
      `    )}`,
      `  </li>`,
      `  <li className="flex"><SuitText text={a} /></li>`,
      `  <li className="flex">`,
      `    <span className="flex-1">`,
      `      <KeepJosa text={b} />`,
      `    </span>`,
      `  </li>`,
      `</ul>`,
    ].join("\n");
    expect(bare(src)).toEqual([5, 13, 16]);
  });

  it.each([
    [`<p className="sm:flex"><KeepJosa text={a} /></p>`, true],
    [`<p className="max-sm:inline-flex"><KeepJosa text={a} /></p>`, true],
    [`<li className="flex"><span>●</span><KeepJosa text={a} /></li>`, true],
    [`<li className="flex"><Dot /><KeepJosa text={a} /></li>`, true],
    [`<li className="flex"><b><RichText text={a} /></b><i /></li>`, false],
    [`<li className="flex-1"><span>●</span><KeepJosa text={a} /></li>`, false],
    [`<li className="flex"><Row><KeepJosa text={a} /></Row></li>`, false],
  ])("한 줄로 쓴 칸: %s → %s", (line, found) => {
    expect(bare(line)).toEqual(found ? [1] : []);
  });
});
