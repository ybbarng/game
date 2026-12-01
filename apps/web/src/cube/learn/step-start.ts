// 강 쪽의 시작 상황: judge.ts `stepStart`(공식·섞기 규칙)에 묶음 섞기(`LessonStep.cases`, docs/57 3절 7)를 더한 것.
// judge.ts는 Cubie 코어와 같은 값을 내는 판정 모듈이라(native-parity 감시) 배우기에만 쓰는 묶음 섞기는 여기 둔다.
// 강 화면(LearnApp·TryPanel)과 힌트 고르기(taught-kind)는 이 파일의 함수를 부른다.
import { createRngFromSeed, type Seed } from "@game/cube-engine";
import { nextInt } from "@game/mighty-engine";
import type { PuzzleState } from "@game/puzzle-core";

import { ALG_SETS } from "./alg-sets";
import { makeTrainCase, stepIsRandom, stepStart } from "./judge";
import type { AlgCase, AlgSet, Lesson, LessonStep } from "./types";

/**
 * 묶음 섞기: 공식 묶음의 경우 가운데 하나를 씨앗으로 골라 그 묶음 「보통」 훈련처럼 만든다(흰 면 아래, 앞뒤 윗면 돌리기
 * 무작위, OLL은 윗층 자리도 섞음). 같은 씨앗이면 같은 상황이다
 */
export function stateForCases(
  set: AlgSet,
  ids: readonly string[],
  seed: Seed,
): PuzzleState {
  const info = ALG_SETS.find((s) => s.set === set);
  const cases = (info?.cases ?? []).filter((c) => ids.includes(c.id));
  if (!info || cases.length === 0)
    throw new Error(`묶음 섞기에 쓸 경우가 없다: ${set} ${ids.join(",")}`);
  const rng = createRngFromSeed(seed);
  const c = cases[nextInt(rng, cases.length)] as AlgCase;
  // 같은 난수 흐름을 이어 쓴다(경우 고르기 → 바탕 섞기·윗면 돌리기)
  return makeTrainCase(info, c, "normal", rng).state;
}

/** 강 쪽의 시작 상황 */
export function lessonStepStart(
  lesson: Lesson,
  step: LessonStep,
  seed: Seed,
): PuzzleState {
  if (step.cases) return stateForCases(step.cases.set, step.cases.ids, seed);
  return stepStart(lesson, step, seed);
}

/** 쪽이 무작위 상황을 쓰나(「다른 상황」을 보여 줄 수 있나) */
export function lessonStepIsRandom(step: LessonStep): boolean {
  return step.cases !== undefined || stepIsRandom(step);
}
