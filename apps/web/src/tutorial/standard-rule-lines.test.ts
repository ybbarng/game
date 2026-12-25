// 방 옵션으로 바뀌는 규칙을 모든 방의 사실처럼 쓰지 않는지 본다. 물음은 다섯이 하는 다른 기본 제공 규칙에서 답이 바뀔 때만 표준
// 규칙이라고 말하고, 단원은 첫 설명에서 한 번 말한다.
import { describe, expect, it } from "vitest";

import { LESSONS } from "./lessons";
import {
  checkLesson,
  OTHER_RULES,
  SLOW_LESSON,
} from "./standard-rule-lines-suite";
import { TWO_LESSON_ID } from "./two-lessons";

describe("표준 규칙이라고 말하는 물음", () => {
  it("견줄 규칙이 있다", () => {
    expect(OTHER_RULES.map((p) => p.id)).toContain("gyeonggi5");
  });

  it.each(LESSONS.map((l) => l.id).filter((id) => id !== SLOW_LESSON))(
    "%s: 답이 바뀌는 규칙이 있는 물음만 표준 규칙이라고 말한다. 물음마다 견준 방이 있다",
    (id) => {
      expect(checkLesson(id)).toEqual({ wrong: [], alone: [] });
    },
  );
});

/** 첫 설명에서 표준 규칙이라고 말하지 않는 단원과 그 까닭 */
const SILENT: Record<string, string> = {
  goal: "표준 규칙이라는 말을 아직 배우지 않았다. 다섯 명이 하는 판이라고만 말한다",
  trick: "표준 규칙이라는 말을 아직 배우지 않았다",
  kiruda: "표준 규칙이라는 말을 아직 배우지 않았다",
  mighty: "이 말을 여기서 처음 풀어 준다",
  practice: "규칙을 설명하지 않고 한 판을 둔다",
};

describe("단원 첫 설명", () => {
  it.each(LESSONS.map((l) => [l.id, l.steps[0]] as const))(
    "%s: 표준 규칙으로 배운다고 문단 끝에서 한 번 말한다(빼는 단원은 말하지 않는다)",
    (id, first) => {
      if (first?.kind !== "explain") throw new Error("첫 쪽이 설명이 아니다");
      // 둘이 하는 판만 두 명의 표준 규칙으로 배운다
      const line =
        id === TWO_LESSON_ID
          ? /표준 규칙\(옵션의 표준 2마\)[^.]*\.$/
          : /표준 규칙\(옵션의 표준 5마\)[^.]*\.$/;
      const said = first.body.filter((p) => line.test(p));
      expect(said).toHaveLength(id in SILENT ? 0 : 1);
    },
  );

  it("「표준 규칙」을 처음 풀 때 옵션의 이름을 알린다", () => {
    const first = LESSONS.find((l) => l.id === "mighty")?.steps[0];
    if (first?.kind !== "explain") throw new Error("첫 쪽이 설명이 아니다");
    expect(first.body.join(" ")).toMatch(
      /옵션의 「표준 5마」예요\. .*\*\*표준 규칙\*\*/,
    );
  });
});
