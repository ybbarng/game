/**
 * 화면 크기와 인원으로 카드·자리 판의 좌표를 계산한다 (docs/05-layout.md 4절).
 * 순수 함수라 화면 크기별로 테스트할 수 있다. 모든 좌표는 무대 왼쪽 위 기준 px.
 */
import {
  type CardShape,
  cardWidth,
  PLAYING_SHAPE,
} from "@/components/card-fx/kind";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  w: number;
  h: number;
}

export interface LayoutInput {
  width: number;
  height: number;
  playerCount: number;
  /** 내 손패 장수 */
  handCount: number;
  /** 카드 모양(card-fx `CardShape`). 기본은 트럼프 `PLAYING_SHAPE`, 화투는 `HWATU_SHAPE` */
  card?: CardShape;
  /**
   * 손패 카드 크기의 몫. 가로 화면은 화면 높이의 이만큼을 카드 높이로, 세로 화면은 화면 폭의 이만큼을 카드 폭으로
   * 잡는다(넘으면 줄인다). 기본 0.24·0.2(마이티·하트)
   */
  handShare?: { landscape: number; portrait: number };
  /** 다른 사람 자리 판의 처음 크기(겹치면 줄인다). 기본은 마이티·하트의 이름·장수 판 크기 */
  plate?: Size;
  /** 위쪽 막대 높이. 기본은 마이티(세로 화면은 두 줄) */
  hudHeight?: number;
  /**
   * 판 가운데를 무엇에 쓰나. `trick`(기본): 한 바퀴에 낸 카드를 놓는 작은 바닥과 행동 패널.
   * `floor`: 바닥 패·더미를 펼치는 넓은 판(화투). 위쪽에 앉은 사람은 판 위 끝에 붙이고, 내 자리 판과
   * 내 단추 칸(`actions`)은 손패 옆(자리가 모자라면 손패 바로 위)에 두고, 남은 가장 넓은 곳을 바닥으로 쓴다
   */
  board?: "trick" | "floor";
  /**
   * 다른 사람 손패 뒷면 부채의 카드 높이(`fanCardSize(layout).h`). 주면 위쪽 자리 판 아래로 나온 부채만큼
   * 바닥을 내려 겹치지 않게 한다. 기본(주지 않음)은 마이티·하트처럼 부채가 바닥 위쪽에 조금 걸쳐도 둔다.
   * 부채 높이는 자리 판 높이로 정해지므로, 한 번 계산한 배치로 `fanCardSize`를 구해 다시 부른다
   */
  fanHeight?: number;
  /**
   * `floor` 판의 바닥이 이보다 낮으면, 맞은편보다 내려앉은 양옆 자리 판을 올려 바닥을 넓힌다. 세로 화면은 모자란
   * 만큼만(많아야 맞은편과 나란해질 때까지), 가로 화면은 맞은편과 나란히. 자리 판끼리 겹치게 되면 올리지 않는다.
   * 두세 명은 모두 위 끝에 앉아 달라지지 않는다
   */
  minFloorH?: number;
}

export interface SeatLayout {
  /** 나부터 차례 순서로 몇 번째인가. 0이 나 */
  offset: number;
  angle: number;
  anchor: Point;
  plate: Rect;
}

export interface Layout {
  orientation: "landscape" | "portrait";
  gutter: number;
  hud: Rect;
  table: Rect;
  /** 바닥이자 행동 패널 자리 */
  center: Rect;
  hand: { card: Size; rows: number; top: number; slots: Point[] };
  /** `offset` 순서. 0번은 내 자리(자리 판 없이 손패 위 가운데) */
  seats: SeatLayout[];
  trick: { card: Size; slots: Point[] };
  /** 내 자리 판: 손패 바로 위 구석. 이름·돈·주공 표시·먹은 점수 카드를 보인다 */
  myPlate: Rect;
  /** `board: "floor"`일 때 내 단추·알림 칸(내 자리 판의 맞은편). 아니면 null */
  actions: Rect | null;
}

