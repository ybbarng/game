import { cardHeight, cardWidth, HWATU_SHAPE } from "@/components/card-fx/kind";
import {
  computeLayout,
  type Layout,
  type Rect,
  rectsOverlap,
  type Size,
} from "@/layout/compute-layout";

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));

export interface HwatuLayout extends Layout {
  /** 자리 판 안 먹은 패 한 장 폭 */
  captured: number;
  /** 바닥 카드 한 장 폭 */
  floor: number;
  /** 더미 한 장 폭 */
  deck: number;
  /** 다른 사람 손패 뒷면 부채 한 장 크기(`fanSlot`에 넣는다) */
  fan: Size;
}

/**
 * 다른 사람 자리 판의 처음 크기. 셋 넘게 둘러앉으면 판을 좁혀 양옆·위에 나란히 앉힌다.
 * `compact`는 먹은 패 네 묶음이 없는 판(나이롱뽕: 이름 줄과 뽕 묶음 한 줄)이라 낮게 잡는다
 */
function plateSize(
  width: number,
  height: number,
  players: number,
  compact: boolean,
): Size {
  const portrait = width < height;
  const short = !portrait && height <= 600;
  const g = clamp(Math.min(width, height) * 0.02, 8, 24);
  const others = players - 1;
  if (portrait) {
    const across = Math.min(others, 3);
    return {
      w: (width - (across + 1) * g) / across,
      h: compact
        ? clamp(height * 0.09, 64, 80)
        : others >= 4
          ? clamp(height * 0.11, 84, 108)
          : clamp(height * 0.12, 96, 116),
    };
  }
  const many = others >= 3;
  if (short)
    return {
      w: many ? clamp(width * 0.22, 180, 260) : clamp(width * 0.34, 240, 340),
      h: compact ? clamp(height * 0.17, 56, 68) : clamp(height * 0.22, 76, 90),
    };
  return {
    w: many ? clamp(width * 0.22, 220, 320) : clamp(width * 0.3, 300, 440),
    h: compact ? clamp(height * 0.11, 68, 92) : clamp(height * 0.16, 96, 132),
  };
}

/**
 * 바닥 높이의 목표. 이보다 낮으면 양옆 자리 판을 올려 바닥을 넓힌다. 다 올려도 이보다 낮을 수 있어, 바닥·더미 카드
 * 크기와 `pilesBeside`가 남은 높이에 맞춘다
 */
const MIN_FLOOR_H = 180;

/** 가운데 판에서 카드를 놓을 수 있는 높이(위 여백과 아래 두 줄 글을 뺀 것, `HwatuBoard`) */
const boardRoom = (center: Rect) => center.h - 56;

/**
 * 더미 아래에 고를 카드를 쌓을 높이가 없으면 참. 남은 장수를 더미 위에 적고, 고를 카드는 더미 옆에 놓는다(`HwatuPiles`).
 * 쌓는 높이는 카드 둘과 남은 장수 줄·카드 이름 줄·둘 사이 틈, 고스톱의 뻑 두 줄이다
 */
export const pilesBeside = (layout: HwatuLayout): boolean =>
  2 * cardHeight(HWATU_SHAPE, layout.deck) + 79 > boardRoom(layout.center);

/**
 * 화투 둘러앉은 판(docs/05 4.11, `computeLayout`의 `board: "floor"`). 다른 사람은 판 위 끝(넷 넘으면 양옆도)
 * 자리 판에 앉고 그 아래로 손패 뒷면 부채를 펼친다. 가운데 넓은 바닥, 아래 내 손패와 그 양옆에 내 자리 판·
 * 단추 칸. 판 내내 자리가 움직이지 않게 손패 칸은 처음 장수(`handMax`)로 잡는다. 고스톱·민화투·나이롱뽕이 쓴다
 */
export function hwatuLayout(
  width: number,
  height: number,
  players: number,
  handMax: number,
  /** 낮은 자리 판(`plateSize`) */
  { compact = false }: { compact?: boolean } = {},
): HwatuLayout {
  const portrait = width < height;
  const short = !portrait && height <= 600;
  const input = {
    width,
    height,
    playerCount: players,
    handCount: handMax,
    card: HWATU_SHAPE,
    handShare: short
      ? { landscape: 0.2, portrait: 0.2 }
      : { landscape: 0.17, portrait: 0.2 },
    plate: plateSize(width, height, players, compact),
    hudHeight: short ? 30 : 36,
    board: "floor" as const,
  };
  // 부채 높이는 자리 판 높이로 정해진다. 한 번 놓아 본 자리 판으로 부채를 정하고, 그만큼 바닥을 내려 다시 놓는다
  const first = computeLayout(input);
  const plateH = first.seats[1]?.plate.h ?? 60;
  const fanH = Math.round(clamp(plateH * 0.4, 28, 46));
  const fan = { w: cardWidth(HWATU_SHAPE, fanH), h: fanH };
  const layout = computeLayout({
    ...input,
    fanHeight: fanH,
    // 나이롱뽕은 가운데에 더미와 버린 패 한 더미만 놓아 낮은 바닥에도 든다
    ...(compact ? {} : { minFloorH: MIN_FLOOR_H }),
  });

  const plates = [...layout.seats.slice(1).map((s) => s.plate), layout.myPlate];
  const platH = Math.min(...plates.map((p) => p.h));
  const platW = Math.min(...plates.map((p) => p.w));
  // 자리 판: 글과 여백(38px, `plateHeadH`)·묶음 이름(16px)을 빼고 남는 높이에, 네 묶음이 한 줄로 들어가게
  const captured = Math.floor(
    clamp(
      Math.min(cardWidth(HWATU_SHAPE, platH - 54), (platW - 40) / 4),
      12,
      30,
    ),
  );
  const { center, hand } = layout;
  // 바닥: 같은 달끼리 겹친 묶음이 여남은 개(넉넉히 12묶음, 묶음 하나는 카드 1.3장 폭). 한 줄~세 줄 중 카드가
  // 가장 커지는 줄 수로 잡고, 손패보다 크게 하지 않는다. 아래 52px는 지난 걸음·차례 글 자리
  const bySide = (w: number) =>
    Math.max(
      ...[1, 2, 3].map((rows) =>
        Math.min(
          (center.h - 52) / (rows * HWATU_SHAPE.ratio + (rows - 1) * 0.12),
          (center.w - w - 40) / (Math.ceil(12 / rows) * 1.3),
        ),
      ),
    );
  const floor = Math.floor(clamp(bySide(hand.card.w * 0.8), 24, hand.card.w));
  const deck = Math.floor(Math.min(floor, hand.card.w * 0.8));
  return { ...layout, captured, floor, deck, fan };
}

