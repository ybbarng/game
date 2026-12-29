// @vitest-environment node
import { expect, it } from "vitest";

import { hash } from "./proof";
import { textPrint } from "./text-print";

// 55·56·64바이트는 길이를 적을 칸이 다음 덩이로 넘어가는 자리다
it.each([
  "",
  "abc",
  "a".repeat(55),
  "a".repeat(56),
  "a".repeat(64),
  '{"type":"draw","이름":"철수"}'.repeat(40),
])("SHA-256의 앞 128비트와 같다(%#)", async (text) => {
  const whole = (await hash([text])).toString(16).padStart(64, "0");
  expect(textPrint(text)).toBe(whole.slice(0, 32));
});