/** 자리 판을 아무리 줄여도 지키는 높이. 가장 촘촘한 네 줄(42px)과 위아래 테두리(2px)다 */
export const PLATE_MIN_H = 44;
/**
 * 내 자리 판의 가장 좁은 폭. 「나 프렌드 선」과 「점수 20장 … -6400」이 두 줄에 들어간다(320px 화면에서 옆에 「내 차례」 안내가
 * 들 자리는 남긴다)
 */
export const MY_PLATE_MIN_W = 100;
/** 자리가 모자랄 때 줄인 내 자리 판 높이. 이름·표시 한 줄과 점수·돈 한 줄을 붙여 놓는다 */
export const MY_PLATE_LOW_H = 30;
/** 7명이 좁은 화면에서 할 때처럼 그 높이도 없을 때. 두 줄이 간신히 들어가는 높이다 */
const MY_PLATE_LOWEST_H = 26;
/** 눕힌 휴대폰의 화투 판에서 손패 옆에 두는 내 자리 판의 가장 좁은 폭. 320px 화면의 네 명 자리 판(96px)과 같다 */
const BESIDE_MIN_W = 96;
/** 단추 칸의 가장 낮은 높이. 좁은 칸에서 40px 단추 두 줄과 사이 4px(`HwatuActions`)이 든다 */
const ACTIONS_MIN_H = 84;
/** 이 폭보다 좁으면 이름 옆에 「프렌드」·「선」이 함께 들지 않아 자리 판이 「주공」·「프렌드」를 제 줄에 둔다 */
const PLATE_INLINE_TAG_W = 118;
/** 점수 카드 그림(16px)까지 드는 높이: 세 줄인 넓은 판(내 판 포함) */
const PLATE_CARDS_H = 58;
/** 점수 카드 그림까지 드는 높이: 표시를 제 줄에 둔 좁은 판. 15+12+12+16과 줄 사이 3, 위 여백 2, 테두리 2 */
const NARROW_CARDS_H = 62;
/** 좁은 판의 네 줄이 보통 줄 높이로 드는 높이. 15+12+12+12와 줄 사이 3, 테두리 2 */
const NARROW_SNUG_H = 56;
/** 자리 판끼리 겹칠 때 폭보다 먼저 낮춰 보는 높이. 마지막 둘은 가장 촘촘한 네 줄(12+10+10+10)로 그린다 */
const PLATE_LOWER_H = [60, NARROW_SNUG_H, 51, 46];

export interface PlateRows {
  /** 「주공」·「프렌드」를 이름 옆 대신 셋째 줄에 둔다 */
  stacked: boolean;
  /** 점수 카드 그림이 들어간다. 아니면 「점수 N장」 */
  cards: boolean;
  /** 줄 높이: 넉넉함(글자 기본값) · 글자에 맞춤 · 가장 촘촘함 */
  density: "roomy" | "snug" | "tight";
}

/** 자리 판 크기에 드는 줄. `SeatPlate`는 이것만 보고 그린다 */
export function plateRows({ w, h }: Size, mine: boolean): PlateRows {
  const stacked = !mine && w < PLATE_INLINE_TAG_W;
  const cards = h >= (stacked ? NARROW_CARDS_H : PLATE_CARDS_H);
  if (mine)
    return { stacked, cards, density: h <= MY_PLATE_LOW_H ? "tight" : "roomy" };
  if (stacked)
    return { stacked, cards, density: h < NARROW_SNUG_H ? "tight" : "snug" };
  return { stacked, cards, density: cards ? "roomy" : "snug" };
}

/** 뒷면 부채가 자리 판 끝에서 판 쪽으로 나오는 길이(카드 높이 배): 가운데 0.22 + 반 장 */
export const FAN_PEEK = 0.72;

/** 나부터 차례 순서로 k번째 사람의 각도(0° = 오른쪽, 90° = 아래). docs/05-layout.md 3.6절 */
const SEAT_ANGLES: Record<number, number[]> = {
  2: [270],
  3: [205, 335],
  4: [180, 270, 0],
  5: [165, 235, 305, 15],
  6: [160, 215, 270, 325, 20],
  7: [150, 195, 240, 300, 345, 30],
};

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));
const rad = (deg: number) => (deg * Math.PI) / 180;

