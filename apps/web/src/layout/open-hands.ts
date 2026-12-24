/**
 * 다시 보기에서 다른 사람 손패를 펼쳤을 때의 자리. 평소 배치에서 자리 판마다 아래나 옆에 아무것도 가리지 않고 펼칠 곳이
 * 있으면 그대로 쓰고, 한 사람이라도 없으면(좁은 휴대폰의 다섯 명, 눕힌 휴대폰 등) 한 사람을 한 칸으로 모아 위에서부터
 * 차례대로 놓는다. 한 칸은 왼쪽부터 자리 판, 펼친 패, 그 사람이 낸 카드다.
 */
import {
  computeLayout,
  type Layout,
  type LayoutInput,
  PLATE_MIN_H,
  type Point,
  type Rect,
  rectsOverlap,
  type SeatLayout,
  type Size,
} from "./compute-layout";

/** 펼친 카드 한 장이 차지하는 크기. 겹쳐 놓으면 줄의 마지막 카드가 `over`만큼 더 나온다 */
export interface Chip extends Size {
  over?: number;
}

export interface OpenHandsInput extends LayoutInput {
  /**
   * 자리를 정할 때 쓰는 내 손패 장수. 마이티·하트는 판을 시작할 때의 장수를 넘겨 카드를 낼 때마다 자리가 바뀌지 않게
   * 한다. 원카드는 손패가 늘기도 해 지금 장수를 넘기고, 자리가 바뀔 수 있다
   */
  fullHand: number;
  /** `offset`마다 자리를 잡아 둘 패 장수(0번은 쓰지 않는다) */
  counts: readonly number[];
  /** 펼친 카드 한 장이 차지하는 크기(사이 포함) */
  chip: Chip;
  /** 자리가 모자라면 카드를 겹쳐 놓을 때의 크기. 없으면 겹치지 않는다 */
  tightChip?: Chip;
  /** 낸 카드를 사람마다 놓는 게임(마이티·하트). 아니면 그 자리를 패에 준다 */
  played: boolean;
}

export interface OpenHands {
  layout: Layout;
  /** `offset`마다 펼친 패의 자리(0번과 패가 없는 사람은 null) */
  boxes: (Rect | null)[];
  /** 자리를 정한 카드 크기(`chip`이나 `tightChip`) */
  chip: Chip;
  /** 한 사람을 한 칸으로 모은 배치인가 */
  gathered: boolean;
  /** 잠깐 뜨는 효과 글자의 가운데. 모은 배치는 바닥이 한쪽으로 치우쳐 있어 화면 가운데에 띄운다 */
  effectAt: Point;
}

/** 펼친 패 상자의 안쪽 여백 */
export const OPEN_PAD = 3;
/** 모은 배치의 내 손패 몫(기본 0.24·0.2)과 칸 사이. 앞의 것으로 내 자리 판을 둘 곳이 없으면 뒤의 것을 쓴다 */
const TIGHTNESS = [
  { handShare: { landscape: 0.18, portrait: 0.16 }, gap: 4 },
  { handShare: { landscape: 0.13, portrait: 0.13 }, gap: 2 },
] as const;
/** 낸 카드의 높이: 자리 판 한 칸에 드는 크기부터, 칸이 넓으면 여기까지 */
const CARD_H = PLATE_MIN_H;
const CARD_MAX_H = 64;
/** 펼친 패 한 줄에 적어도 이만큼은 놓는다 */
const MIN_PER_LINE = 3;
/** 칸이 이보다 넓으면 자리 판과 패가 너무 떨어진다 */
const CELL_MAX_W = 460;
/** 칸 아래에 남기려는 높이: 내 자리 판, 내가 낸 카드, 바닥 카드 */
const STRIP_H = 56;
/** 가운데 더미만 두는 게임(원카드)에서 더미가 드는 가장 낮은 높이 */
const PILE_H = 80;
/** 내 자리 판에 두 줄이 드는 가장 낮은 높이 */
const MY_PLATE_H = 26;

const linesIn = (width: number, count: number, chip: Chip) => {
  const per = Math.floor((width - 2 * OPEN_PAD) / chip.w);
  return { per, lines: Math.ceil(count / Math.max(1, per)) };
};
const boxHeight = (lines: number, chip: Chip) =>
  lines === 0 ? 0 : lines * chip.h + 2 * OPEN_PAD;

