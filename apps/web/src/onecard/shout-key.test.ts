// @vitest-environment jsdom
/** 어떤 Space가 「원카드!」인가 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { listenShoutKey, takeShoutKey } from "./shout-press";

const at = (id: string) => document.getElementById(id) as HTMLElement;

function space(target: Element, init: KeyboardEventInit = {}): KeyboardEvent {
  const e = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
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
      <button id="suit" data-pick-suit="H">하트</button>
      <input id="chat" type="text" />`;
  });

  it("판에서 누르면 외침이고, 다른 키나 Ctrl+Space는 아니다", () => {
    expect(takeShoutKey(space(at("table")))).toBe(true);
    expect(takeShoutKey(space(at("table"), { key: "a", code: "KeyA" }))).toBe(
      false,
    );
    expect(takeShoutKey(space(at("table"), { ctrlKey: true }))).toBe(false);
  });

  it("채팅 칸에서 띄어쓰기를 하면 외침이 아니고, 띄어쓰기는 그대로 된다", () => {
    tabTo("chat");
    const e = space(at("chat"));
    expect(takeShoutKey(e)).toBe(false);
    expect(e.defaultPrevented).toBe(false);
  });

  it("Tab으로 간 단추에서는 외침이 아니고, 마우스로 누른 단추에서는 외침이다", () => {
    tabTo("settings");
    const e = space(at("settings"));
    expect(takeShoutKey(e)).toBe(false);
    // 막지 않아야 그 단추가 눌린다
    expect(e.defaultPrevented).toBe(false);
    at("settings").blur();
    clickOn("settings");
    expect(takeShoutKey(space(at("settings")))).toBe(true);
  });

  it.each(["pile", "card", "suit"])("Tab으로 %s에 가 있어도 외침이다", (id) => {
    tabTo(id);
    expect(takeShoutKey(space(at(id)))).toBe(true);
    expect(takeShoutKey(space(at(id), { ctrlKey: true }))).toBe(false);
  });

  it.each(["table", "settings", "pile"])(
    "%s에서 누른 채 있는 Space는 다시 외치지 않고, 초점이 남은 단추도 누르지 않는다",
    (id) => {
      clickOn(id);
      const e = space(at(id), { repeat: true });
      expect(takeShoutKey(e)).toBe(false);
      expect(e.defaultPrevented).toBe(true);
    },
  );

  describe("뗄 때", () => {
    let off = false;
    let shouts = 0;
    let stop = () => {};
    beforeEach(() => {
      off = false;
      shouts = 0;
      stop = listenShoutKey(window, {
        off: () => off,
        shout: () => shouts++,
      });
    });
    afterEach(() => stop());
    /** 눌렀다 뗀 Space 가운데 뗀 것 */
    const pressAndRelease = (id: string) => {
      space(at(id));
      const up = new KeyboardEvent("keyup", {
        bubbles: true,
        cancelable: true,
        key: " ",
        code: "Space",
      });
      at(id).dispatchEvent(up);
      return up;
    };

    it.each(["pile", "card", "suit"])(
      "%s에서 외친 Space는 뗄 때도 막아 그 단추를 누르지 않는다",
      (id) => {
        tabTo(id);
        expect(pressAndRelease(id).defaultPrevented).toBe(true);
        expect(shouts).toBe(1);
      },
    );

    it("Tab으로 간 단추와 판이 끝난 뒤의 Space는 뗄 때 막지 않는다", () => {
      tabTo("settings");
      expect(pressAndRelease("settings").defaultPrevented).toBe(false);
      off = true;
      tabTo("pile");
      expect(pressAndRelease("pile").defaultPrevented).toBe(false);
      expect(shouts).toBe(0);
    });
  });
});
