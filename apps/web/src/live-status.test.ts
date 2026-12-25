// 나중에 나오는 알림은 글과 함께 새로 생기는 상자가 아니라 미리 둔 `LiveBox`에 넣는다(고정 규칙 3절). 새로 생기거나
// `display: none`에서 나타난 상자는 읽지 않는 화면 읽기 도구가 있다.
//
// 소스를 글로 보아 세 가지 꼴만 찾는다: ① 조건 바로 뒤에 상자를 여는 것 ② 부품이 `return null`로 먼저 끝날 수 있는 것
// ③ 상자나 그 부모가 `hidden`인 것. 조건 안에 다른 칸을 하나 두고 그 안에 상자를 둔 것은 새로 열리는 화면일 때가 많아 세지
// 않는다
import { describe, expect, it } from "vitest";

const sources: Record<string, string> = import.meta.glob(
  ["./**/*.tsx", "!./**/*.test.tsx", "!./components/LiveBox.tsx"],
  { query: "?raw", import: "default", eager: true },
);

/** 상자를 그대로 둔 곳: 수와 까닭 */
type Kept = Record<string, readonly [count: number, why: string]>;

const BORN: Kept = {
  "./components/FairLine.tsx": [1, "방에 들어올 때부터 있고 글만 바뀐다"],
  "./components/RoundEndButtons.tsx": [
    1,
    "방장의 결과 화면에 단추와 함께 있고, 까닭과 친구 줄은 「한 판 더」를 누른 뒤에 들어간다",
  ],
  "./review/ReplayView.tsx": [1, "다시 보기를 여는 동안 있고 글만 바뀐다"],
  "./stardraw/components/StardrawApp.tsx": [
    1,
    "「예측했습니다.」는 예측서 화면이 열릴 때 함께 나와 먼저 둘 상자가 없다",
  ],
  "./stardraw/components/TicketView.tsx": [
    1,
    "주소로 연 화면에 처음부터 있는 글이다",
  ],
};

const EARLY: Kept = {
  "./chess/components/ChessEndgameScreen.tsx": [
    1,
    "연습판을 준비하는 화면 전체가 새로 열린다",
  ],
  "./components/FairLine.tsx": [1, "두 자리 이상인 방이면 처음부터 있다"],
  "./components/tutorial/LessonPlayer.tsx": [1, "단원이 없을 때만 비운다"],
  "./cube/components/KeyTryBox.tsx": [1, "키 배치를 읽기 전에만 비운다"],
  "./cube/components/LessonActs.tsx": [1, "문제가 없는 쪽에서만 비운다"],
  "./minhwatu/components/MinhwatuTable.tsx": [1, "판을 받기 전에만 비운다"],
  "./stardraw/components/AstronautSetup.tsx": [
    1,
    "등록을 마친 화면이 통째로 새로 열린다",
  ],
  "./stardraw/components/StardrawApp.tsx": [
    1,
    "관측 기록이 없는 회차에서만 비운다. 확인 결과는 그 뒤에 단추를 눌러야 나온다",
  ],
};

/** 맨 바깥이 `LiveBox`인 부품. 조건 뒤에 그리면 상자도 그때 생긴다 */
const boxed = Object.values(sources).flatMap((src) =>
  [
    ...src.matchAll(
      /^(?:export )?function (\w+)(?:(?!^}$)[\s\S])*?^ {2}return \(\n {4}<LiveBox/gm,
    ),
  ].map((m) => m[1] as string),
);

/** 알리는 상자를 여는 태그 */
const BOX = `<(?:(?:${["LiveBox", ...boxed].join("|")})\\b|\\w+(?=\\s)(?:=>|[^>])*?(?:role="status"|aria-live="(?:polite|assertive)"))`;

const count = (src: string, re: RegExp) => src.match(re)?.length ?? 0;

/** 조건 바로 뒤에 여는 상자의 수(`cond && (<p role="status">`, `cond ? (<LiveBox>`) */
const born = (src: string) =>
  count(
    src.replace(/^\s*\/\/.*\n/gm, ""),
    new RegExp(`(?:&&|\\?|:)\\s*\\(?\\s*${BOX}`, "g"),
  );

/** 앞에서 `return null`로 끝날 수 있는 부품 안의 상자 수 */
function early(src: string): number {
  const parts = src.match(/^(?:export )?function [\s\S]*?^}$/gm) ?? [];
  return parts.reduce((sum, part) => {
    const at = part.search(/^ {2}if \([^;{}]*return null;$/m);
    return sum + (at < 0 ? 0 : count(part.slice(at), new RegExp(BOX, "g")));
  }, 0);
}

