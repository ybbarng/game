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
  type Rect,
  rectsOverlap,
  type SeatLayout,
  type Size,
} from "./compute-layout";

export interface OpenHandsInput extends LayoutInput {
  /** 판을 시작할 때의 내 손패 장수. 카드를 낼 때마다 배치가 바뀌지 않게 이 장수로 자리를 정한다 */
  fullHand: number;
  /** `offset`마다 자리를 잡아 둘 패 장수(0번은 쓰지 않는다) */
  counts: readonly number[];
  /** 펼친 카드 한 장이 차지하는 크기(사이 포함) */
  chip: Size;
  /** 낸 카드를 사람마다 놓는 게임(마이티·하트). 아니면 그 자리를 패에 준다 */
  played: boolean;
}

export interface OpenHands {
  layout: Layout;
  /** `offset`마다 펼친 패의 자리(0번과 패가 없는 사람은 null) */
  boxes: (Rect | null)[];
  /** 한 사람을 한 칸으로 모은 배치인가 */
  gathered: boolean;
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
const STRIP_H = 72;
/** 가운데 더미만 두는 게임(원카드)에서 더미가 드는 가장 낮은 높이 */
const PILE_H = 80;
/** 내 자리 판에 두 줄이 드는 가장 낮은 높이 */
const MY_PLATE_H = 26;

const linesIn = (width: number, count: number, chip: Size) => {
  const per = Math.floor((width - 2 * OPEN_PAD) / chip.w);
  return { per, lines: Math.ceil(count / Math.max(1, per)) };
};
const boxHeight = (lines: number, chip: Size) =>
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
  if (boxes) return { layout: { ...base, hand }, boxes, gathered: false };
  const [first, second] = TIGHTNESS.map((t) => gather(input, t));
  return (first?.fits ? first : second) as OpenHands;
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

function gather(
  input: OpenHandsInput,
  { handShare, gap }: (typeof TIGHTNESS)[number],
): OpenHands & { fits: boolean } {
  const { counts, chip, played } = input;
  const { base, hand: handNow } = layoutsOf(input, handShare);
  const { table, hand, gutter } = base;
  const ratio = hand.card.h / hand.card.w;
  const others = base.seats.length - 1;
  const portrait = base.orientation === "portrait";
  const plateW = Math.min(
    portrait ? 112 : 150,
    // 원카드는 판 안 오른쪽에 말풍선(「잡혔다!」)이 떠, 왼쪽의 장수가 가리지 않게 넓힌다
    Math.max(played ? 76 : 100, input.width * (portrait ? 0.24 : 0.12)),
  );

  /** `columns`칸씩 놓을 때 패 상자의 폭과 줄마다의 높이 */
  const plan = (columns: number) => {
    const w = Math.min(CELL_MAX_W, (table.w - (columns - 1) * gap) / columns);
    const cardH = w >= 360 ? CARD_MAX_H : CARD_H;
    const box = w - plateW - gap - (played ? cardH / ratio + gap : 0);
    const rows: number[] = [];
    for (let i = 0; i < others; i++) {
      const row = Math.floor(i / columns);
      const { lines } = linesIn(box, counts[i + 1] ?? 0, chip);
      rows[row] = Math.max(rows[row] ?? CARD_H, boxHeight(lines, chip));
    }
    const total = rows.reduce((sum, h) => sum + h + gap, 0);
    return { columns, w, cardH, box, rows, total };
  };
  const myW = base.myPlate.w;
  const beside =
    Math.min(...hand.slots.map((s) => s.x)) - hand.card.w / 2 - 2 * gutter;
  /** 낮은 가로 화면처럼 손패 양옆이 넓은가. 칸 아래가 모자라면 내 것을 거기에 둔다 */
  const sides = played && beside >= myW * 0.75;
  /** 칸 아래 남는 높이. 모자라면 마지막 줄의 빈칸까지 센다 */
  const need = played ? CARD_H : PILE_H;
  const roomBelow = (p: ReturnType<typeof plan>) => {
    const strip = table.h - p.total;
    if (strip >= need || sides || others % p.columns === 0) return strip;
    return strip + (p.rows.at(-1) as number) + gap;
  };
  // 한 칸씩이면 가장 좁은 휴대폰에서도 한 줄에 여섯 장이 든다
  const best = [2, 3]
    .slice(0, others - 1)
    .map(plan)
    .filter((p) => linesIn(p.box, 1, chip).per >= MIN_PER_LINE)
    .reduce((a, b) => (roomBelow(b) > roomBelow(a) ? b : a), plan(1));

  // 남는 높이는 줄마다 나눠, 딴 점수 카드까지 보이는 자리 판 높이까지 키운다
  const spare =
    Math.max(0, table.h - best.total - (played ? STRIP_H : 2 * PILE_H)) /
    best.rows.length;
  const rows = best.rows.map((h) =>
    Math.max(h, Math.min(CARD_MAX_H, h + spare)),
  );
  const cardH = Math.min(best.cardH, ...rows);
  const card: Size = { w: cardH / ratio, h: cardH };

  const left =
    table.x + (table.w - best.w * best.columns - gap * (best.columns - 1)) / 2;
  const boxes: (Rect | null)[] = [null];
  const slots = [{ x: 0, y: 0 }];
  const seats: SeatLayout[] = base.seats.map((seat) => {
    if (seat.offset === 0) return seat;
    const row = Math.floor((seat.offset - 1) / best.columns);
    const x = left + ((seat.offset - 1) % best.columns) * (best.w + gap);
    const y = rows.slice(0, row).reduce((sum, h) => sum + h + gap, table.y);
    const h = rows[row] as number;
    const { lines } = linesIn(best.box, counts[seat.offset] ?? 0, chip);
    boxes[seat.offset] =
      lines === 0
        ? null
        : { x: x + plateW + gap, y, w: best.box, h: boxHeight(lines, chip) };
    slots[seat.offset] = { x: x + best.w - card.w / 2, y: y + h / 2 };
    return {
      ...seat,
      anchor: { x: x + plateW / 2, y: y + h / 2 },
      plate: { x, y, w: plateW, h: Math.min(h, CARD_MAX_H) },
    };
  });

  // 칸 아래 남은 띠: 왼쪽에 내 자리 판, 나머지가 바닥
  const top = rows.reduce((sum, h) => sum + h + gap, table.y);
  const strip = table.y + table.h - top;
  const low = sides && strip < CARD_H;
  // 띠가 모자라고 마지막 줄에 빈칸이 있으면 그 칸부터 아래까지 쓴다
  const used = others % best.columns;
  const x0 =
    used > 0 && strip < need && !low ? left + used * (best.w + gap) : table.x;
  const area: Rect = {
    x: x0,
    y: x0 > table.x ? top - gap - (rows.at(-1) as number) : top,
    w: table.x + table.w - x0,
    h: 0,
  };
  area.h = Math.max(0, table.y + table.h - area.y);
  const place = (): { myPlate: Rect; center: Rect } => {
    // 내 자리 판을 그리지 않고 가운데 더미만 두는 게임(원카드)
    if (!played) return { myPlate: base.myPlate, center: area };
    if (low) {
      const w = Math.min(myW, beside);
      const h = Math.min(CARD_H, input.height - gutter - hand.top);
      const y = input.height - gutter - h;
      return {
        myPlate: { x: gutter, y, w, h },
        center: { x: input.width - gutter - w, y, w, h },
      };
    }
    const h = Math.max(MY_PLATE_H, Math.min(area.h, CARD_MAX_H));
    const x = area.x + myW + gap;
    const y = table.y + table.h - h;
    return {
      myPlate: { x: area.x, y, w: myW, h },
      center: {
        x,
        y: Math.min(y, area.y),
        w: area.x + area.w - x,
        h: Math.max(h, area.h),
      },
    };
  };
  const { myPlate, center } = place();
  // 내가 낸 카드는 바닥 왼쪽 끝에 두어, 오른쪽에 조커 무늬 같은 짧은 표시가 들게 한다
  slots[0] = {
    x: center.x + card.w / 2 + gap,
    // 바닥이 카드보다 낮으면 위 칸 대신 손패와의 사이로 내린다
    y: center.y + Math.max(card.h, center.h) / 2,
  };
  return {
    layout: {
      ...base,
      hand: handNow,
      seats,
      center,
      myPlate,
      trick: { card, slots },
    },
    boxes,
    gathered: true,
    fits: low ? strip >= 0 : area.h >= (played ? MY_PLATE_H : PILE_H),
  };
}