/** 판을 시작할 때의 손패로 잡은 자리와, 지금 손패가 놓일 자리 */
function layoutsOf(
  input: OpenHandsInput,
  handShare: LayoutInput["handShare"] = input.handShare,
) {
  const share = handShare ? { handShare } : {};
  const at = (handCount: number) =>
    computeLayout({ ...input, ...share, handCount });
  const base = at(Math.max(input.fullHand, input.handCount));
  return { base, hand: at(input.handCount).hand };
}

export function openHandsLayout(input: OpenHandsInput): OpenHands {
  const { base, hand } = layoutsOf(input);
  const boxes = boxesBesidePlates(base, input);
  if (boxes) {
    const { x, y, w, h } = base.center;
    return {
      layout: { ...base, hand },
      boxes,
      chip: input.chip,
      gathered: false,
      effectAt: { x: x + w / 2, y: y + h / 2 },
    };
  }
  const tries = [input.chip, input.tightChip].flatMap((chip) =>
    chip ? TIGHTNESS.map((t) => gather({ ...input, chip }, t)) : [],
  );
  return (tries.find((t) => t.fits) ?? tries.at(-1)) as OpenHands;
}

/** 자리 판 아래, 오른쪽, 왼쪽 차례로 다른 것을 가리지 않는 곳에 편다. 한 사람이라도 펼 곳이 없으면 null */
function boxesBesidePlates(
  layout: Layout,
  { counts, chip, played }: OpenHandsInput,
): (Rect | null)[] | null {
  const { table, trick } = layout;
  const taken = [
    ...layout.seats.slice(1).map((s) => s.plate),
    ...(played
      ? trick.slots.map((s) => ({
          x: s.x - trick.card.w / 2,
          y: s.y - trick.card.h / 2,
          ...trick.card,
        }))
      : [layout.center]),
    layout.myPlate,
  ];
  const boxes: (Rect | null)[] = [null];
  for (const { offset, plate } of layout.seats.slice(1)) {
    const count = counts[offset] ?? 0;
    boxes[offset] = null;
    if (count === 0) continue;
    const below = boxHeight(linesIn(plate.w, count, chip).lines, chip);
    // 옆에 펼 때는 자리 판 높이 안에 들게 줄을 정한다
    const lines = Math.max(1, Math.floor((plate.h - 2 * OPEN_PAD) / chip.h));
    const w = Math.ceil(count / lines) * chip.w + 2 * OPEN_PAD;
    const h = boxHeight(Math.min(lines, count), chip);
    const box = [
      { x: plate.x, y: plate.y + plate.h + 4, w: plate.w, h: below },
      { x: plate.x + plate.w + 4, y: plate.y, w, h },
      { x: plate.x - 4 - w, y: plate.y, w, h },
    ].find(
      (b) =>
        b.x >= table.x &&
        b.x + b.w <= table.x + table.w &&
        b.y + b.h <= table.y + table.h &&
        !taken.some((r) => rectsOverlap(b, r)),
    );
    if (!box) return null;
    boxes[offset] = box;
    taken.push(box);
  }
  return boxes;
}

/** 모은 배치를 셈할 때 함께 쓰는 값 */
interface Gathering {
  input: OpenHandsInput;
  base: Layout;
  /** 칸과 바닥이 쓰는 곳 */
  table: Rect;
  gap: number;
  /** 다른 사람 수 */
  others: number;
  plateW: number;
  /** 낸 카드의 높이 ÷ 폭 */
  ratio: number;
  /** 내 손패 왼쪽에 남는 폭 */
  beside: number;
  /** 낮은 가로 화면처럼 손패 양옆이 넓은가. 칸 아래가 모자라면 내 것을 거기에 둔다 */
  sides: boolean;
}

/** 한 줄에 `columns`칸씩 나눈 모양 */
interface Grid {
  columns: number;
  /** 한 칸의 폭 */
  w: number;
  /** 펼친 패 상자의 폭 */
  box: number;
  cardH: number;
  /** 줄마다의 높이 */
  rows: number[];
}