/** 여는 태그 하나(줄 `at`부터)의 글. 서식 도구가 속성을 한 줄에 하나씩, 닫는 `>`는 여는 줄과 같은 깊이로 둔다 */
function tagAt(lines: string[], at: number): string {
  const line = lines[at] ?? "";
  if (/>\s*$|>.*<\//.test(line)) return line;
  const depth = line.search(/\S/);
  const end = lines.findIndex(
    (l, i) => i > at && l.search(/\S/) === depth && /^\s*\/?>/.test(l),
  );
  return lines.slice(at, end < 0 ? at + 1 : end).join("\n");
}

const HIDES = /["\s:]hidden["\s]/;

/** `hidden`으로 사라지는 상자(부모까지)가 있는 줄 */
function hiddenBoxes(src: string): number[] {
  const lines = src.split("\n");
  const found: number[] = [];
  lines.forEach((line, n) => {
    if (!/^\s*<\w/.test(line)) return;
    if (!new RegExp(`^\\s*${BOX}`).test(tagAt(lines, n))) return;
    let depth = Number.POSITIVE_INFINITY;
    // 부모의 여는 태그만 거슬러 올라간다. 상자보다 먼저 닫힌 이웃 칸은 닫는 줄의 깊이로 알아 건너뛴다
    const closed = new Set<number>();
    for (let i = n; i >= 0 && depth > 0; i--) {
      const text = lines[i] ?? "";
      const at = text.search(/\S/);
      if (i < n && /^\s*(?:<\/|\/>)/.test(text)) closed.add(at);
      if (!/^\s*<[\w>]/.test(text) || at >= depth) continue;
      if (closed.delete(at) || (i < n && /<\/[\w.]*>$|\/>$/.test(text)))
        continue;
      depth = at;
      if (HIDES.test(tagAt(lines, i).replace(/aria-hidden/g, ""))) {
        found.push(n + 1);
        return;
      }
    }
  });
  return found;
}

/** 파일마다 센 수. 없는 파일은 뺀다 */
const counts = (of: (src: string) => number) =>
  Object.fromEntries(
    Object.entries(sources)
      .map(([file, src]) => [file, of(src)] as const)
      .filter(([, n]) => n > 0),
  );
const kept = (list: Kept) =>
  Object.fromEntries(Object.entries(list).map(([file, [n]]) => [file, n]));

describe("나중에 나오는 알림은 미리 둔 상자에 넣는다", () => {
  it("조건 뒤에 생기는 상자를 알아본다", () => {
    expect(born(`{done && (\n  <p\n    role="status"\n  >끝</p>)}`)).toBe(1);
    expect(born(`{ok ? <p role="status">맞음</p> : null}`)).toBe(1);
    expect(
      born(`{ok ? (\n  <b>가</b>\n) : (\n  <p aria-live="polite">나</p>)}`),
    ).toBe(1);
    expect(born(`{ok && <LiveBox>{text}</LiveBox>}`)).toBe(1);
    expect(born(`{ok && (\n  <RecordNotice count={1} />)}`)).toBe(1);
    expect(born(`<div>\n  <p role="status">{done && "끝"}</p>`)).toBe(0);
  });

  it("먼저 끝날 수 있는 부품의 상자를 알아본다", () => {
    const part = (first: string) =>
      `function A() {\n${first}  return (\n    <div>\n      <LiveBox>가</LiveBox>\n    </div>\n  );\n}`;
    expect(early(part("  if (!n) return null;\n"))).toBe(1);
    expect(early(part("  if (!n || n < 2)\n    return null;\n"))).toBe(1);
    expect(early(part("  if (!n) return <b>가</b>;\n"))).toBe(0);
    expect(early(part(""))).toBe(0);
  });

  it("숨기는 칸 안의 상자를 알아본다", () => {
    const inside = (cls: string) =>
      `    <div\n      className={cn("flex", ${cls})}\n    >\n      <b>가</b>\n      <LiveBox>나</LiveBox>\n    </div>`;
    expect(hiddenBoxes(inside(`!text && "hidden"`))).toEqual([5]);
    expect(hiddenBoxes(inside(`!text && "absolute size-0"`))).toEqual([]);
    expect(
      hiddenBoxes(`<LiveBox className="max-md:hidden">가</LiveBox>`),
    ).toEqual([1]);
    expect(
      hiddenBoxes(`<div className="overflow-hidden">\n  <LiveBox>`),
    ).toEqual([]);
    // 먼저 닫힌 이웃 칸은 부모가 아니다
    expect(
      hiddenBoxes(
        `<main>\n  <b className="hidden">\n    가\n  </b>\n  {on && (\n    <>\n      <LiveBox>`,
      ),
    ).toEqual([]);
  });

  it("새로 생기는 상자는 까닭을 적은 곳에만 있다", () => {
    expect.soft(counts(born)).toEqual(kept(BORN));
    expect.soft(counts(early)).toEqual(kept(EARLY));
  });

  it("숨기는 칸 안에 상자를 두지 않는다", () => {
    expect(counts((src) => hiddenBoxes(src).length)).toEqual({});
  });
});
