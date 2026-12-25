/** 포인터·키 없이 click만 온 누름 골라내기 */
import { describe, expect, it } from "vitest";

import { ClickOnly } from "./click-only";

const click = (timeStamp: number, detail = 0) => ({ detail, timeStamp });

describe("ClickOnly", () => {
  it("click만 온 누름은 잇따라 와도 모두 받는다", () => {
    const only = new ClickOnly();
    expect(only.is(click(100))).toBe(true);
    expect(only.is(click(150))).toBe(true);
  });

  it("마우스·손가락의 click은 받지 않는다", () => {
    expect(new ClickOnly().is(click(100, 1))).toBe(false);
  });

  it("처리한 누름 바로 뒤의 click은 받지 않고, 한참 뒤의 것은 받는다", () => {
    const only = new ClickOnly();
    only.handled({ timeStamp: 1000 });
    expect(only.is(click(1001))).toBe(false);
    expect(only.is(click(3000))).toBe(true);
  });

  it("Tab을 눌러 온 뒤의 click은 받는다", () => {
    const only = new ClickOnly();
    only.handledKey({ key: "Tab", timeStamp: 1000 });
    expect(only.is(click(1001))).toBe(true);
    only.handledKey({ key: "Enter", timeStamp: 1002 });
    expect(only.is(click(1003))).toBe(false);
  });
});
