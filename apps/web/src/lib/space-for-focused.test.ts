// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  boardMayAct,
  boardMayTake,
  pressWithKey,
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

describe("창에서 키를 받는 게임 화면은 모두 공용 판정을 거친다", () => {
  const sources = import.meta.glob<string>(
    [
      "../**/*.{ts,tsx}",
      "!../**/*.test.*",
      "!../{cube,stardraw}/**",
      "!./space-for-focused.ts",
    ],
    { query: "?raw", import: "default", eager: true },
  );
  const LISTENS =
    /(?:addEventListener\(\s*|\bon)["'`]?key(?:down|up|press)["'`]?\s*(?:,|=[^=>{])/;
  /** `key`든 `code`든, 견주든 목록에 넣든 */
  const ENTER_OR_SPACE =
    /(["'`])(?:Enter|NumpadEnter|Space|Spacebar)\1|=== " "/;
  /** 수를 두어도 되는지까지 가르는 판정 */
  const MAY_ACT = /\b(?:boardMayAct|takeShoutKey|actionForKey)\(e\b/;

  const listeners = Object.entries(sources)
    .filter(([, text]) => LISTENS.test(text))
    .map(([path, text]) => [path.replace("../", ""), text] as const);

  it("수를 두지 않는 화면만 판정 없이 키를 받고, 그 화면은 Enter·Space를 쓰지 않는다", () => {
    const rest = listeners.filter(([, text]) => !MAY_ACT.test(text));
    expect(rest.map(([path]) => path).sort()).toEqual([
      "baduk/components/BadukReplay.tsx",
      "baseball/components/BaseballReplay.tsx",
      "chess/components/ChessReplay.tsx",
      "components/Dialog.tsx",
      "components/LeaveConfirm.tsx",
      "galaxy/components/GalaxyReplay.tsx",
      "gostop/components/GostopReplay.tsx",
      // Esc로 접기만 한다
      "hwatu/components/HwatuCapturedOpen.tsx",
      "janggi/components/JanggiReplay.tsx",
      "minhwatu/components/MinhwatuReplay.tsx",
      "nyrongppong/components/NyrongppongReplay.tsx",
      "omok/components/OmokReplay.tsx",
      "yut/components/YutReplay.tsx",
    ]);
    for (const [path, text] of rest)
      expect({ path, uses: ENTER_OR_SPACE.test(text) }).toEqual({
        path,
        uses: false,
      });
  });

  it.each([
    'window.addEventListener("keydown", onKey)',
    'document.addEventListener("keydown", onKey)',
    'window.addEventListener(\n  "keyup",\n  onKey)',
    "window.onkeydown = onKey",
  ])("%s 꼴을 찾는다", (text) => {
    expect(LISTENS.test(text)).toBe(true);
  });

  it.each([
    'e.key === "Enter"',
    'e.code === "Space"',
    'e.key === " "',
    '["Enter", " "].includes(e.key)',
    'case "Space":',
  ])("%s 꼴을 찾는다", (text) => {
    expect(ENTER_OR_SPACE.test(text)).toBe(true);
  });
});

describe("제 초점에서 받은 키로 수를 두는 단추", () => {
  const key = (init: KeyboardEventInit) =>
    new KeyboardEvent("keydown", { cancelable: true, ...init });

  it("Enter·Space를 처음 누를 때만 움직이고, 누른 채 있어도 브라우저의 누르기를 막는다", () => {
    const act = vi.fn();
    const first = key({ key: "Enter" });
    expect(pressWithKey(first, act)).toBe(true);
    const held = key({ key: " ", repeat: true });
    expect(pressWithKey(held, act)).toBe(true);
    expect(act).toHaveBeenCalledTimes(1);
    expect([first.defaultPrevented, held.defaultPrevented]).toEqual([
      true,
      true,
    ]);
  });

  it("다른 키는 맡지 않는다", () => {
    const act = vi.fn();
    const e = key({ key: "a" });
    expect(pressWithKey(e, act)).toBe(false);
    expect(act).not.toHaveBeenCalled();
    expect(e.defaultPrevented).toBe(false);
  });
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

  it("누른 채 있는 키는 그래도 된다고 한 키에서만 받는다", () => {
    const e = pressed(at("board"), { key: "Enter", repeat: true });
    expect(boardMayAct(e)).toBe(false);
    expect(boardMayAct(e, { afterPointer: true })).toBe(false);
    expect(boardMayAct(e, { held: true })).toBe(true);
  });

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
