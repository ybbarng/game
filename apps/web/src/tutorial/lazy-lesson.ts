/**
 * 쪽을 처음 읽을 때 한 번만 만드는 단원. 게임 첫 화면은 단원 수를, 단원 목록은 제목만 읽으므로, 엔진으로 판을 다시 두어
 * 장면을 만드는 일을 그때는 하지 않는다. 단원마다 따로 미루지는 못한다: 어느 단원이든 퀴즈가 처음 그려질 때 정답 화면
 * 자리를 정하느라(LessonPlayer의 `lessonQuizOrders`) 모든 단원의 쪽을 읽는다. 그래서 목록과 설명 쪽이 보이는 동안
 * 쉬는 시간에 미리 만들어 둔다(`warmLessons`)
 */
export function lazyLesson<L extends { steps: unknown[] }>(
  head: Omit<L, "steps">,
  build: () => L["steps"],
): L {
  let steps: L["steps"] | undefined;
  return {
    ...head,
    get steps() {
      steps ??= build();
      return steps;
    },
  } as L;
}
