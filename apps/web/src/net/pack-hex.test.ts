// @vitest-environment node
import { describe, expect, it } from "vitest";

import { packHex, unpackHex } from "./pack-hex";

const element =
  "00ab54aae83f1f2c7d6b5a4938271605f4e3d2c1b0a99887766554433221100f";

describe("긴 16진수 담기", () => {
  it.each([
    ["섞은 덱", JSON.stringify({ k: "chain", deck: [element, element] })],
    [
      "앞이 0인 길이 16·17·18",
      `0${element.slice(0, 15)} ${"0".repeat(17)} ${"0".repeat(18)}`,
    ],
    ["한 덩이 상한을 넘는 것", "ab".repeat(5_000)],
    ["이름이 한글·한자인 글", '{"name":"民俊 서연","v":"abc"}'],
    ["이름에 표시 글자가 든 글", `{"name":"\uE000서연","v":"${element}"}`],
    ["빈 글", ""],
  ])("%s: 되돌리면 처음과 같다", (_, text) => {
    expect(unpackHex(packHex(text))).toBe(text);
  });

  it("64글자 열쇠를 표시까지 24글자로 담는다", () => {
    expect(packHex(element).length).toBe(1 + 24);
  });

  it("담지 않고 남긴 예전 글은 그대로 읽는다", () => {
    const old = JSON.stringify([{ from: 1, message: { deck: [element] } }]);
    expect(unpackHex(old)).toBe(old);
  });
});
