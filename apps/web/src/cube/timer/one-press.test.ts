import { describe, expect, it } from "vitest";
import { OnePress } from "./one-press";

describe("겹친 누름은 하나로 센다", () => {
  it("센 것이 닿아 있는 동안 다른 누름과 그 떼기는 세지 않는다", () => {
    const press = new OnePress<string>();
    expect(press.take("왼손")).toBe(true);
    expect(press.take("오른손")).toBe(false);
    expect(press.lift("오른손")).toBe(false);
    expect(press.take("오른손")).toBe(false);
    expect(press.lift("왼손")).toBe(true);
  });

  it("센 것이 떨어지면, 세지 않은 것이 닿아 있어도 다음 누름을 센다", () => {
    const press = new OnePress<string>();
    press.take("왼손");
    press.take("오른손");
    press.lift("왼손");
    expect(press.take("왼손 다시")).toBe(true);
  });

  it("떼는 것을 받지 못해도 같은 키나 창이 돌아온 뒤의 누름은 센다", () => {
    const press = new OnePress<string>();
    press.take("Space");
    expect(press.take("Space")).toBe(true);
    press.clear();
    expect(press.take("KeyJ")).toBe(true);
  });
});
