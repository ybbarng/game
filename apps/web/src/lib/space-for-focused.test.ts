// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";

import { spaceForFocused } from "./space-for-focused";

function pointerFocus(el: HTMLElement) {
  el.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  el.focus();
  el.dispatchEvent(new Event("pointerup", { bubbles: true }));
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
    sw.focus();
    expect(spaceForFocused(sw)).toBe(true);
  });

  it("누를 수 있는 컨트롤이 아니면(글 칸·판·없음) 양보하지 않는다", () => {
    input.focus();
    expect(spaceForFocused(input)).toBe(false);
    expect(spaceForFocused(document.getElementById("d"))).toBe(false);
    expect(spaceForFocused(null)).toBe(false);
  });
});
