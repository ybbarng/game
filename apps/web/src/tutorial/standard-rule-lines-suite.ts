/*
 * 시험 도우미: 물음이 표준 규칙이라고 말해야 하는지를, 다섯이 하는 다른 기본 제공 규칙마다 엔진으로 답을 다시 구해 정한다. 남의 손을
 * 헤아리는 단원은 셈이 오래 걸려 시험 파일을 나눴다(standard-rule-lines.test.ts, standard-rule-lines-ruff.test.ts).
 */
import { presetRules, RULE_PRESETS } from "@game/mighty-engine";

import { LESSONS } from "./lessons";
import type { Quiz } from "./plain-answers-suite";
import { answerUnder, NO_RULE_ANSWER, NotPlayed } from "./rule-answers-suite";

const STANDARD = presetRules("standard5");
export const OTHER_RULES = RULE_PRESETS.filter(
  ({ id, rules }) => rules.playerCount === 5 && id !== "standard5",
);

/** 시험 파일을 따로 둔 단원: 간과 흘리기, 점수 싣기 */
export const SLOW_LESSON = "ruff-duck";

/** 다른 기본 제공 규칙마다 표준 규칙과 답이 다른가. 그 방에서 나올 수 없는 판은 뺀다. 규칙으로 답을 구하지 않는 문제는 null */
function compared(quiz: Quiz): { id: string; differs: boolean }[] | null {
  const answer = answerUnder(quiz);
  if (!answer) {
    if ([...NO_RULE_ANSWER.keys()].some((q) => quiz.question.includes(q)))
      return null;
    throw new Error(`답을 구하는 셈이 없다: ${quiz.question}`);
  }
  const here = JSON.stringify(answer(STANDARD));
  return OTHER_RULES.flatMap(({ id, rules }) => {
    try {
      return [{ id, differs: JSON.stringify(answer(rules)) !== here }];
    } catch (error) {
      if (error instanceof NotPlayed) return [];
      throw error;
    }
  });
}

/**
 * 단원의 물음마다 본다. `wrong`은 답이 바뀌는데 말하지 않거나 바뀌지 않는데 말하는 물음, `alone`은 견줄 수 있는 방이 하나도 없어
 * 답이 바뀌는지 알 수 없는 물음
 */
export function checkLesson(id: string): { wrong: string[]; alone: string[] } {
  const wrong: string[] = [];
  const alone: string[] = [];
  for (const [i, step] of (
    LESSONS.find((l) => l.id === id)?.steps ?? []
  ).entries()) {
    if (step.kind !== "quiz") continue;
    const rooms = compared(step);
    if (rooms?.length === 0) alone.push(`${i + 1}쪽 ${step.question}`);
    const others = (rooms ?? []).filter((r) => r.differs).map((r) => r.id);
    if (step.question.startsWith("표준 규칙") !== others.length > 0)
      wrong.push(`${i + 1}쪽: 답이 다른 규칙 ${others.join(", ") || "없음"}`);
  }
  return { wrong, alone };
}
