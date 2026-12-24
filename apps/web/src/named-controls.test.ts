// 여럿 가운데 고른 단추를 바탕이나 테두리 색으로만 보이면 화면 읽기 도구는 무엇을 골랐는지 알려 주지 못한다. 입력 칸의
// `placeholder`는 글을 쓰면 사라지니, 그것만으로 두지 않고 이름을 따로 둔다.
import { describe, expect, it } from "vitest";

const sources: Record<string, string> = import.meta.glob(
  ["./**/*.tsx", "!./**/*.test.tsx", "!./lab/**"],
  { query: "?raw", import: "default", eager: true },
);

/** 색이 갈리지만 고른 것을 알리는 단추가 아닌 자리: 여는 태그에 있는 글 */
const NOT_CHOICES: Record<string, string[]> = {
  // 기다리는 동안 단추 글이 「키 기다리는 중」으로 바뀐다
  "./cube/components/CubeSettingsApp.tsx": ["capturing === a.id"],
  "./stardraw/components/RoomView.tsx": [
    // 관측이 끝난 뒤의 평범한 단추
    'phase === "after"',
    // 내 얼굴의 둘레 선. 이름에 「나」가 들어 있다
    "pid === me",
  ],
  // 노란 테두리는 고른 무늬가 아니라 기루다다. 누르면 바로 정해진다
  "./components/panels/OtherPanels.tsx": ["onChoose({ jokerSuit: s })"],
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

/** 고른 것인지 묻는 말: `a === b`, `picked`, `picks.has(a)`, `picks.includes(a)` */
const ASKS = String.raw`(?:===|\b(?:active|picked|chosen|selected)\b(?!:)|\.(?:has|includes)\()`;
/** 바탕·테두리·둘레 선이 든 클래스 글 */
const COLORED = String.raw`["'\`][^"'\`]*\b(?:bg-|border-|ring-|outline\b)`;
/** `고른 것 ? "bg-…" : …`과 `고른 것 && "bg-…"` */
const COLORED_CHOICE = new RegExp(
  `${ASKS}[^?{}]*\\?[^:]*${COLORED}|${ASKS}[^?:,{}"'\`]*&&[^?:,{}"'\`]*${COLORED}`,
);

/**
 * 고른 것을 색으로만 보이는 단추의 줄 번호. 이 셋은 찾지 못한다: 다른 이름의 변수에 담은 상태(`on ? "bg-…" : …`),
 * 함수나 표에서 받아 온 클래스(`tone(a)`), 클래스가 아닌 `style`로 바꾼 색
 */
function colorOnlyChoices(text: string, notChoices: string[] = []): number[] {
  return openTags(text, "button")
    .filter(([tag]) => !notChoices.some((part) => tag.includes(part)))
    .filter(
      ([tag]) =>
        !/aria-(?:pressed|checked|selected|current|expanded)/.test(tag) &&
        COLORED_CHOICE.test(tag.match(/className=\{[\s\S]*/)?.[0] ?? ""),
    )
    .map(([, at]) => lineOf(text, at));
}

/** 이름이 없거나 `placeholder`뿐인 입력 칸의 줄 번호. `<label>`이나 `Field` 안에 있으면 그 글이 이름이다 */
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
    for (const [path, parts] of Object.entries(NOT_CHOICES)) {
      const text = sources[path] ?? "";
      for (const part of parts)
        expect(
          colorOnlyChoices(text).length - colorOnlyChoices(text, [part]).length,
          `${path} ${part}`,
        ).toBe(1);
    }
  });

  it("입력 칸에는 안내 글 말고 이름이 있다", () => {
    expect(found(unnamedInputs)).toEqual([]);
  });

  it.each([
    'a.id === now ? "bg-white" : "bg-black"',
    'picked ? "border-white" : "border-black"',
    'picks.has(a.id) ? "bg-white" : "bg-black"',
    'picks.includes(a.id) ? a.ok ? "bg-white" : "bg-red-500" : "p-1"',
    'a.id === now && "border-white"',
    'picked && !a.ok && "bg-red-500"',
    'picks.has(a.id) && "outline outline-2"',
    'a.id === now && "ring-2"',
  ])("고른 단추의 색을 %s로 가르면 찾는다", (classes) => {
    const button = (state: string) =>
      `<button ${state} onClick={() => pick(a.id)} className={cn("p-1", ${classes})}>`;
    expect(colorOnlyChoices(button(""))).toEqual([1]);
    expect(colorOnlyChoices(button("aria-pressed={a.id === now}"))).toEqual([]);
  });

  it("이름을 빼면 찾는다", () => {
    expect(unnamedInputs('<input placeholder="메모" />')).toEqual([1]);
    expect(unnamedInputs('<label>메모<input value="" /></label>')).toEqual([]);
  });
});
