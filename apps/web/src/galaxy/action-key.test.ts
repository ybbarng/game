// @vitest-environment jsdom
/** 은하의 키보드: 굴리기와 사기는 되돌릴 수 없다 */
import type { Decision } from "@game/galaxy-engine";
import { beforeEach, describe, expect, it } from "vitest";

import { actionForKey } from "./action-key";

const roll: Decision = { kind: "roll", purpose: "roll", canPayFine: false };
const buy: Decision = { kind: "buy", square: 3, price: 60, canAfford: true };

function press(
  key: string,
  decision: Decision,
  init: KeyboardEventInit = {},
  at = "board",
) {
  const e = new KeyboardEvent("keydown", { key, bubbles: true, ...init });
  document.getElementById(at)?.dispatchEvent(e);
  return actionForKey(e, decision);
}

describe("은하의 키보드", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="board">판</div>
      <button id="button">살피기</button>
      <input id="chat" type="text" />`;
  });

  it("Space는 굴리거나 차례를 끝내고, B는 사고, N은 넘긴다", () => {
    expect(press(" ", roll)).toEqual({ type: "roll" });
    expect(press(" ", { kind: "end" })).toEqual({ type: "end" });
    expect(press("b", buy)).toEqual({ type: "buy" });
    expect(press("n", buy)).toEqual({ type: "pass" });
    expect(press("b", { ...buy, canAfford: false })).toBeNull();
  });

  it("누른 채 있는 키는 다음 결정에 수를 두지 않는다", () => {
    expect(press(" ", roll, { repeat: true })).toBeNull();
    expect(press("b", buy, { repeat: true })).toBeNull();
    expect(press("n", buy, { repeat: true })).toBeNull();
  });

  it("단추에서 누른 Space와 채팅 칸에서 누른 글자는 수를 두지 않는다", () => {
    expect(press(" ", roll, {}, "button")).toBeNull();
    expect(press("b", buy, {}, "chat")).toBeNull();
  });
});
