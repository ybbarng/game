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
  /<(?:KeepJosa|KeepJosaTree|RichText|SuitText|NoBreakTimes|MoveText)\b/;
const BOX = /(?<![\w:-])(?:inline-)?(?:flex|grid)(?![\w-])/;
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

/** 글 조각이 flex·grid 칸에 바로 든 줄 번호 */
function bare(src: string): number[] {
  const lines = src.split("\n");
  return lines.flatMap((line, i) => {
    const found = PIECES.exec(line);
    if (!found) return [];
    const before = line.slice(0, found.index);
    const same = [...before.matchAll(/<[a-z]\w*[^<]*>/g)].at(-1)?.[0];
    const tag = same ?? wrapper(lines, i);
    // 컴포넌트는 안에서 글을 어떤 상자에 담는지 이 줄로는 알 수 없다
    return /^\s*<[a-z]/.test(tag) && BOX.test(tag) ? [i + 1] : [];
  });
}

describe("글 조각은 flex·grid 칸에 바로 두지 않는다", () => {
  it("웹 화면 전체에 그런 자리가 없다", () => {
    const users = Object.entries(sources).filter(([, src]) => PIECES.test(src));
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
});
