import { describe, expect, test } from "vitest";

import { SCRAMBLING_LABEL, SOLVED_LABEL } from "../hero/loop";
import { heroCaption } from "./hero-caption";

describe("첫 화면 장식 큐브 꼬리표", () => {
  test("해법 이름 하나뿐이면 그 해법으로 맞추는 중이라고 풀어 쓴다", () => {
    expect(heroCaption("처음 맞추기 해법")).toBe(
      "처음 맞추기 해법으로 맞추는 중",
    );
    expect(heroCaption("CFOP 해법")).toBe("CFOP 해법으로 맞추는 중");
  });

  test("섞는 중·단계·맞춤 꼬리표는 그대로", () => {
    expect(heroCaption(SCRAMBLING_LABEL)).toBe(SCRAMBLING_LABEL);
    expect(heroCaption("흰 십자")).toBe("흰 십자");
    expect(heroCaption(`처음 맞추기 해법 · ${SOLVED_LABEL}`)).toBe(
      `처음 맞추기 해법 · ${SOLVED_LABEL}`,
    );
  });
});