function gather(
  input: OpenHandsInput,
  { handShare, gap }: (typeof TIGHTNESS)[number],
): OpenHands & { fits: boolean } {
  const { base, hand } = layoutsOf(input, handShare);
  const portrait = base.orientation === "portrait";
  // 판 바로 위의 막대에 첫 줄이 붙지 않게 띄운다. 원카드는 가운데 더미가 들 높이가 빠듯해 그대로 둔다
  const lead = input.played ? gap : 0;
  const beside =
    Math.min(...base.hand.slots.map((s) => s.x)) -
    base.hand.card.w / 2 -
    2 * base.gutter;
  const g: Gathering = {
    input,
    base,
    table: {
      ...base.table,
      y: base.table.y + lead,
      h: base.table.h - lead,
    },
    gap,
    others: base.seats.length - 1,
    plateW: Math.min(
      portrait ? 112 : 150,
      // 원카드는 판 안 오른쪽에 말풍선(「잡혔다!」)이 떠, 왼쪽의 장수가 가리지 않게 넓힌다
      Math.max(input.played ? 76 : 100, input.width * (portrait ? 0.24 : 0.12)),
    ),
    ratio: base.hand.card.h / base.hand.card.w,
    beside,
    sides: input.played && beside >= base.myPlate.w * 0.75,
  };
  const grid = gridOf(g);
  const { seats, boxes, card, slots } = placeCells(g, grid);
  const { myPlate, center, fits } = placeStrip(g, grid);
  // 내가 낸 카드는 바닥 왼쪽 끝에 두어, 오른쪽에 조커 무늬 같은 짧은 표시가 들게 한다
  slots[0] = {
    x: center.x + card.w / 2 + gap,
    // 바닥이 카드보다 낮으면 위 칸 대신 손패와의 사이로 내린다
    y: center.y + Math.max(card.h, center.h) / 2,
  };
  return {
    layout: { ...base, hand, seats, center, myPlate, trick: { card, slots } },
    boxes,
    chip: input.chip,
    gathered: true,
    effectAt: { x: input.width / 2, y: input.height / 2 },
    fits,
  };
}

const heightOf = (rows: readonly number[], gap: number) =>
  rows.reduce((sum, h) => sum + h + gap, 0);

/** 칸 아래가 가장 넓게 남는 칸 수를 고르고, 남는 높이를 줄마다 나눠 준다 */
function gridOf(g: Gathering): Grid {
  const { counts, chip, played } = g.input;
  const { table, gap, others } = g;
  const plan = (columns: number): Grid => {
    const w = Math.min(CELL_MAX_W, (table.w - (columns - 1) * gap) / columns);
    const cardH = w >= 360 ? CARD_MAX_H : CARD_H;
    const box =
      w -
      g.plateW -
      gap -
      (played ? cardH / g.ratio + gap : 0) -
      (chip.over ?? 0);
    const rows: number[] = [];
    for (let i = 0; i < others; i++) {
      const row = Math.floor(i / columns);
      const { lines } = linesIn(box, counts[i + 1] ?? 0, chip);
      rows[row] = Math.max(rows[row] ?? CARD_H, boxHeight(lines, chip));
    }
    return { columns, w, cardH, box, rows };
  };
  /** 칸 아래 남는 높이. 모자라면 마지막 줄의 빈칸까지 센다 */
  const roomBelow = ({ columns, rows }: Grid) => {
    const strip = table.h - heightOf(rows, gap);
    if (strip >= stripNeed(g) || g.sides || others % columns === 0)
      return strip;
    return strip + (rows.at(-1) as number) + gap;
  };
  // 한 칸씩이면 가장 좁은 휴대폰에서도 한 줄에 여섯 장이 든다
  const best = [2, 3]
    .slice(0, others - 1)
    .map(plan)
    .filter((p) => linesIn(p.box, 1, chip).per >= MIN_PER_LINE)
    .reduce((a, b) => (roomBelow(b) > roomBelow(a) ? b : a), plan(1));

  // 딴 점수 카드까지 보이는 자리 판 높이까지 키운다
  const left = table.h - heightOf(best.rows, gap);
  const spare =
    Math.max(0, left - (played ? STRIP_H : 2 * PILE_H)) / best.rows.length;
  const rows = best.rows.map((h) =>
    Math.max(h, Math.min(CARD_MAX_H, h + spare)),
  );
  return { ...best, rows };
}

