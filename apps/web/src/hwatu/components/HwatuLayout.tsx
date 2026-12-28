"use client";

import { groupByMonth, sortCards, splitCaptured } from "@game/hwatu";
import type { ReactNode } from "react";

import { cardHeight, HWATU_SHAPE } from "@/components/card-fx/kind";
import { capturedFit } from "@/hwatu/plate-plan";
import type { HwatuLayout } from "@/hwatu/table-layout";
import { cn } from "@/lib/cn";

import { HwatuCardView } from "./HwatuCard";

/*
 * 화투 판의 공통 화면 조각(docs/27): 손패, 바닥, 먹은 패, 더미.
 * 고스톱·민화투·나이롱뽕이 함께 쓴다. 판 배치(누가 어디 앉나)는 게임마다 정한다
 */

/**
 * 끌어 낼 수 있는 동안 손패에 두는 클래스. 없으면 브라우저가 위로 끄는 손가락을 화면 밀기로 가져가 끌기가 끊긴다
 * (`pointercancel`). 서양 카드는 카드(`PlayingCard`)에 둔다
 */
export const HAND_DRAG = "touch-none";

/** 위로 끌어 낼 준비가 된 카드(손을 떼면 나간다) */
export const liftedStyle = (width: number) => ({
  translate: `0 -${Math.round(width * 0.6)}px`,
});

/**
 * 손패. 달 순서로 정리해 보인다. 낼 수 있는 카드만 누를 수 있고(나머지는 흐리게), 고른 카드는 살짝 뜬다.
 * 좁은 화면에서는 겹쳐 놓는다(`overlap`)
 */
export function HwatuHand({
  ids,
  playable,
  selected = null,
  onSelect,
  width = 52,
  overlap = false,
  sorted = true,
  step,
  label = "손패",
  draggable = false,
  lifted = false,
}: {
  ids: readonly string[];
  /** 화면 읽기 이름. 복기는 남의 손패도 이 부품으로 보여, 내 손패라고 부르는 것은 판뿐이다 */
  label?: string;
  /** 낼 수 있는 카드(없으면 모두) */
  playable?: (id: string) => boolean;
  selected?: string | null;
  onSelect?: (id: string) => void;
  width?: number;
  /** 카드를 겹쳐 놓아 한 줄에 많이 보인다 */
  overlap?: boolean;
  /** 달 순서로 정리해 보인다 */
  sorted?: boolean;
  /**
   * 한 줄로 늘어놓을 때 카드 사이 간격(카드 왼쪽 끝에서 다음 카드 왼쪽 끝까지, px). 둘러앉은 판이 손패 줄 폭에
   * 맞춰 정한다(`computeLayout`의 손패 칸). 주면 줄을 바꾸지 않는다
   */
  step?: number;
  /** 카드를 손가락으로 끌어 낼 수 있다(판의 내 손패). 배우기·복기처럼 굴려 보는 화면에서는 켜지 않는다 */
  draggable?: boolean;
  /** 위로 끌어 낼 준비가 됐다(고른 카드를 더 높이 들어 올린다) */
  lifted?: boolean;
}) {
  const list = sorted ? sortCards(ids) : [...ids];
  const raised = (id: string) =>
    lifted && selected === id ? liftedStyle(width) : {};
  return (
    <section
      aria-label={label}
      data-flip-zone="hand"
      className={cn(
        "flex justify-center",
        draggable && HAND_DRAG,
        step === undefined && "flex-wrap",
        step === undefined && (overlap ? "-space-x-3" : "gap-1"),
      )}
    >
      {list.map((id, i) => {
        const can = playable ? playable(id) : true;
        return (
          <HwatuCardView
            key={id}
            id={id}
            flip={id}
            width={width}
            selected={selected === id}
            dim={!can}
            {...(step !== undefined && i > 0
              ? { style: { marginLeft: step - width, ...raised(id) } }
              : { style: raised(id) })}
            {...(onSelect && can ? { onClick: () => onSelect(id) } : {})}
          />
        );
      })}
    </section>
  );
}

/**
 * 상대 손패: 뒷면만, 장수만 보인다. 겹침은 카드 너비에 맞춘다(너비의 55%).
 * 고정 겹침은 작은 카드에서 카드보다 커져 옆 글자를 덮었다
 */
export function HwatuBacks({
  count,
  width = 28,
}: {
  count: number;
  width?: number;
}) {
  const overlap = Math.round(width * 0.55);
  return (
    <div role="img" aria-label={`뒷면 ${count}장`} className="flex">
      {Array.from({ length: count }, (_, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: 뒷면은 순서가 곧 정체다
          key={i}
          className="inline-flex"
          style={{ marginLeft: i === 0 ? 0 : -overlap }}
        >
          <HwatuCardView faceDown width={width} />
        </span>
      ))}
    </div>
  );
}

