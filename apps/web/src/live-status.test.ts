// 나중에 나오는 알림은 글과 함께 새로 생기는 `role="status"` 상자가 아니라 `LiveBox`에 넣는다(고정 규칙 3절). 새로 생긴
// 상자는 읽지 않는 화면 읽기 도구가 있다
import { describe, expect, it } from "vitest";

const sources: Record<string, string> = import.meta.glob(
  ["./**/*.tsx", "!./**/*.test.tsx"],
  { query: "?raw", import: "default", eager: true },
);

/** 조건이 맞을 때만 생기는 상태 글을 그대로 둔 곳과 까닭 */
const KEPT: Record<string, string> = {
  "./components/FairLine.tsx": "방에 들어올 때부터 있고 글만 바뀐다",
  "./components/RoomScreen.tsx": "대기실 알림",
  "./review/ReplayView.tsx": "다시 보기를 여는 동안 내내 있고 글만 바뀐다",
  "./stardraw/components/StardrawApp.tsx":
    "예측서 화면이 열릴 때 함께 나와, 먼저 둘 상자가 없다",
  "./stardraw/components/TicketView.tsx":
    "주소로 연 화면이라 처음부터 있는 글이다",
};

/** 조건 바로 뒤에서 여는 태그에 `role="status"`를 둔 수(`cond && (<p role="status">`, `cond ? (<p …`) */
function born(src: string): number {
  const tag = /(?:&&|\?|:)\s*\(?\s*<\w+(?=[\s])(?:=>|[^>])*?role="status"/g;
  return src.match(tag)?.length ?? 0;
}

describe("나중에 나오는 알림은 미리 둔 상자에 넣는다", () => {
  it("조건 뒤에 생기는 상태 상자를 알아본다", () => {
    expect(born(`{done && (\n  <p\n    role="status"\n  >끝</p>)}`)).toBe(1);
    expect(born(`{ok ? <p role="status">맞음</p> : null}`)).toBe(1);
    expect(
      born(`{ok ? (\n  <b>가</b>\n) : (\n  <p role="status">나</p>)}`),
    ).toBe(1);
    expect(born(`<div>\n  <p role="status">{done && "끝"}</p>`)).toBe(0);
  });

  it("그런 상자는 까닭을 적은 파일에만 있다", () => {
    const files = Object.keys(sources).filter((f) => born(sources[f] ?? ""));
    expect(files.sort()).toEqual(Object.keys(KEPT).sort());
  });
});
