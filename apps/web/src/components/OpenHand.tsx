import type { ReactNode } from "react";

import type { Rect } from "@/layout/compute-layout";
import { type Chip, OPEN_PAD } from "@/layout/open-hands";
import { CardChip } from "@/review/CardChip";

/** 마이티·하트 카드 칩 한 장이 차지하는 크기(사이 1px 포함). 무늬 이름은 첫 글자로 줄여 「스10」이 가장 넓다 */
export const OPEN_CHIP: Chip = { w: 28, h: 19 };

/**
 * 다시 보기에서 펼친 다른 사람 손패. 손패 뒷면은 자리 판 뒤에 작게 깔려 앞면으로 바꿔도 안 보여서,
 * `openHandsLayout`이 정한 자리에 카드 칩으로 늘어놓는다. 마이티·하트 카드가 아니면(원카드) `renderCard`로
 * 한 장씩 그린다
 */
export function OpenHand({
  owner,
  cards,
  rect,
  chip = OPEN_CHIP,
  renderCard,
}: {
  /** 누구의 패인지(화면 읽기용 이름) */
  owner: string;
  cards: readonly string[];
  /** 자리와 폭. 높이는 카드 줄 수대로다 */
  rect: Pick<Rect, "x" | "y" | "w">;
  /** 카드 한 장이 차지하는 크기(사이 포함). 카드보다 좁으면 겹쳐 놓는다 */
  chip?: Chip;
  /** 카드 한 장 그리기. 없으면 마이티 카드 칩(`CardChip`) */
  renderCard?: (card: string) => ReactNode;
}) {
  if (cards.length === 0) return null;
  return (
    // biome-ignore lint/a11y/useSemanticElements: 입력 칸 묶음(fieldset)이 아니라 카드 묶음이다
    <div
      data-open-hand
      role="group"
      aria-label={`${owner}의 패`}
      className="pointer-events-none absolute z-[120] flex flex-wrap rounded-lg bg-black/55"
      style={{ left: rect.x, top: rect.y, width: rect.w, padding: OPEN_PAD }}
    >
      {cards.map((card) => (
        <span
          key={card}
          className="inline-flex shrink-0 [&>[data-card-chip]]:h-full [&>[data-card-chip]]:w-full [&>[data-card-chip]]:px-0 [&>[data-card-chip]]:text-center [&>[data-card-chip]]:leading-[18px]"
          style={{
            width: chip.w,
            height: chip.h,
            paddingRight: 1,
            paddingBottom: 1,
          }}
        >
          {renderCard ? renderCard(card) : <CardChip card={card} short />}
        </span>
      ))}
    </div>
  );
}
