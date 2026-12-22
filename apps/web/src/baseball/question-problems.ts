/*
 * 숫자야구 중급 문제 장면(docs/60-curriculum-baseball.md 2절 중급 「좋은 질문은 고르게 나눈다」·「후보 밖의 수 묻기」).
 * 장면 고르기 도구(question-select-suite.ts)가 컴퓨터가 비밀 수를 푼 판에서 고른 기록(question-bench.json)을 읽는다.
 * 손으로 고치지 않는다: bench(question-select.strength.ts)가 `UPDATE=1`로 다시 쓰고, question-lessons.test.ts가
 * 기록의 소스 지문과 문제마다의 기준을 본다. 정답·해설의 값은 모두 엔진 답 묶음 `partitionOf`로 센다.
 */
import RECORD from "./question-bench.json" with { type: "json" };
import type { QuestionProblem } from "./question-quality";

/** 판 번호 = 컴퓨터 차례(중수 0·고수 1·입문 2) × 504 + 비밀 수의 차례 */
export const QUESTION_PROBLEMS: readonly QuestionProblem[] =
  RECORD.problems as QuestionProblem[];
