import { describe, it } from "vitest";

import { checkFixture } from "./fixture-test-util";

describe("Rust 코어 공통 자료: 상황 반복 연습", () => {
  it("단계·상황·씨앗 → 시작 모양, 진행기 차례 → 통과·친 수·모양", () =>
    checkFixture("fixtures/drill.json"));
});
