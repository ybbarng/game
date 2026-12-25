/** 끝난 게임의 단계와, 그 단계에서 비는 「할 수 있는 것」 칸(원카드만 다르다. 오목의 `moves`는 지금까지 둔 수다) */
const OVERS: { phase: string; empty: Record<string, unknown> }[] = [
  { phase: "gameOver", empty: { legal: [], canOfferDraw: false } },
  { phase: "over", empty: { moves: [] } },
];

/** 끝난 화면을 만드는 데 쓰는 `GameKit`의 부분 */
export interface StopKit<View> {
  isOver(view: View): boolean;
  readonly quitBlank?: Partial<View>;
}

/**
 * 도중에 끝난 게임의 화면. 방장이 끝 화면 없이 끝 기록을 공개하거나 방장의 창이 닫히면 참가자가 마지막 화면에서 스스로
 * 만든다: 중간에 끝낸 게임(`GameKit.quitAction`)의 화면과 같아 차례 안내, 시계, 낼 수 있는 단추가 남지 않는다
 */
export function stoppedView<View>(kit: StopKit<View>, view: View): View {
  const has = (key: string) => (view as Record<string, unknown>)[key];
  const views = OVERS.map(
    ({ phase, empty }): View => ({
      ...view,
      ...Object.fromEntries(Object.entries(empty).filter(([key]) => has(key))),
      ...kit.quitBlank,
      phase,
      decision: null,
      retired: true,
    }),
  );
  return views.find((v) => kit.isOver(v)) ?? view;
}
