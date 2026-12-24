import { cardHeight, cardWidth, HWATU_SHAPE } from "@/components/card-fx/kind";
import {
  computeLayout,
  type Layout,
  lowLandscape,
  type Rect,
  rectsOverlap,
  type Size,
} from "@/layout/compute-layout";

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));

/**
 * 가운데 판의 글을 놓는 꼴(`HwatuBoard`).
 * - `under`: 카드 아래 두 줄(지난 걸음, 상태 줄)
 * - `line`: 아주 낮은 판. 카드 아래 한 줄에 나란히
 * - `tall`: 좁은 판. 상태 글이 두 줄로 바뀔 자리까지 카드 아래에 비운다
 * - `beside`: 좁고 낮은 판. 카드 옆에
 */
export type BoardNotes = "under" | "line" | "tall" | "beside";

export interface HwatuLayout extends Layout {
  /** 자리 판 안 먹은 패 한 장 폭 */
  captured: number;
  /** 바닥 카드 한 장 폭 */
  floor: number;
  /** 더미 한 장 폭 */
  deck: number;
  /** 다른 사람 손패 뒷면 부채 한 장 크기(`fanSlot`에 넣는다) */
  fan: Size;
  /** 바닥 묶음 사이. 낮은 판의 작은 카드는 좁혀야 열두 묶음이 셈한 줄 수에 든다 */
  floorGap: number;
  /** 가운데 판의 글(지난 걸음·상태 줄)을 놓는 꼴 */
  notes: BoardNotes;
  /** 가운데 판에서 카드를 놓을 수 있는 높이. 판 아래 글과 위아래 여백을 뺀 것이다 */
  cardRoom: number;
  /**
   * 단추 칸을 두 줄로 채워 놓는가(`HwatuActions`). 휴대폰은 칸이 낮아, 글 길이에 따라 줄을 바꾸게 두면 단추 셋이 세 줄이 되어
   * 화면 밖으로 나간다. 눕힌 휴대폰은 칸 폭과 상관없이 늘 채운다
   */
  packedActions: boolean;
}

/** 세로 화면의 단추 칸이 이보다 좁으면 두 줄로 채운다 */
const PACKED_W = 170;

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
  const short = lowLandscape(width, height);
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
      w: many
        ? Math.min(
            clamp(width * 0.22, 180, 260),
            // 다섯 명이면 네 판을 위에 나란히 놓을 수 있는 폭까지
            (width - (others + 1) * g) / others,
          )
        : clamp(width * 0.34, 240, 340),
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
/**
 * 나이롱뽕의 바닥 높이 목표. 버린 패는 뽕을 부를지 보는 카드라 손패만 하게 둔다. 손패 한 장(폭 78px이면 높이 125px)과 두 줄
 * 상태 글·장수 줄이 든다
 */
const MIN_PILE_H = 240;

/**
 * 바닥이 이보다 낮으면 묶음 사이를 좁힌다. 눕힌 휴대폰과 320×568 같은 작은 휴대폰이다. 이보다 높아도 8px씩 띄운 열두 묶음이
 * 글을 덮으면 좁힌다
 */
const LOW_FLOOR_H = 200;
/** 바닥 카드 한 장의 가장 작은 폭 */
const FLOOR_MIN_W = 24;
/** 나이롱뽕의 버린 패 한 장의 가장 작은 폭 */
export const PILE_MIN_W = 32;
/** 카드 위아래에서 글과 여백이 쓰는 높이 */
const NOTES_H: Record<BoardNotes, number> = {
  under: 52,
  line: 28,
  tall: 76,
  beside: 12,
};
/** 판 아래 글을 한 줄에 나란히 적을 수 있는 판의 폭 */
const ONE_LINE_MIN_W = 300;
/**
 * 나이롱뽕의 가장 긴 상태 글(「스톱할 수 있어요(벌점 10). 스톱하거나 한 장 가져오세요.」)이 한 줄에 드는 판의 폭.
 * 글꼴이 넓은 기기에서도 들게 폭의 15%를 남긴다
 */
const LONG_STATUS_W = 440;

/** 낮은 가로 화면에서 배우기 미션 띠를 담은 위 막대의 높이(12px 글 두 줄) */
export const MISSION_BAR_H = 42;

/** 더미 아래에 적는 고스톱의 뻑 두 줄이 한 줄보다 더 쓰는 높이 */
export const PPUK_ROOM = 15;

/**
 * 더미 아래에 고를 카드를 쌓을 높이가 없으면 참. 남은 장수를 더미 위에 적고, 고를 카드는 더미 옆에 놓는다(`HwatuPiles`).
 * 쌓는 높이는 카드 둘과 남은 장수 줄·카드 이름 줄·둘 사이 틈이고, 그 아래에 더 적을 것이 있으면 `extra`로 넣는다
 */
