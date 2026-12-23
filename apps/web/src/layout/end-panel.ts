import type { Layout } from "./compute-layout";

/** 이 높이까지는 패널이 촘촘한 모양으로 바뀐다(globals.css `.panel`의 `max-height: 300px`) */
export const LOW_PANEL = 300;

/**
 * 판 끝 패널이 손패 자리까지 덮는가(하트·원카드). 눕힌 휴대폰은 `top`부터 손패 위까지가 낮아 순위표가 다 들지 않는다.
 * 덮을 때는 손패를 그리지 않는다. 패널보다 넓은 손패의 끝이 옆으로 삐져나온다
 */
export function endPanelCoversHand(layout: Layout, top: number): boolean {
  return (
    layout.orientation === "landscape" &&
    layout.hand.top - layout.gutter - top <= LOW_PANEL
  );
}
