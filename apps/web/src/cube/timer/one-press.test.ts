import { describe, expect, it } from "vitest";
import { OnePress } from "./one-press";

describe("겹친 누름은 하나로 센다", () => {
  it("센 것이 닿아 있는 동안 다른 누름과 그 떼기는 세지 않는다", () => {
    const press = new OnePress<string>();
    expect(press.take("왼손", 0)).toBe(true);
    expect(press.take("오른손", 10)).toBe(false);
    expect(press.lift("오른손")).toBe(false);
    expect(press.take("오른손", 60_000)).toBe(false);
    expect(press.lift("왼손")).toBe(true);
  });

  it("센 것이 떨어지면, 세지 않은 것이 닿아 있어도 다음 누름을 센다", () => {
    const press = new OnePress<string>();
    press.take("왼손", 0);
    press.take("오른손", 10);
    press.lift("왼손");
    expect(press.take("왼손 다시", 20)).toBe(true);
  });
});

describe("떼는 것을 받지 못해도 다음 누름이 막히지 않는다", () => {
  it("같은 것이 다시 눌리면 센다", () => {
    const press = new OnePress<string>();
    press.take("Space", 0);
    expect(press.take("Space", 10)).toBe(true);
  });

  it("모두 떨어졌다고 알리면 다음 누름을 센다", () => {
    const press = new OnePress<string>();
    expect(press.clear()).toBe(false);
    press.take("Space", 0);
    expect(press.clear()).toBe(true);
    expect(press.take("KeyJ", 10)).toBe(true);
  });

  it("정한 시간이 지나면 다른 누름을 세고, 늦게 온 앞 누름의 떼기는 세지 않는다", () => {
    const press = new OnePress<string>(500);
    press.take("KeyJ", 1000);
    expect(press.take("Space", 1499)).toBe(false);
    expect(press.take("Space", 1500)).toBe(true);
    expect(press.lift("KeyJ")).toBe(false);
    expect(press.lift("Space")).toBe(true);
  });
});