/**
 * 바닥 패. 같은 달끼리 겹쳐 한 묶음으로 보인다(짝 맞추기가 한눈에 보이게).
 * 겹침은 카드 너비에 맞추고(너비의 45%), 강조한 카드(고른 손패와 짝이 맞는 곳)는 위로 올려 누르기 쉽게 한다.
 * 고정 겹침은 휴대폰 가로처럼 카드가 작으면 아래 카드를 누를 수 없었다(민화투에서 먼저 고침)
 */
export function HwatuFloor({
  ids,
  highlight,
  onPick,
  width = 48,
  gap = 8,
}: {
  ids: readonly string[];
  /** 강조할 카드(짝이 맞는 바닥 카드) */
  highlight?: (id: string) => boolean;
  /** 바닥 카드를 고른다(같은 달이 둘일 때 어느 것을 먹을지) */
  onPick?: (id: string) => void;
  width?: number;
  /** 묶음 사이(판은 `HwatuLayout.floorGap`) */
  gap?: number;
}) {
  const groups = [...groupByMonth(ids).entries()];
  const overlap = Math.round(width * 0.45);
  return (
    <section
      aria-label="바닥"
      data-flip-zone="floor"
      className="flex flex-wrap items-start justify-center"
      style={{ gap }}
    >
      {groups.length === 0 && (
        <p className="py-6 text-sm text-white/50">바닥이 비었어요.</p>
      )}
      {groups.map(([month, cards]) => (
        <div key={month} data-month={month} className="flex">
          {cards.map((id, i) => {
            const on = highlight?.(id) ?? false;
            return (
              <span
                key={id}
                className="relative inline-flex"
                style={{
                  marginLeft: i === 0 ? 0 : -overlap,
                  zIndex: on ? 10 : i,
                }}
              >
                <HwatuCardView
                  id={id}
                  flip={id}
                  width={width}
                  highlight={on}
                  {...(onPick && on ? { onClick: () => onPick(id) } : {})}
                />
              </span>
            );
          })}
        </div>
      ))}
    </section>
  );
}

/**
 * 가운데 판 왼쪽: 더미와, 먹을 바닥 카드를 고르는 동안 그 짝이 되는 카드(뒤집은 패·낸 카드). 판이 낮으면(`pilesBeside`)
 * 둘을 나란히 놓고 카드 이름은 화면 읽기에만 남긴다
 */
export function HwatuPiles({
  layout,
  beside,
  count,
  pending,
  note,
  hidden = false,
}: {
  layout: HwatuLayout;
  /** 둘을 나란히 놓는다(`pilesBeside`) */
  beside: boolean;
  count: number;
  /** `flip`은 더미에서 날아와 이 자리에 앉는 연출의 이름(`HwatuCardView`) */
  pending?: { id: string; label: string; flip?: string } | null | undefined;
  /** 더미 아래 글(고스톱의 뻑). 두 줄까지만 자리가 있다(`pilesBeside`) */
  note?: ReactNode;
  /** 나눠 주는 연출 동안 자리만 지킨다 */
  hidden?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex shrink-0 flex-col items-center gap-1",
        hidden && "invisible",
      )}
    >
      <div
        className={cn(
          "flex items-center",
          beside ? "gap-1.5" : "flex-col gap-2",
        )}
      >
        <HwatuDeck count={count} width={layout.deck} countOnCard={beside} />
        {pending && (
          <div className="flex flex-col items-center gap-0.5 text-[10px] text-amber-200">
            <HwatuCardView
              id={pending.id}
              {...(pending.flip ? { flip: pending.flip } : {})}
              width={layout.deck}
              highlight
            />
            <span className={cn(beside && "sr-only")}>{pending.label}</span>
          </div>
        )}
      </div>
      {note}
    </div>
  );
}

/** 더미: 뒷면 한 장과 남은 장수 */
export function HwatuDeck({
  count,
  width = 44,
  countOnCard = false,
}: {
  count: number;
  width?: number;
  /** 남은 장수를 카드 아래 대신 카드 위에 적는다 */
  countOnCard?: boolean;
}) {
  return (
    <div
      role="img"
      className="relative flex flex-col items-center gap-1"
      aria-label={`더미 ${count}장`}
    >
      {count > 0 ? (
        <HwatuCardView faceDown width={width} flip="deck" />
      ) : (
        <div
          className="rounded-md border border-white/20 border-dashed"
          style={{ width, height: cardHeight(HWATU_SHAPE, width) }}
        />
      )}
      {countOnCard ? (
        <CountOnCard count={count} width={width} />
      ) : (
        <span className="text-white/70 text-xs tabular-nums">{count}장</span>
      )}
    </div>
  );
}