/**
 * 손패 `count`장의 카드 사이 간격(왼쪽 끝에서 다음 카드 왼쪽 끝까지). 손패 줄에 남는 폭이 있으면 겹치지 않게
 * 벌리고(카드 사이 조금 띄움), 모자라면 겹친다. 손패 양옆에 내 자리 판·단추 칸이 있으면 그 사이 폭만 쓴다
 */
export function handStepFor(layout: HwatuLayout, count: number): number {
  const { hand, myPlate, actions, gutter: g } = layout;
  if (count <= 1) return hand.card.w;
  const beside = actions !== null && myPlate.y >= hand.top;
  const avail = beside
    ? actions.x - (myPlate.x + myPlate.w) - 2 * g
    : layout.table.w;
  return Math.max(
    hand.card.w * 0.3,
    Math.min(hand.card.w * 1.06, (avail - hand.card.w) / (count - 1)),
  );
}

/**
 * 카드 묶음 여럿(장수 `sizes`)을 폭 `fit` 안 한 줄에 놓을 때 묶음 안 카드 사이 간격. 보통은 8px씩 겹치고, 넘치면 더
 * 겹친다. 나이롱뽕 자리 판의 뽕 묶음과 판 끝에 펴 보인 손패가 쓴다
 */
export function rowStep(
  fit: number,
  width: number,
  gap: number,
  sizes: readonly number[],
): number {
  const groups = sizes.filter((n) => n > 0);
  const hidden = groups.reduce((sum, n) => sum + n - 1, 0);
  const left = fit - groups.length * width - (groups.length - 1) * gap;
  return Math.max(2, Math.min(width - 8, left / Math.max(1, hidden)));
}

/** 판 끝 결과 상자를 판에만 두기에 이보다 낮으면 아래(손패 줄)까지 넓힌다 */
const END_BOX_MIN_H = 220;

/** 결과 상자 안을 옆으로 나란히(결과 | 점수표) 놓는가. 좁으면 반쪽에 단추 셋이 한 줄로 들어가지 않아 위아래로 쌓는다 */
export const endBoxWide = (rect: Rect): boolean =>
  rect.w >= 400 && rect.w > rect.h * 1.8;

/** 결과와 단추가 굴리지 않고 다 보이는 높이 */
const endBoxNeeds = (rect: Rect): number => (endBoxWide(rect) ? 110 : 160);

/**
 * 판 끝 결과 상자 자리. 보통은 가운데 판이고, 판이 낮으면(휴대폰 가로에 여럿) 판이 끝나 비는 손패 줄까지 아래로
 * 넓힌다. 손패 옆 내 자리 판·단추 칸은 가리지 않게 그 사이 폭만 쓴다. 그 폭이 판보다 많이 좁으면 판 그대로 두되,
 * 단추까지 보이지 않을 만큼 낮으면 내 자리 판을 덮는다. 중간에 끝낸 판(`quit`)은 볼 결과가 없으니 화면 아래까지 덮는다
 */
export function endBoxRect(
  layout: HwatuLayout,
  height: number,
  quit = false,
): Rect {
  const { center, gutter: g, myPlate, actions, hand } = layout;
  if (center.h >= END_BOX_MIN_H) return center;
  const y = center.y;
  const h = height - g - y;
  if (quit) return { ...center, h };
  let x0 = center.x;
  let x1 = center.x + center.w;
  const probe: Rect = { x: x0, y, w: x1 - x0, h };
  for (const r of [myPlate, actions]) {
    if (!r || !rectsOverlap(probe, r)) continue;
    if (r.x + r.w / 2 < center.x + center.w / 2)
      x0 = Math.max(x0, r.x + r.w + g / 2);
    else x1 = Math.min(x1, r.x - g / 2);
  }
  if (x1 - x0 < center.w * 0.6) {
    if (center.h >= endBoxNeeds(center)) return center;
    // 내 자리 판이 손패 위에 있으면 손패는 남긴다
    const handTop =
      Math.min(...hand.slots.map((s) => s.y)) - hand.card.h / 2 - g / 2;
    const bottom = myPlate.y + myPlate.h <= handTop ? handTop : height - g;
    return { ...center, h: bottom - y };
  }
  return { x: x0, y, w: x1 - x0, h };
}
