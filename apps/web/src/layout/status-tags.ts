import { type Layout, type Rect, rectsOverlap } from "./compute-layout";

/**
 * 자리 판 둘레에 다는 상태 표(「연결 끊김」·「부정 감지」)의 자리. `inside`는 빈 곳이 없는 가장 좁은 화면에서 제 판의 아래
 * 끝에 얹는 것이다
 */
export type TagPlace = "above" | "below" | "right" | "left" | "inside";

export interface StatusTags {
  /**
   * 긴 글(「연결 끊김 · 컴퓨터가 대신」)이 모든 자리에 들어간다. 아니면 모두 짧은 글로 쓴다: 컴퓨터가 대신 두는 일반방은
   * 「컴퓨터가 대신」, 그 밖은 「연결 끊김」
   */
  full: boolean;
  /** `Layout.seats`와 같은 순서(0번은 나라서 쓰지 않는다) */
  places: TagPlace[];
}

/** 10px 글 한 줄의 표 높이(px) */
const TAG_H = 19;
/** 표와 자리 판 사이(px) */
export const TAG_GAP = 3;
/**
 * 표의 폭(px). 글꼴이 더 넓은 기기가 있어 이 맥에서 잰 것보다 15% 넓게 잡는다. 긴 글은 117, 짧은 글은 가장 넓은 「컴퓨터가
 * 대신」이 71이다(「⚠ 부정 감지」 66, 「연결 끊김」 54)
 */
const FULL_W = 135;
const SHORT_W = 82;
/** 화면 끝에서 띄우는 폭(px). `PlateTag`가 옮기는 폭과 같다 */
const EDGE = 4;

function fit(layout: Layout, blocked: Rect[], w: number): TagPlace[] {
  const seats = layout.seats.slice(1);
  const width = layout.table.x + layout.table.w + layout.gutter;
  const solid = [...seats.map((s) => s.plate), ...blocked, layout.myPlate];
  const barBottom = layout.hud.y + layout.hud.h;
  const taken: Rect[] = [];
  const places = seats.map(({ plate }): TagPlace => {
    const x = Math.max(
      EDGE,
      Math.min(width - EDGE - w, plate.x + plate.w / 2 - w / 2),
    );
    const at = (left: number, y: number) => ({ x: left, y, w, h: TAG_H });
    const spots: [TagPlace, Rect][] = [
      ["above", at(x, plate.y - TAG_GAP - TAG_H)],
      ["below", at(x, plate.y + plate.h + TAG_GAP)],
      ["right", at(plate.x + plate.w + TAG_GAP, plate.y)],
      ["left", at(plate.x - TAG_GAP - w, plate.y)],
    ];
    const free = spots.find(
      ([, r]) =>
        r.x >= 0 &&
        r.x + r.w <= width &&
        r.y >= barBottom &&
        r.y + r.h <= layout.hand.top &&
        ![...solid, ...taken].some((o) => rectsOverlap(o, r)),
    );
    if (!free) return "inside";
    taken.push(free[1]);
    return free[0];
  });
  return ["inside", ...places];
}

/**
 * 상태 표를 위쪽 막대, 자리 판, 판에 놓인 카드(`blocked`), 다른 사람의 표와 겹치지 않는 곳에 둔다. 한 사람이 더 끊겨도 앞서
 * 뜬 표가 움직이지 않게, 모두 표를 단 것으로 보고 정한다
 */
export function statusTags(layout: Layout, blocked: Rect[]): StatusTags {
  const places = fit(layout, blocked, FULL_W);
  if (!places.slice(1).includes("inside")) return { full: true, places };
  return { full: false, places: fit(layout, blocked, SHORT_W) };
}

/** 낸 카드가 놓이는 자리. 조금 기울여 놓으므로 둘레를 더 잡는다 */
export function playedCardRects({ trick }: Layout): Rect[] {
  const { w, h } = trick.card;
  return trick.slots.map((s) => ({
    x: s.x - w / 2 - 4,
    y: s.y - h / 2 - 4,
    w: w + 8,
    h: h + 8,
  }));
}