/** 낮은 판에서 장수를 더미 카드 아래쪽에 겹쳐 적는다. `relative`인 카드 자리 안에 둔다 */
export function CountOnCard({
  count,
  width,
  label,
}: {
  count: number;
  /** 카드 폭 */
  width: number;
  /** 화면 읽기에만 남기는 더미 이름 */
  label?: string;
}) {
  return (
    <span
      className="absolute inset-x-0 bottom-0 whitespace-nowrap rounded-b-md bg-black/75 text-center text-white tabular-nums leading-3.5"
      // 폭 24px 카드에서도 「20장」 옆이 15% 넘게 남는다
      style={{ fontSize: width < 27 ? 9 : 10 }}
    >
      {label && <span className="sr-only">{label}</span>}
      {count}장
    </span>
  );
}

/** 먹은 패를 광·열끗·띠·피로 나눈다. `count`는 묶음 이름 옆에 적는 장수 */
export function capturedGroups(
  ids: readonly string[],
  piCount: "value" | "cards",
) {
  const split = splitCaptured(ids);
  return [
    { key: "광", cards: split.gwang, count: split.gwang.length },
    { key: "열끗", cards: split.animal, count: split.animal.length },
    { key: "띠", cards: split.ribbon, count: split.ribbon.length },
    {
      key: "피",
      cards: split.pi,
      count: piCount === "value" ? split.piCount : split.pi.length,
    },
  ];
}

/**
 * 먹은 패. 광·열끗·띠·피로 나눠 겹쳐 보이고 장수를 단다.
 * 점수 계산은 게임마다 다르므로 여기서는 보이기만 한다
 */
export function HwatuCaptured({
  ids,
  width: maxWidth = 30,
  label,
  piCount = "value",
  fitWidth,
  pressable = false,
  steady = false,
}: {
  ids: readonly string[];
  width?: number;
  /** 누구의 먹은 패인가(화면 읽기 프로그램용) */
  label: string;
  /** 피 수: `value`는 쌍피를 2로(고스톱), `cards`는 장수 그대로(피가 0점인 민화투) */
  piCount?: "value" | "cards";
  /**
   * 이 폭(px) 안에 한 줄로 넣는다: 묶음 안 카드를 장수에 맞춰 더 겹친다(자리 판 안). 없으면 카드 폭의 반씩 겹치고
   * 줄을 바꾼다
   */
  fitWidth?: number;
  /** 자리 판을 누르면 펼쳐진다(`HwatuCapturedButton`). 단추처럼 테두리와 바탕을 둔다 */
  pressable?: boolean;
  /** 좁은 화면에서는 피를 처음부터 둘째 줄에 둔다. 복기에서 카드가 늘어도 아래 단추가 밀려나지 않는다 */
  steady?: boolean;
}) {
  const groups = capturedGroups(ids, piCount);
  const fit =
    fitWidth === undefined
      ? null
      : capturedFit(
          fitWidth,
          maxWidth,
          groups.map((g) => ({
            cards: g.cards.length,
            label: `${g.key} ${g.count}`,
          })),
        );
  const tight = fit?.tight ?? false;
  const width = fit?.width ?? maxWidth;
  return (
    <section
      aria-label={`${label} 먹은 패`}
      data-flip-zone="captured"
      className={cn(
        "flex items-end",
        fit ? "flex-nowrap" : "flex-wrap",
        pressable &&
          "rounded-sm bg-white/10 outline outline-white/30 outline-offset-1",
      )}
      style={{ gap: fit?.gap ?? 8 }}
    >
      {groups.map((g, at) => (
        <div
          key={g.key}
          data-captured={g.key}
          className={cn(
            "flex flex-col items-start gap-0.5",
            steady && g.key === "피" && "basis-full sm:basis-auto",
          )}
        >
          <span
            className={cn(
              "whitespace-nowrap text-white/70",
              tight ? "text-[9px] tracking-tight" : "text-[10px]",
            )}
          >
            {g.key}
            {!tight && " "}
            {g.count}
          </span>
          <div className="flex">
            {g.cards.length === 0 ? (
              <div
                className="rounded border border-white/15 border-dashed"
                style={{ width, height: cardHeight(HWATU_SHAPE, width) }}
              />
            ) : (
              g.cards.map((id, i) => (
                <HwatuCardView
                  key={id}
                  id={id}
                  flip={id}
                  width={width}
                  {...(i > 0
                    ? {
                        style: {
                          marginLeft: (fit?.steps[at] ?? width / 2) - width,
                        },
                      }
                    : {})}
                />
              ))
            )}
          </div>
        </div>
      ))}
    </section>
  );
}
