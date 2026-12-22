/**
 * 쪽을 처음 읽을 때 한 번만 만드는 단원. 게임 첫 화면은 단원 수를, 단원 목록은 제목만 읽으므로, 엔진으로 판을 다시 두어
 * 장면을 만드는 단원은 배우는 사람이 단원을 열 때까지 만들지 않는다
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
