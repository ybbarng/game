// 「간과 흘리기, 점수 싣기」 단원의 물음이 표준 규칙이라고 말해야 할 때만 말하는지. 남은 사람의 손을 모두 헤아려 오래 걸려서 따로 둔다
import { expect, it } from "vitest";

import { checkLesson, SLOW_LESSON } from "./standard-rule-lines-suite";

it("답이 바뀌는 규칙이 있는 물음만 표준 규칙이라고 말한다. 물음마다 견준 방이 있다", () => {
  expect(checkLesson(SLOW_LESSON)).toEqual({ wrong: [], alone: [] });
});
