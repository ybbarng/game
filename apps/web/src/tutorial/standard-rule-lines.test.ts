// 방 옵션으로 바뀌는 규칙을 모든 방의 사실처럼 쓰지 않는지 본다. 답이 표준 규칙에서만 정해지는 물음은 스스로 그렇게 말하고, 단원은
// 첫 설명에서 표준 규칙으로 배운다고 한 번 말한다.
import { describe, expect, it } from "vitest";

import { ENDGAME_STEP_DATA } from "./endgame-lessons";
import { FRIEND_STEP_DATA } from "./friend-lessons";
import { LESSONS } from "./lessons";
import { replayGame } from "./mighty-record";
import { VOID_STEP_DATA } from "./void-lessons";

type Step = (typeof LESSONS)[number]["steps"][number];

const SETTING = "표준 규칙으로 두는 판이에요.";

/** 조커를 꼭 내야 하는 때와 낼 수 있는 턴이 답을 정하는 물음인지. 판정 자료가 없는 단원의 물음은 보지 않는다 */
function jokerDecides(step: Step): boolean | null {
  const asked = VOID_STEP_DATA.get(step)?.asked;
  if (asked) return asked.kind === "joker";
  const friend = FRIEND_STEP_DATA.get(step);
  if (friend) return friend.game.friend === "JK";
  const end = ENDGAME_STEP_DATA.get(step);
  if (end)
    return replayGame(end.game).round.hands.some((h) => h.includes("JK"));
  return null;
}

const ASKED = LESSONS.flatMap((lesson) =>
  lesson.steps.flatMap((step, i) => {
    if (step.kind !== "quiz") return [];
    const joker = jokerDecides(step);
    return joker === null
      ? []
      : [{ name: `${lesson.id} ${i + 1}쪽`, joker, question: step.question }];
  }),
);

describe("표준 규칙에서만 맞는 것은 그렇다고 말한다", () => {
  it("조커를 내는 규칙으로 답이 정해지는 물음은 모두, 그 밖의 물음은 하나도 표준 규칙이라고 말하지 않는다", () => {
    expect(ASKED.some((q) => q.joker)).toBe(true);
    expect(ASKED.some((q) => !q.joker)).toBe(true);
    expect(
      ASKED.filter((q) => q.question.startsWith(SETTING) !== q.joker).map(
        (q) => q.name,
      ),
    ).toEqual([]);
  });

  it.each([
    "mighty",
    "jokerCall",
    "declarer",
    "friend",
    "lead-trumps",
    "count",
    "friend-who",
    "goal-value",
    "endgame-open",
  ])("%s: 첫 설명이 표준 규칙으로 배운다고 말한다", (id) => {
    const first = LESSONS.find((l) => l.id === id)?.steps[0];
    if (first?.kind !== "explain")
      throw new Error(`첫 쪽이 설명이 아니다: ${id}`);
    expect(first.body.join(" ")).toMatch(
      /표준 규칙으로 (?:배워요|두고|둬요|셈해요)/,
    );
  });
});
