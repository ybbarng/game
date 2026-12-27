import { cardHeight, HWATU_SHAPE } from "@/components/card-fx/kind";
import type { Rect } from "@/layout/compute-layout";
import { textWidth } from "./plate-plan";
import type { HwatuLayout } from "./table-layout";

/*
 * 한 사람이 먹은 패를 펼쳐 보이는 상자의 배치. 바닥과 손패, 차례 안내를 가리지 않게 위 막대와 가운데 판 사이에 둔다.
 * 카드는 상자에 맞춰 겹치지 않게 놓고, 아주 많을 때만 달 숫자가 보일 만큼 남기고 겹친다
 */

/** 상자 안쪽 여백과 테두리 */
export const OPEN_INSET = 7;
/** 이름 줄의 높이와 그 아래 틈 */
export const OPEN_HEAD_H = 24;
export const OPEN_HEAD_GAP = 4;

const MAX_W = 640;
const CARD_MAX = 44;
/** 겹치지 않고 놓을 때 카드의 가장 작은 폭. 이보다 줄여야 하면 겹친다 */
const CARD_MIN = 18;
/** 겹칠 때 카드의 폭과, 그때 보이는 폭의 하한. 달 숫자 두 자리가 다 보인다 */
const OVERLAP_W = [22, 20, 18, 16] as const;
const SEEN_MIN = 9;

const CARD_GAP = 2;
const ROW_GAP = 4;
const GROUP_GAP = 9;
/** 묶음 이름(광·열끗·띠·피)과 첫 카드 사이 */
const LABEL_GAP = 3;
/** 묶음 이름의 글자 크기(`HwatuCapturedOpen`의 `text-[10px]`) */
const LABEL_SIZE = 10;

export interface OpenGroup {
  key: string;
  count: number;
  cards: readonly string[];
}

export interface OpenLayout {
  card: number;
  /** 카드를 놓은 높이 */
  height: number;
  labels: { key: string; count: number; x: number; y: number; w: number }[];
  cards: { id: string; x: number; y: number }[];
}

/** 펼친 상자가 쓸 수 있는 자리 */
export function openRect({ hud, center, table }: HwatuLayout): Rect {
  const y = hud.y + hud.h + 2;
  const w = Math.min(MAX_W, table.w);
  return { x: table.x + (table.w - w) / 2, y, w, h: center.y - 2 - y };
}

function place(
  width: number,
  height: number,
  groups: readonly OpenGroup[],
  card: number,
  step: number,
  /** 묶음을 되도록 나누지 않고 다음 줄로 넘긴다 */
  whole: boolean,
): OpenLayout | null {
  const cardH = cardHeight(HWATU_SHAPE, card);
  const out: OpenLayout = { card, height: 0, labels: [], cards: [] };
  let x = 0;
  let row = 0;
  const top = () => row * (cardH + ROW_GAP);
  for (const { key, count, cards } of groups) {
    if (cards.length === 0) continue;
    const label = Math.max(
      textWidth(key, LABEL_SIZE),
      textWidth(String(count), LABEL_SIZE),
    );
    const first = label + LABEL_GAP + card;
    const all = first + (cards.length - 1) * step;
    if (x > 0) x += GROUP_GAP;
    if (x > 0 && x + (whole && all <= width ? all : first) > width) {
      x = 0;
      row++;
    }
    out.labels.push({ key, count, x, y: top(), w: label });
    x += label + LABEL_GAP;
    for (const [i, id] of cards.entries()) {
      if (i > 0) x += step;
      if (x + card > width) {
        x = 0;
        row++;
      }
      out.cards.push({ id, x, y: top() });
    }
    x += card;
  }
  out.height = top() + cardH;
  return out.height <= height ? out : null;
}

/** 폭 `width`, 높이 `height` 안에 카드가 가장 커지게 놓는다 */
export function spreadCaptured(
  width: number,
  height: number,
  groups: readonly OpenGroup[],
): OpenLayout {
  const tries = (card: number, step: number) =>
    place(width, height, groups, card, step, true) ??
    place(width, height, groups, card, step, false);
  for (let card = CARD_MAX; card >= CARD_MIN; card--) {
    const fit = tries(card, card + CARD_GAP);
    if (fit) return fit;
  }
  for (const card of OVERLAP_W)
    for (let step = card; step >= SEEN_MIN; step--) {
      const fit = tries(card, step);
      if (fit) return fit;
    }
  // 가장 작은 판에서 마흔여덟 장을 다 먹어도 위에서 끝난다. 그보다 작은 창은 아래로 넘치게 둔다
  return place(
    width,
    Number.POSITIVE_INFINITY,
    groups,
    OVERLAP_W[3],
    SEEN_MIN,
    false,
  ) as OpenLayout;
}
