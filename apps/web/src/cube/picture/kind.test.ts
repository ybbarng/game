import { describe, expect, it } from "vitest";

import {
  CURRENT_KIND_KEY,
  kindFor,
  kindsFor,
  loadCurrentKind,
  parseCurrentKind,
  saveCurrentKind,
} from "./kind";

function memory(): Pick<Storage, "getItem" | "setItem"> & {
  data: Map<string, string>;
} {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
  };
}

describe("큐브 종류 기억", () => {
  it("저장한 적이 없으면 일반이다", () => {
    expect(loadCurrentKind(memory())).toBe("normal");
  });

  it("그림을 저장하면 그림으로 읽힌다", () => {
    const s = memory();
    expect(saveCurrentKind("picture", s)).toBe(true);
    expect(s.data.get(CURRENT_KIND_KEY)).toBe('{"v":1,"kind":"picture"}');
    expect(loadCurrentKind(s)).toBe("picture");
  });

  it("틀린 저장값은 버린다", () => {
    expect(parseCurrentKind('{"v":1,"kind":"mirror"}')).toBeNull();
    expect(parseCurrentKind("{")).toBeNull();
  });
});

describe("크기마다 고를 수 있는 종류", () => {
  it("그림은 3×3에서만 고른다", () => {
    expect(kindsFor(3)).toEqual(["normal", "picture"]);
    expect(kindsFor(2)).toEqual(["normal"]);
    expect(kindsFor(4)).toEqual(["normal"]);
  });

  it("기억한 종류가 그림이어도 3×3이 아닌 화면은 일반으로 연다", () => {
    expect(kindFor(3, "picture")).toBe("picture");
    expect(kindFor(4, "picture")).toBe("normal");
    expect(kindFor(3, "normal")).toBe("normal");
  });
});