/** 눕힌 휴대폰처럼 낮은 가로 화면인가. 화면이 낮아 바닥·단추 자리를 따로 셈한다(화투 판) */
export function lowLandscape(width: number, height: number): boolean {
  return width >= height && height <= 600;
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
  );
}

const DEFAULT_HAND_SHARE = { landscape: 0.24, portrait: 0.2 };

function handLayout(
  W: number,
  H: number,
  g: number,
  n: number,
  portrait: boolean,
  ratio: number,
  share: { landscape: number; portrait: number },
  /** 좁아도 두 줄로 나누지 않는다(화투 판은 손패를 한 줄로 그린다, `handStepFor`) */
  oneRow: boolean,
) {
  const usableW = W - 2 * g;
  const count = Math.max(1, n);
  const byWidth = usableW / (1 + 0.55 * (count - 1));
  const byHeight = portrait
    ? W * share.portrait
    : (H * share.landscape) / ratio;
  let cw = clamp(Math.min(byWidth, byHeight), 44, 200);
  let step = count > 1 ? Math.min(cw * 0.75, (usableW - cw) / (count - 1)) : 0;
  let rows = 1;
  if (!oneRow && portrait && count > 1 && step < Math.max(30, cw * 0.42)) {
    rows = 2;
    const top = Math.ceil(count / 2);
    cw = Math.min(W * share.portrait, usableW / (1 + 0.55 * (top - 1)));
    step = top > 1 ? Math.min(cw * 0.75, (usableW - cw) / (top - 1)) : 0;
  }
  const ch = cw * ratio;
  const lift = ch * 0.2;
  const height = rows === 1 ? ch + lift : ch * 1.5 + lift;
  const top = H - g - height;

  const slots: Point[] = [];
  const perRow = rows === 1 ? count : Math.ceil(count / 2);
  for (let i = 0; i < n; i++) {
    const row = rows === 1 ? 0 : Math.floor(i / perRow);
    const inRow = rows === 1 ? n : row === 0 ? perRow : n - perRow;
    const col = i - row * perRow;
    const totalW = cw + step * (inRow - 1);
    const x0 = W / 2 - totalW / 2 + cw / 2;
    slots.push({ x: x0 + step * col, y: top + lift + ch / 2 + row * ch * 0.5 });
  }
  return { card: { w: cw, h: ch }, rows, top, slots };
}

