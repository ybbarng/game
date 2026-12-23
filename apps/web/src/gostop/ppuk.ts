import type { GostopView } from "@game/gostop-engine";
import { MONTH_NAMES } from "@game/hwatu";

import { textWidth } from "@/hwatu/plate-plan";
import { type HwatuLayout, PPUK_ROOM, pilesBeside } from "@/hwatu/table-layout";

/** 뻑으로 쌓인 달을 적는 글 */
export interface PpukText {
  /** 더미 아래에 한 줄씩(임자까지) */
  underDeck: string[];
  /** 판 아래 글 앞에(달만, 임자는 자리 판의 「뻑 1」로 보인다) */
  underBoard: string;
}

/** 더미 아래 글의 크기 */
const SIZE = 10;

/** 더미 아래에 짧은 두 줄이 들면 거기에, 넘치거나 판이 낮으면 판 아래 글 앞에 적는다 */
export function ppukText(
  stacks: GostopView["stacks"],
  name: (seat: number) => string,
  layout: HwatuLayout,
): PpukText {
  if (stacks.length === 0) return { underDeck: [], underBoard: "" };
  const lines = stacks.map(
    (x, i) =>
      `${i === 0 ? "뻑: " : ""}${MONTH_NAMES[x.month]}${x.owner === null ? "" : `(${name(x.owner)})`}`,
  );
  // 넓은 판은 이름이 길어도 더미 아래에 둔다. 좁은 판은 바닥 카드 자리를 남긴다
  const room = Math.max(96, layout.center.w * 0.26);
  const fits =
    lines.length <= 2 &&
    !pilesBeside(layout, PPUK_ROOM) &&
    lines.every((text) => textWidth(text, SIZE) <= room);
  return fits
    ? { underDeck: lines, underBoard: "" }
    : {
        underDeck: [],
        underBoard: `뻑: ${stacks.map((x) => MONTH_NAMES[x.month]).join(", ")}`,
      };
}
