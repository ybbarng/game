import { describe, expect, it } from "vitest";

import { lateKeysText } from "./fair-bar";

const NAMES = ["민준", "지호", "하은"];
const nameOf = (seat: number) => NAMES[seat] ?? "";

describe("카드가 오래 열리지 않을 때의 알림", () => {
  it("기다리는 사람을 모두 부른다", () => {
    expect(lateKeysText([1, 2], [], nameOf)).toBe(
      "지호님, 하은님 기기가 카드를 열어 주기를 기다리고 있어요.",
    );
  });

  it("연결이 끊긴 사람은 따로 알리므로 부르지 않는다", () => {
    expect(lateKeysText([1, 2], [2], nameOf)).toBe(
      "지호님 기기가 카드를 열어 주기를 기다리고 있어요.",
    );
    expect(lateKeysText([2], [2], nameOf)).toBeNull();
  });
});
