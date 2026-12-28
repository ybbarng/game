/** 끝난 게임의 단계와, 그 단계에서 비는 「할 수 있는 것」 칸(원카드만 다르다. 오목의 `moves`는 지금까지 둔 수다) */
const OVERS: { phase: string; empty: Record<string, unknown> }[] = [
  { phase: "gameOver", empty: { legal: [], canOfferDraw: false } },
  { phase: "over", empty: { moves: [] } },
];
/** 중간에 끝내면 엔진이 비우는 그 게임만의 칸(`GameKit.id`마다). 고스톱과 윷놀이의 `pending`은 끝나도 남는다 */
const ONLY: Record<string, Record<string, unknown>> = {
  omok: { forbidden: [] },
  chess: { check: null },
  minhwatu: { pending: null },
  nyrongppong: { call: null },
};

/** 끝난 화면을 만드는 데 쓰는 `GameKit`의 부분 */
export interface StopKit<View> {
  readonly id: string;
  isOver(view: View): boolean;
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
      ...ONLY[kit.id],
      phase,
      decision: null,
      retired: true,
    }),
  );
  return views.find((v) => kit.isOver(v)) ?? view;
}

/** 누구의 차례도 아닐 때 `turn`에 두는 값 */
export const NO_TURN = -1;

/** 하던 단계 그대로, 차례와 둘 수 있는 것만 비운 화면. 문제를 찾아 멈춘 카드 게임(암호화방)이 쓴다 */
export function haltedView<View extends object>(view: View): View {
  return {
    ...view,
    turn: NO_TURN,
    decision: null,
    // 원카드의 할 수 있는 행동과 나이롱뽕의 응답 창
    ...("moves" in view ? { moves: [] } : {}),
    ...("call" in view ? { call: null } : {}),
  };
}