export function computeLayout(input: LayoutInput): Layout {
  const { width: W, height: H, playerCount } = input;
  const portrait = W / H < 1;
  const g = clamp(Math.min(W, H) * 0.02, 8, 24);

  const ratio = (input.card ?? PLAYING_SHAPE).ratio;
  const floorBoard = input.board === "floor";
  const hand = handLayout(
    W,
    H,
    g,
    input.handCount,
    portrait,
    ratio,
    input.handShare ?? DEFAULT_HAND_SHARE,
    floorBoard,
  );
  // 세로 화면 마이티는 위쪽 막대를 두 줄(공약·버튼 / 주공·프렌드)로 쓴다.
  const hudH = input.hudHeight ?? (portrait ? 58 : H < 480 ? 32 : 40);
  const hud: Rect = { x: g, y: g, w: W - 2 * g, h: hudH };
  const table: Rect = {
    x: g,
    y: g + hudH,
    w: W - 2 * g,
    h: hand.top - g - (g + hudH),
  };

  // 자리 판
  const angles = [90, ...(SEAT_ANGLES[playerCount] ?? [])];
  let plate: Size =
    input.plate ??
    (portrait
      ? { w: clamp(W * 0.24, 76, 112), h: 64 }
      : {
          w: clamp(W * 0.12, 120, 180),
          h: clamp(table.h * 0.22, PLATE_MIN_H, 64),
        });
  // 세로 화면은 자리 판을 위쪽에 모으고 그 아래를 바닥으로 쓴다.
  const C: Point = portrait
    ? { x: table.x + table.w / 2, y: table.y + table.h * 0.27 }
    : { x: table.x + table.w / 2, y: table.y + table.h / 2 };

  // 겹치면 글이 들어가는 폭을 지키려고 높이부터 낮춘다(320px 화면의 7명). 그래도 겹치면 폭도 줄인다.
  const lower =
    input.plate || floorBoard
      ? []
      : PLATE_LOWER_H.filter((h) => h < plate.h).map((h) => ({ ...plate, h }));

  let seats: SeatLayout[] = [];
  for (let attempt = 0; attempt < 4 + lower.length; attempt++) {
    const Rx = table.w / 2 - plate.w / 2;
    const Ry = portrait ? table.h * 0.23 : table.h / 2 - plate.h / 2;
    seats = angles.map((angle, offset) => {
      if (offset === 0) {
        const anchor = { x: W / 2, y: hand.top };
        return {
          offset,
          angle,
          anchor,
          plate: { x: anchor.x - plate.w / 2, y: anchor.y, w: plate.w, h: 0 },
        };
      }
      const anchor = {
        x: C.x + Rx * Math.cos(rad(angle)),
        y: C.y + Ry * Math.sin(rad(angle)),
      };
      const x = clamp(
        anchor.x - plate.w / 2,
        table.x,
        table.x + table.w - plate.w,
      );
      // 넓은 바닥 판은 위쪽에 앉은 사람을 판 위 끝에 붙여 가운데를 비운다.
      const y =
        floorBoard && Math.sin(rad(angle)) < -0.3
          ? table.y
          : clamp(anchor.y - plate.h / 2, table.y, table.y + table.h - plate.h);
      return { offset, angle, anchor, plate: { x, y, w: plate.w, h: plate.h } };
    });
    const others = seats.slice(1).map((s) => s.plate);
    const overlapping = others.some((a, i) =>
      others.some((b, j) => i < j && rectsOverlap(a, b)),
    );
    if (!overlapping) break;
    plate = lower[attempt] ?? {
      w: plate.w * 0.85,
      h: Math.max(PLATE_MIN_H, plate.h * 0.9),
    };
  }

  // 위쪽 자리 판 아래로 나온 뒷면 부채(fanSlot: 카드 가운데가 판 끝에서 0.22장 아래)
  const peek = (input.fanHeight ?? 0) * FAN_PEEK;
  if (floorBoard) {
    const place = (seats: SeatLayout[]) =>
      floorLayout({
        W,
        H,
        g,
        portrait,
        hud,
        table,
        hand,
        seats,
        plate,
        peek,
      });
    const placed = place(seats);
    const short = (input.minFloorH ?? 0) - placed.center.h;
    const tops = seats.slice(1).filter((s) => s.plate.y <= table.y + 0.5);
    // 두세 명은 모두 위 끝에 앉아 올릴 판이 없다
    if (short <= 0 || tops.length === seats.length - 1) return placed;
    /** 가로 화면에서 모든 자리 판을 한 줄에 고르게 놓을 때 왼쪽에서 `i`번째 판의 x */
    const inRow = (i: number) =>
      table.x + (i * (table.w - plate.w)) / (playerCount - 2);
    const raised = seats.map((s) => {
      if (s.offset === 0) return s;
      // 세로 화면은 모자란 만큼만 올려 바닥을 높인다. 위에 앉은 사람과 좌우로 겹치면 그 사람 손패 뒷면 아래까지다
      if (portrait) {
        const highest = Math.max(
          table.y,
          ...tops
            .filter(
              (t) =>
                t !== s &&
                t.plate.x < s.plate.x + s.plate.w &&
                s.plate.x < t.plate.x + t.plate.w,
            )
            .map((t) => t.plate.y + t.plate.h + peek + g / 2),
        );
        const up = clamp(short, 0, Math.max(0, s.plate.y - highest));
        return {
          ...s,
          anchor: { ...s.anchor, y: s.anchor.y - up },
          plate: { ...s.plate, y: s.plate.y - up },
        };
      }
      // 가로 화면은 맞은편과 나란히 놓아 바닥이 화면 폭을 다 쓰게 한다. 자리는 왼쪽부터 차례 순서다
      const x = inRow(s.offset - 1);
      return {
        ...s,
        anchor: { x: x + plate.w / 2, y: table.y + plate.h / 2 },
        plate: { ...s.plate, x, y: table.y },
      };
    });
    const clash = raised.some((a, i) =>
      raised.some((b, j) => i > 0 && i < j && rectsOverlap(a.plate, b.plate)),
    );
    return clash ? placed : place(raised);
  }

  // 바닥
  let center: Rect;
  let trickCard: Size;
  if (portrait) {
    const platesBottom = Math.max(
      ...seats.slice(1).map((s) => s.plate.y + s.plate.h),
    );
    const top = platesBottom + peek + g;
    const room = table.y + table.h - top;
    // 자리 판 아래 공간이 너무 좁으면(아주 낮은 화면) 겹치더라도 일정 크기를 지킨다.
    const side = Math.min(table.w * 0.8, Math.max(room, table.h * 0.4));
    const cy = room >= side ? top + room / 2 : table.y + table.h - side / 2;
    center = { x: W / 2 - side / 2, y: cy - side / 2, w: side, h: side };
    const tw = Math.min(side * 0.28, hand.card.w);
    trickCard = { w: tw, h: tw * ratio };
  } else {
    const tw = hand.card.w * 0.85;
    trickCard = { w: tw, h: tw * ratio };
    const w = Math.min(tw * 3.4, table.w * 0.42);
    const h = Math.min(trickCard.h * 2.4, table.h * 0.62);
    const cx = table.x + table.w / 2;
    const cy = table.y + table.h / 2 + table.h * 0.06;
    center = { x: cx - w / 2, y: cy - h / 2, w, h };
    // 맞은편 자리 판(위쪽 가운데)이 바닥 위로 내려와 있으면 바닥을 그 아래로 줄인다.
    const above = seats
      .slice(1)
      .map((s) => s.plate)
      .filter(
        (p) =>
          p.x < center.x + center.w &&
          center.x < p.x + p.w &&
          p.y < center.y + center.h / 2,
      );
    const top = Math.max(
      center.y,
      ...above.map((p) => p.y + p.h + peek + g / 2),
    );
    if (top > center.y) {
      const bottom = Math.min(
        table.y + table.h,
        center.y + center.h + (top - center.y) / 2,
      );
      center = { ...center, y: top, h: bottom - top };
      if (trickCard.h > center.h * 0.75) {
        const th = center.h * 0.75;
        trickCard = { w: th / ratio, h: th };
      }
    }
  }

  // 바닥 칸: 자리와 같은 각도로 바닥 안 작은 타원 위에
  const Tc: Point = { x: center.x + center.w / 2, y: center.y + center.h / 2 };
  const Tx = center.w / 2 - trickCard.w / 2;
  const maxTy = center.h / 2 - trickCard.h / 2;
  // 2인은 위·아래 두 칸뿐이라 가운데로 모은다.
  const Ty = playerCount === 2 ? Math.min(trickCard.h * 0.6, maxTy) : maxTy;
  const trickSlots = angles.map((angle) => ({
    x: Tc.x + Tx * Math.cos(rad(angle)),
    y: Tc.y + Ty * Math.sin(rad(angle)),
  }));

  // 내 자리 판: 손패 바로 위 왼쪽 구석. 다른 자리 판이나 바닥 카드와 겹치면 오른쪽 구석,
  // 그래도 겹치면(좁은 세로 화면) 판을 낮춰 본다. 폭은 글이 들어가는 만큼 지킨다.
  const taken = [
    ...seats.slice(1).map((s) => s.plate),
    ...trickSlots.map((s) => ({
      x: s.x - trickCard.w / 2,
      y: s.y - trickCard.h / 2,
      w: trickCard.w,
      h: trickCard.h,
    })),
  ];
  const cornersOf = (w: number, h: number): Rect[] => {
    const y = table.y + table.h - h;
    return [
      { x: table.x, y, w, h },
      { x: table.x + table.w - w, y, w, h },
    ];
  };
  const myW = Math.max(plate.w, MY_PLATE_MIN_W);
  const sizes: Size[] = [
    { w: myW, h: plate.h },
    { w: myW, h: PLATE_MIN_H },
    { w: myW, h: MY_PLATE_LOW_H },
    { w: myW, h: MY_PLATE_LOWEST_H },
    // 아주 낮은 화면(320×560 아래)에 7명일 때만 폭도 줄인다
    { w: myW * 0.75, h: MY_PLATE_LOWEST_H },
  ];
  const myPlate =
    sizes
      .flatMap((s) => cornersOf(s.w, s.h))
      .find((r) => !taken.some((t) => rectsOverlap(r, t))) ??
    (cornersOf(myW * 0.75, MY_PLATE_LOWEST_H)[0] as Rect);

  return {
    orientation: portrait ? "portrait" : "landscape",
    gutter: g,
    hud,
    table,
    center,
    hand,
    seats,
    trick: { card: trickCard, slots: trickSlots },
    myPlate,
    actions: null,
  };
}

