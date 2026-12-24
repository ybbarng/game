// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";

import {
  boardMayAct,
  boardMayTake,
  spaceForFocused,
} from "./space-for-focused";

function pointerFocus(el: HTMLElement) {
  el.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  el.focus();
  el.dispatchEvent(new Event("pointerup", { bubbles: true }));
}

/** Tab으로 초점을 옮긴다(jsdom은 Tab을 눌러도 초점을 옮기지 않는다) */
function tabTo(el: HTMLElement) {
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
  el.focus();
}

/** `target`에서 키를 눌렀을 때 판이 받은 사건 */
function pressed(target: Element, init: KeyboardEventInit): KeyboardEvent {
  const e = new KeyboardEvent("keydown", { bubbles: true, ...init });
  target.dispatchEvent(e);
  return e;
}
describe("창 단위 Space를 초점 컨트롤에 양보할지", () => {
  let button: HTMLButtonElement;
  let sw: HTMLButtonElement;
  let input: HTMLInputElement;

  beforeEach(() => {
    document.body.innerHTML = `
      <button id="b">다음 섞기</button>
      <button id="s" role="switch" aria-checked="false"><span id="label">블라인드</span></button>
      <input id="t" type="text" />
      <div id="d">판</div>`;
    button = document.getElementById("b") as HTMLButtonElement;
    sw = document.getElementById("s") as HTMLButtonElement;
    input = document.getElementById("t") as HTMLInputElement;
    // 앞 시험이 남긴 「마우스로 받은 초점」을 지운다
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
    document
      .getElementById("d")
      ?.dispatchEvent(new Event("focusin", { bubbles: true }));
  });

  it("키보드로 초점을 옮긴 단추·스위치(안쪽 글 포함)는 Space를 그 컨트롤에 둔다", () => {
    button.focus();
    expect(spaceForFocused(button)).toBe(true);
    sw.focus();
    expect(spaceForFocused(sw)).toBe(true);
    expect(spaceForFocused(document.getElementById("label"))).toBe(true);
  });

  it("마우스로 눌러 초점이 남은 단추는 Space를 화면에 둔다", () => {
    pointerFocus(button);
    expect(spaceForFocused(button)).toBe(false);
  });

  it("마우스로 누른 뒤 Tab으로 다른 단추에 가면 그 단추는 다시 키보드 초점이다", () => {
    pointerFocus(button);
    tabTo(sw);
    expect(spaceForFocused(sw)).toBe(true);
  });

  it("마우스로 연 상자를 닫아 초점이 연 단추로 돌아오면 그것도 마우스로 받은 초점이다", () => {
    pointerFocus(button);
    pointerFocus(sw);
    button.focus();
    expect(spaceForFocused(button)).toBe(false);
  });

  it("누를 수 있는 컨트롤이 아니면(글 칸·판·없음) 양보하지 않는다", () => {
    input.focus();
    expect(spaceForFocused(input)).toBe(false);
    expect(spaceForFocused(document.getElementById("d"))).toBe(false);
    expect(spaceForFocused(null)).toBe(false);
  });
});

it("창에서 Enter·Space를 받아 수를 두는 게임 화면은 모두 공용 판정을 거친다", () => {
  const sources = import.meta.glob<string>(
    ["../**/*.{ts,tsx}", "!../**/*.test.*", "!../{cube,stardraw}/**"],
    { query: "?raw", import: "default", eager: true },
  );
  const takers = Object.entries(sources).filter(
    ([, text]) =>
      /window\.addEventListener\("keydown"/.test(text) &&
      /key === "Enter"|key === " "|isShoutKey/.test(text),
  );
  expect(takers.map(([path]) => path.replace("../", "")).sort()).toEqual([
    "baseball/components/parts.tsx",
    "components/hand-controls.ts",
    "galaxy/components/GalaxyGame.tsx",
    "onecard/components/OnecardGame.tsx",
    "yut/components/YutGame.tsx",
  ]);
  for (const [path, text] of takers)
    expect(text, path).toMatch(/boardMayAct\(e|isShoutKey\(e/);
});

describe("창 단위 단축키를 판이 받을지", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="board">판</div>
      <button id="button">설정</button>
      <a id="link" href="/rules">규칙</a>
      <details><summary id="summary">분석</summary></details>
      <input id="chat" type="text" />
      <div role="dialog" aria-modal="true" tabindex="-1" id="dialog"></div>`;
  });
  const at = (id: string) => document.getElementById(id) as HTMLElement;

  it("판에서 누른 키는 받고, 글 칸과 열린 대화 상자에서 누른 키는 받지 않는다", () => {
    expect(boardMayTake(pressed(at("board"), { key: "1" }))).toBe(true);
    expect(boardMayTake(pressed(at("button"), { key: "1" }))).toBe(true);
    expect(boardMayTake(pressed(at("chat"), { key: "1" }))).toBe(false);
    expect(boardMayTake(pressed(at("dialog"), { key: "1" }))).toBe(false);
  });

  it.each(["ctrlKey", "metaKey", "altKey"] as const)(
    "브라우저·운영체제 단축키(%s)는 받지 않는다",
    (modifier) => {
      const e = pressed(at("board"), { key: "1", [modifier]: true });
      expect(boardMayTake(e)).toBe(false);
    },
  );

  it.each(["button", "link", "summary", "chat", "dialog"])(
    "초점이 %s에 있으면 Enter로 수를 두지 않는다",
    (id) => {
      expect(boardMayAct(pressed(at("board"), { key: "Enter" }))).toBe(true);
      expect(boardMayAct(pressed(at(id), { key: "Enter" }))).toBe(false);
    },
  );

  it("마우스로 누른 단추는 판이 받기로 한 곳에서만 판에 둔다", () => {
    pointerFocus(at("button"));
    const e = pressed(at("button"), { key: "Enter" });
    expect(boardMayAct(e)).toBe(false);
    expect(boardMayAct(e, { afterPointer: true })).toBe(true);
    tabTo(at("link"));
    tabTo(at("button"));
    expect(boardMayAct(e, { afterPointer: true })).toBe(false);
  });
});
