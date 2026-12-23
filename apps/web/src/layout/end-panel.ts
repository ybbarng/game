import type { Layout } from "./compute-layout";

/** 패널 자리가 이 높이 이하면 촘촘한 모양으로 바뀐다(globals.css `@container panel (max-height: 300px)`) */
export const LOW_PANEL = 300;

/** 촘촘한 모양으로 그릴 때 잡는 높이. 화면 배율에 따라 높이가 반올림돼도 `LOW_PANEL`을 넘지 않게 조금 낮다 */
const LOW_HEIGHT = 296;

/** 판 끝 패널이 굴리지 않고 다 들어가는 높이. 폭 338px에서 잰 값에 글이 한 줄 더 생길 여유를 더했다 */
export interface EndPanelNeed {
  /** 보통 모양 */
  full: number;
  /** 촘촘한 모양 */
  low: number;
}

/**
 * 하트. 손패가 남은 채 끝나는 것은 그만뒀을 때뿐이라 `low`에는 문 슛 줄을 넣지 않는다.
 * `full`은 `LOW_PANEL`보다 작아, 모양은 300px 경계에서 먼저 바뀐다
 */
export const HEARTS_END: EndPanelNeed = { full: 265, low: 205 };

export const onecardEnd = (players: number): EndPanelNeed => ({
  full: 248 + 24 * players,
  low: 185 + 20 * players,
});

/**
 * 마이티 보통 모양. 점수가 나온 판 끝에는 손패가 늘 비어 촘촘한 높이는 따지지 않는다.
 * 파산이 없는 두 명은 `LOW_PANEL`보다 작아, 모양은 300px 경계에서 먼저 바뀐다
 */
export const mightyEndFull = (players: number, bankrupt: boolean): number =>
  244 + 24 * players + (bankrupt ? 32 : 0);

interface Box {
  top: number;
  height: number;
}

/** `top`부터 `bottom`까지에 판 끝 패널을 놓을 자리. 보통 모양이 다 들지 않으면 아래에 붙여 촘촘한 모양이 되게 낮춘다 */
export function endPanelBox(top: number, bottom: number, full: number): Box {
  const height = bottom - top;
  if (height > LOW_PANEL && height >= full) return { top, height };
  const low = Math.min(height, LOW_HEIGHT);
  return { top: bottom - low, height: low };
}

/**
 * 하트·원카드 판 끝 패널의 자리와 손패를 덮는지(`onHand`). 가로 화면에서 손패가 비었으면 보통 모양이 다 들지 않을 때
 * 아래 끝까지 쓰고, 남아 있으면 촘촘한 모양도 다 들지 않을 때만 덮는다. 덮을 때는 손패를 그리지 않는다. 패널보다 넓은
 * 손패의 끝이 옆으로 삐져나온다
 */
export function endPanelPlace(
  layout: Layout,
  {
    top,
    stageHeight,
    handEmpty,
    need,
  }: {
    top: number;
    stageHeight: number;
    handEmpty: boolean;
    need: EndPanelNeed;
  },
): Box & { onHand: boolean } {
  const aboveHand = layout.hand.top - layout.gutter;
  const height = aboveHand - top;
  const onHand =
    layout.orientation === "landscape" &&
    (handEmpty ? height <= LOW_PANEL || height < need.full : height < need.low);
  const bottom = onHand ? stageHeight - layout.gutter : aboveHand;
  return { ...endPanelBox(top, bottom, need.full), onHand };
}
