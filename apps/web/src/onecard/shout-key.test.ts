// @vitest-environment jsdom
/** 어떤 Space가 「원카드!」인가 */
import { beforeEach, describe, expect, it } from "vitest";

import { isShoutKey } from "./shout-press";

const at = (id: string) => document.getElementById(id) as HTMLElement;

function space(target: Element, init: KeyboardEventInit = {}): KeyboardEvent {
  const e = new KeyboardEvent("keydown", {
    bubbles: true,
    key: " ",
    code: "Space",
    ...init,
  });
  target.dispatchEvent(e);
  return e;
}

/** Tab으로 초점을 옮긴다(jsdom은 Tab을 눌러도 초점을 옮기지 않는다) */
function tabTo(id: string) {
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
  at(id).focus();
}

function clickOn(id: string) {
  at(id).dispatchEvent(new Event("pointerdown", { bubbles: true }));
  at(id).focus();
}

describe("원카드의 Space", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="table">판</div>
      <button id="settings">설정</button>
      <button id="pile" data-pile>더미</button>
      <button id="card" data-card="H9">하트 9</button>
      <input id="chat" type="text" />`;
  });

  it("판에서 누르면 외침이고, 다른 키나 Ctrl+Space는 아니다", () => {
    expect(isShoutKey(space(at("table")))).toBe(true);
    expect(isShoutKey(space(at("table"), { key: "a", code: "KeyA" }))).toBe(
      false,
    );
    expect(isShoutKey(space(at("table"), { ctrlKey: true }))).toBe(false);
  });

  it("채팅 칸에서 띄어쓰기를 하면 외침이 아니다", () => {
    tabTo("chat");
    expect(isShoutKey(space(at("chat")))).toBe(false);
  });

  it("Tab으로 간 단추에서는 외침이 아니고, 마우스로 누른 단추에서는 외침이다", () => {
    tabTo("settings");
    expect(isShoutKey(space(at("settings")))).toBe(false);
    at("settings").blur();
    clickOn("settings");
    expect(isShoutKey(space(at("settings")))).toBe(true);
  });

  it.each(["pile", "card"])("Tab으로 %s에 가 있어도 외침이다", (id) => {
    tabTo(id);
    expect(isShoutKey(space(at(id)))).toBe(true);
    expect(isShoutKey(space(at(id), { ctrlKey: true }))).toBe(false);
  });
});