export const pilesBeside = (layout: HwatuLayout, extra = 0): boolean =>
  2 * cardHeight(HWATU_SHAPE, layout.deck) + 64 + extra > layout.cardRoom;

/** 버린 패 아래 장수 줄과 틈 */
const PILE_COUNT_H = 24;

/**
 * 나이롱뽕의 버린 패 한 장의 폭과 장수를 적는 자리. 손패보다 크게 하지 않는다. 장수를 카드 아래에 적어 카드가 손패의 8할보다
 * 작아지면 카드 위에 적고 그만큼 키운다
 */
export function pileSize(layout: HwatuLayout): {
  width: number;
  countOnCard: boolean;
} {
  const fit = (room: number) =>
    Math.floor(Math.min(layout.hand.card.w, cardWidth(HWATU_SHAPE, room)));
  const below = fit(layout.cardRoom - PILE_COUNT_H);
  const countOnCard = below < layout.hand.card.w * 0.8;
  return { width: countOnCard ? fit(layout.cardRoom) : below, countOnCard };
}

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
  {
    compact = false,
    missionBar = false,
  }: {
    /** 낮은 자리 판(`plateSize`) */
    compact?: boolean;
    /** 위 막대에 배우기 미션 띠를 둔다(`useBarMission`) */
    missionBar?: boolean;
  } = {},
): HwatuLayout {
  const short = lowLandscape(width, height);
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
    hudHeight: missionBar ? MISSION_BAR_H : short ? 30 : 36,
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
    minFloorH: compact ? MIN_PILE_H : MIN_FLOOR_H,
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
  const minCard = cardHeight(HWATU_SHAPE, compact ? PILE_MIN_W : FLOOR_MIN_W);
  const notes: BoardNotes =
    compact && center.w < LONG_STATUS_W
      ? center.h - NOTES_H.tall - 4 >= minCard
        ? "tall"
        : "beside"
      : center.h - NOTES_H.under >= minCard || center.w < ONE_LINE_MIN_W
        ? "under"
        : "line";
  // 바닥: 같은 달끼리 겹친 묶음이 여남은 개(넉넉히 12묶음, 묶음 하나는 카드 1.3장 폭). 한 줄~세 줄 중 카드가
  // 가장 커지는 줄 수로 잡고, 손패보다 크게 하지 않는다. 판 아래 글 자리(`NOTES_H`)를 뺀다
  const bySide = (w: number) =>
    Math.max(
      ...[1, 2, 3].map((rows) =>
        Math.min(
          (center.h - NOTES_H[notes]) /
            (rows * HWATU_SHAPE.ratio + (rows - 1) * 0.12),
          (center.w - w - 40) / (Math.ceil(12 / rows) * 1.3),
        ),
      ),
    );
  const floor = Math.floor(
    clamp(bySide(hand.card.w * 0.8), FLOOR_MIN_W, hand.card.w),
  );
  const deck = Math.floor(Math.min(floor, hand.card.w * 0.8));
  const cardRoom = center.h - NOTES_H[notes] - (notes === "line" ? 0 : 4);
  /** 열두 묶음을 `gap`씩 띄워 놓은 높이가 글 위에 드는지. 36px은 판 여백과 더미 옆 틈(`HwatuBoard`) */
  const fits = (gap: number) => {
    const row = Math.floor((center.w - 36 - deck + gap) / (floor + gap));
    const rows = Math.ceil(12 / Math.max(1, row));
    return rows * cardHeight(HWATU_SHAPE, floor) + (rows - 1) * gap <= cardRoom;
  };
  const floorGap =
    center.h < LOW_FLOOR_H || !fits(8) ? clamp(floor * 0.1, 4, 8) : 8;
  return {
    ...layout,
    captured,
    floor,
    deck,
    fan,
    floorGap,
    notes,
    cardRoom,
    packedActions: short || (layout.actions?.w ?? 0) < PACKED_W,
  };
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
 * 단추까지 보이지 않을 만큼 낮으면 내 자리 판을 덮는다. 중간에 끝낸 판(`quit`)은 볼 결과가 없으니 화면 아래까지 덮는다.
 * 상자 안에 방장이 나갔다는 알림까지 들면(`hostLeft`) 판이 높아도 그렇게 한다
 */
export function endBoxRect(
  layout: HwatuLayout,
  height: number,
  quit = false,
  hostLeft = false,
): Rect {
  const { center, gutter: g, myPlate, actions, hand } = layout;
  if (center.h >= END_BOX_MIN_H && !(quit && hostLeft)) return center;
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