/**
 * 넓은 바닥 판(`board: "floor"`). 내 자리 판과 단추 칸은 손패 양옆에 두고(손패 옆이 모자라면 손패 바로 위에
 * 나란히), 다른 자리 판과 겹치지 않는 가장 넓은 곳을 바닥으로 쓴다. 바닥 카드는 놓는 쪽이 정한다(낸 카드 칸은 쓰지 않는다)
 */
function floorLayout(p: {
  W: number;
  H: number;
  g: number;
  portrait: boolean;
  hud: Rect;
  table: Rect;
  hand: Layout["hand"];
  seats: SeatLayout[];
  plate: Size;
  /** 위쪽 자리 판 아래로 나온 뒷면 부채 높이 */
  peek: number;
}): Layout {
  const { W, H, g, table, hand, seats, plate, peek } = p;
  const xs = hand.slots.map((s) => s.x);
  const handW =
    xs.length > 0 ? Math.max(...xs) - Math.min(...xs) + hand.card.w : 0;
  const handH = H - g - hand.top;
  const side = (W - handW) / 2 - 2 * g;
  let myPlate: Rect;
  let actions: Rect;
  let bottom = table.y + table.h;
  // 눕힌 휴대폰은 낮아서, 손패 위에 두면 바닥이 남지 않는다. 좁은 자리 판의 글이 드는 폭까지는 손패 옆에 둔다
  const low = lowLandscape(W, H);
  if (side >= Math.min(plate.w, low ? BESIDE_MIN_W : 200)) {
    const w = Math.min(side, plate.w);
    // 눕힌 휴대폰은 폭이 좁아 단추가 두 줄, 자리 판 글이 많으면 세 줄이 되므로 손패 줄 높이를 다 쓴다
    const h = low ? handH : Math.min(handH, Math.max(plate.h, handH * 0.8));
    myPlate = { x: g, y: H - g - h, w, h };
    actions = { x: W - g - w, y: H - g - h, w, h };
  } else {
    const h = plate.h;
    const actionsH = Math.max(h, ACTIONS_MIN_H);
    const end = table.y + table.h;
    const w = Math.round((table.w - g) * 0.62);
    myPlate = { x: table.x, y: end - h, w, h };
    actions = {
      x: table.x + w + g,
      y: end - actionsH,
      w: table.w - w - g,
      h: actionsH,
    };
    bottom = actions.y - g / 2;
  }

  const others = seats.slice(1).map((s) => s.plate);
  const mid = table.x + table.w / 2;
  const left = others.filter((r) => r.x + r.w < mid);
  const right = others.filter((r) => r.x > mid);
  const across = others.filter((r) => !left.includes(r) && !right.includes(r));
  const below = (rs: Rect[]) =>
    rs.length > 0
      ? Math.max(...rs.map((r) => r.y + r.h)) + peek + g / 2
      : table.y;
  // 양옆 자리 판 사이(맞은편 아래)와 모든 자리 판 아래 중 넓은 쪽
  const between: Rect = (() => {
    const x0 =
      left.length > 0
        ? Math.max(...left.map((r) => r.x + r.w)) + g / 2
        : table.x;
    const x1 =
      right.length > 0
        ? Math.min(...right.map((r) => r.x)) - g / 2
        : table.x + table.w;
    const y0 = below(across);
    return { x: x0, y: y0, w: x1 - x0, h: bottom - y0 };
  })();
  const under: Rect = (() => {
    const y0 = below(others);
    return { x: table.x, y: y0, w: table.w, h: bottom - y0 };
  })();
  // 판 위 끝에 붙은 자리 판 줄 아래, 양옆에 따로 앉은 자리 판(위 끝에 붙지 않은 것) 사이(다섯 명 넘게 둘러앉을 때)
  const middle: Rect = (() => {
    const tops = others.filter((r) => r.y <= table.y + 0.5);
    const sides = others.filter((r) => !tops.includes(r));
    const x0 = Math.max(
      table.x,
      ...sides.filter((r) => r.x + r.w < mid).map((r) => r.x + r.w + g / 2),
    );
    const x1 = Math.min(
      table.x + table.w,
      ...sides.filter((r) => r.x > mid).map((r) => r.x - g / 2),
    );
    const y0 = below(tops);
    return { x: x0, y: y0, w: x1 - x0, h: bottom - y0 };
  })();
  const area = (r: Rect) => Math.max(0, r.w) * Math.max(0, r.h);
  const center = [between, under, middle].reduce((best, r) =>
    area(r) > area(best) ? r : best,
  );

  return {
    orientation: p.portrait ? "portrait" : "landscape",
    gutter: g,
    hud: p.hud,
    table,
    center,
    hand,
    seats,
    trick: { card: hand.card, slots: [] },
    myPlate,
    actions,
  };
}