/** 칸마다 왼쪽부터 자리 판, 펼친 패, 낸 카드를 놓는다 */
function placeCells(g: Gathering, { columns, w, box, rows, cardH: max }: Grid) {
  const { table, gap, plateW } = g;
  const { counts, chip } = g.input;
  const cardH = Math.min(max, ...rows);
  const card: Size = { w: cardH / g.ratio, h: cardH };
  const boxes: (Rect | null)[] = [null];
  const slots: Point[] = [{ x: 0, y: 0 }];
  const seats: SeatLayout[] = g.base.seats.map((seat) => {
    if (seat.offset === 0) return seat;
    const row = Math.floor((seat.offset - 1) / columns);
    const x = gridLeft(g, { columns, w }, (seat.offset - 1) % columns);
    const y = table.y + heightOf(rows.slice(0, row), gap);
    const h = rows[row] as number;
    const { lines } = linesIn(box, counts[seat.offset] ?? 0, chip);
    boxes[seat.offset] =
      lines === 0
        ? null
        : { x: x + plateW + gap, y, w: box, h: boxHeight(lines, chip) };
    slots[seat.offset] = { x: x + w - card.w / 2, y: y + h / 2 };
    return {
      ...seat,
      anchor: { x: x + plateW / 2, y: y + h / 2 },
      plate: { x, y, w: plateW, h: Math.min(h, CARD_MAX_H) },
    };
  });
  return { seats, boxes, card, slots };
}

/** `column`번째 칸의 왼쪽 끝 */
const gridLeft = (
  { table, gap }: Gathering,
  { columns, w }: Pick<Grid, "columns" | "w">,
  column: number,
) =>
  table.x +
  (table.w - w * columns - gap * (columns - 1)) / 2 +
  column * (w + gap);

/** 칸 아래에 꼭 남겨야 하는 높이 */
const stripNeed = ({ input }: Gathering) => (input.played ? CARD_H : PILE_H);

/** 칸 아래 남은 띠: 왼쪽에 내 자리 판, 나머지가 바닥 */
function placeStrip(
  g: Gathering,
  grid: Grid,
): { myPlate: Rect; center: Rect; fits: boolean } {
  const { base, input, table, gap, beside } = g;
  const { gutter, hand } = base;
  const top = table.y + heightOf(grid.rows, gap);
  const strip = table.y + table.h - top;
  if (g.sides && strip < CARD_H) {
    // 띠가 모자라면 손패 왼쪽에 내 자리 판, 오른쪽에 바닥
    const w = Math.min(base.myPlate.w, beside);
    const h = Math.min(CARD_H, input.height - gutter - hand.top);
    const y = input.height - gutter - h;
    return {
      myPlate: { x: gutter, y, w, h },
      center: { x: input.width - gutter - w, y, w, h },
      fits: strip >= 0,
    };
  }
  // 띠가 모자라고 마지막 줄에 빈칸이 있으면 그 칸부터 아래까지 쓴다
  const used = g.others % grid.columns;
  const beyond = used > 0 && strip < stripNeed(g);
  const x = beyond ? gridLeft(g, grid, used) : table.x;
  const y = beyond ? top - gap - (grid.rows.at(-1) as number) : top;
  const area: Rect = {
    x,
    y,
    w: table.x + table.w - x,
    h: Math.max(0, table.y + table.h - y),
  };
  // 내 자리 판을 그리지 않고 가운데 더미만 두는 게임(원카드)
  if (!input.played)
    return { myPlate: base.myPlate, center: area, fits: area.h >= PILE_H };
  const h = Math.max(MY_PLATE_H, Math.min(area.h, CARD_MAX_H));
  const plateY = table.y + table.h - h;
  const centerX = area.x + base.myPlate.w + gap;
  return {
    myPlate: { x: area.x, y: plateY, w: base.myPlate.w, h },
    center: {
      x: centerX,
      y: Math.min(plateY, area.y),
      w: area.x + area.w - centerX,
      h: Math.max(h, area.h),
    },
    fits: area.h >= MY_PLATE_H,
  };
}
