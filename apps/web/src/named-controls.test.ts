// 여럿 가운데 고른 단추를 바탕이나 테두리 색으로만 보이면 화면 읽기 도구는 무엇을 골랐는지 알려 주지 못한다. 입력 칸의
// `placeholder`는 글을 쓰기 시작하면 사라져 이름이 되지 못한다.
import { describe, expect, it } from "vitest";

const sources: Record<string, string> = import.meta.glob(
  ["./**/*.tsx", "!./**/*.test.tsx", "!./lab/**"],
  { query: "?raw", import: "default", eager: true },
);

/** 색이 갈리지만 고른 것을 알리는 단추가 아닌 자리: 여는 태그에 있는 글 */
const NOT_CHOICES: Record<string, string> = {
  // 기다리는 동안 단추 글이 「키 기다리는 중」으로 바뀐다
  "./cube/components/CubeSettingsApp.tsx": "capturing === a.id",
  // 관측이 끝난 뒤의 평범한 단추
  "./stardraw/components/RoomView.tsx": 'phase === "after"',
  // 노란 테두리는 고른 무늬가 아니라 기루다다. 누르면 바로 정해진다
  "./components/panels/OtherPanels.tsx": "onChoose({ jokerSuit: s })",
};

const lineOf = (text: string, at: number) =>
  text.slice(0, at).split("\n").length;

/** 여는 태그들과 그 자리. 속성 값(`{…}`) 안의 `>`는 태그의 끝이 아니다 */
function openTags(text: string, names: string): [tag: string, at: number][] {
  return [...text.matchAll(new RegExp(`<(?:${names})\\b`, "g"))].map((m) => {
    let depth = 0;
    let end = m.index;
    for (; end < text.length; end++) {
      if (text[end] === "{") depth++;
      else if (text[end] === "}") depth--;
      else if (text[end] === ">" && depth === 0) break;
    }
    return [text.slice(m.index, end), m.index];
  });
}

/** 고른 것을 색으로만 보이는 단추의 줄 번호 */
function colorOnlyChoices(text: string, notChoice?: string): number[] {
  return openTags(text, "button")
    .filter(([tag]) => !(notChoice && tag.includes(notChoice)))
    .filter(
      ([tag]) =>
        !/aria-(?:pressed|checked|selected|current|expanded)/.test(tag) &&
        /(?:===[^?{}]*|\b(?:active|picked|chosen|selected)\b(?!:)[^?{}]*)\?[^:]*["'`][^"'`]*(?:\bbg-|\bborder-)/.test(
          tag.match(/className=\{[\s\S]*/)?.[0] ?? "",
        ),
    )
    .map(([, at]) => lineOf(text, at));
}

/** 이름 없는 입력 칸의 줄 번호. `<label>`이나 `Field` 안에 있으면 그 글이 이름이다 */
function unnamedInputs(text: string): number[] {
  const inside = (at: number, name: string) => {
    const before = text.slice(0, at);
    return before.lastIndexOf(`<${name}`) > before.lastIndexOf(`</${name}>`);
  };
  return openTags(text, "input|select|textarea")
    .filter(
      ([tag, at]) =>
        !/\bhidden\b|aria-label|\bid=|\{\.\.\./.test(tag) &&
        !inside(at, "label") &&
        !inside(at, "Field"),
    )
    .map(([, at]) => lineOf(text, at));
}

const found = (scan: (text: string, path: string) => number[]) =>
  Object.entries(sources).flatMap(([path, text]) =>
    scan(text, path).map((line) => `${path}:${line}`),
  );

describe("화면 읽기 도구에 들리는 단추와 칸", () => {
  it("고른 단추는 색만이 아니라 상태(aria-pressed 등)로도 알린다", () => {
    expect(
      found((text, path) => colorOnlyChoices(text, NOT_CHOICES[path])),
    ).toEqual([]);
  });

  it("예외로 둔 자리는 아직 있고, 여전히 색이 갈린다", () => {
    for (const [path, notChoice] of Object.entries(NOT_CHOICES)) {
      const text = sources[path] ?? "";
      expect(
        colorOnlyChoices(text).length -
          colorOnlyChoices(text, notChoice).length,
        path,
      ).toBe(1);
    }
  });

  it("입력 칸에는 안내 글 말고 이름이 있다", () => {
    expect(found(unnamedInputs)).toEqual([]);
  });

  it("상태나 이름을 빼면 찾는다", () => {
    const button = (state: string) =>
      `<button ${state} onClick={() => pick(a.id)} className={cn("p-1", a.id === picked ? "bg-white" : "bg-black")}>`;
    expect(colorOnlyChoices(button(""))).toEqual([1]);
    expect(colorOnlyChoices(button("aria-pressed={a.id === picked}"))).toEqual(
      [],
    );
    expect(unnamedInputs('<input placeholder="메모" />')).toEqual([1]);
    expect(unnamedInputs('<label>메모<input value="" /></label>')).toEqual([]);
  });
});