/**
 * 다른 사람 손패 뒷면 한 장의 크기. 자리 판 높이에 맞춘다(마이티·하트는 자리 판 뒤에 펼친다).
 * `kind`는 카드 모양
 */
export function fanCardSize(
  layout: Layout,
  kind: CardShape = PLAYING_SHAPE,
): Size {
  const h = Math.min(56, Math.max(30, (layout.seats[1]?.plate.h ?? 40) * 1.05));
  return { w: cardWidth(kind, h), h };
}

/**
 * 다른 사람 손패 뒷면 `index`번째(전체 `count`장)의 가운데와 기울기. 마주 앉아 보므로 그 사람의 왼쪽 끝이
 * 내 쪽에서는 오른쪽 끝이다. 손에 든 카드는 판 쪽을 향한다: 판 가운데보다 위에 앉은 사람은 자리 판 아래로,
 * 아래에 앉은 사람은 위로 펼친다
 */
export function fanSlot(
  layout: Layout,
  offset: number,
  index: number,
  count: number,
  card: Size,
): Point & { rotate: number } {
  const p = layout.seats[offset]?.plate;
  if (!p) return { x: 0, y: 0, rotate: 0 };
  const mirrored = count - 1 - index;
  const centered = mirrored - (count - 1) / 2;
  const step =
    count > 1
      ? Math.min(card.w * 0.42, (p.w * 0.85 - card.w) / (count - 1))
      : 0;
  const towardTable =
    p.y + p.h / 2 < layout.center.y + layout.center.h / 2 ? 1 : -1;
  const edge = towardTable === 1 ? p.y + p.h : p.y;
  return {
    x: p.x + p.w / 2 + centered * step,
    y: edge + towardTable * (card.h * 0.22 - Math.abs(centered) * 0.6),
    rotate: centered * 2.5 * -towardTable,
  };
}
