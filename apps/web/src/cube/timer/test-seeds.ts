/**
 * 타이머 화면 시험(`e2e/cube-timer.spec.ts`)이 갈고리 `__cubeTimerSeeds`로 정해 두는 섞기 씨앗.
 *
 * 3×3 무작위 상태 섞기는 씨앗에 따라 해 탐색량이 수백 배 달라(이 맥에서 몇 ms에서 1초 넘게), 무작위 씨앗이면 섞기를
 * 기다리는 화면 시험이 운에 따라 흔들렸다(2026-12-14 CI). 그래서 탐색이 짧게 끝나는 씨앗만 고른다.
 * 이 씨앗들이 계속 짧게 끝나는지는 `test-seeds.test.ts`가 탐색 마디 수로 지킨다(시간으로 재지 않는다).
 */
export const TIMER_TEST_SEEDS: readonly number[] = [1, 2, 3, 4];
