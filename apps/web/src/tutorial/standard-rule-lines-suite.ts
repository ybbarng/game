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

/** 표준 규칙과 답이 다른 기본 제공 규칙. 그 방에서 나올 수 없는 판과, 규칙으로 답을 구하지 않는 문제는 뺀다 */
function differing(quiz: Quiz): string[] {
  const answer = answerUnder(quiz);
  if (!answer) {
    if ([...NO_RULE_ANSWER.keys()].some((q) => quiz.question.includes(q)))
      return [];
    throw new Error(`답을 구하는 셈이 없다: ${quiz.question}`);
  }
  const here = JSON.stringify(answer(STANDARD));
  return OTHER_RULES.filter(({ rules }) => {
    try {
      return JSON.stringify(answer(rules)) !== here;
    } catch (error) {
      if (error instanceof NotPlayed) return false;
      throw error;
    }
  }).map(({ id }) => id);
}

/** 답이 바뀌는데 말하지 않거나, 바뀌지 않는데 말하는 물음 */
export const wrongLines = (id: string): string[] =>
  (LESSONS.find((l) => l.id === id)?.steps ?? []).flatMap((step, i) => {
    if (step.kind !== "quiz") return [];
    const others = differing(step);
    return step.question.startsWith("표준 규칙") === others.length > 0
      ? []
      : [`${i + 1}쪽: 답이 다른 규칙 ${others.join(", ") || "없음"}`];
  });
