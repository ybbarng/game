"use client";

import type { Card } from "@game/mighty-engine";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { shownMoney } from "@/game/shown-money";
import { cardLabel } from "@/game/terms";
import { plateRows, type Rect } from "@/layout/compute-layout";
import type { TagPlace } from "@/layout/status-tags";
import { cn } from "@/lib/cn";
import { minusOnly } from "@/lib/signed";
import { SuitText } from "./SuitText";

import { Term } from "./TermHint";

interface SeatPlateProps {
  rect: Rect;
  name: string;
  handCount: number;
  /** 지금 차례 */
  active: boolean;
  /** 마이티: 딴 점수 카드(null이면 장수만). 주지 않으면 점수 카드 줄이 없다 */
  points?: Card[] | null;
  pointCount?: number;
  /** 둘이 하는 마이티: 점수 카드 대신 턴을 이긴 카드를 턴마다 한 장씩 받는다 */
  countsTricks?: boolean;
  /** 마이티 돈(10배로 보인다). 주지 않거나 null이면 돈 줄을 숨긴다 */
  money?: number | null;
  declarer?: boolean;
  friend?: boolean;
  /** 이번 판을 이끄는 쪽(마이티 주공 편) */
  ruling?: boolean;
  /** 선(먼저 내는 사람) */
  leader?: boolean;
  /** 탈락 */
  dead?: boolean;
  /** 온라인 대전에서 연결이 끊겨 컴퓨터가 대신 두는 중 */
  offline?: boolean;
  /** 멘탈 포커 판: 컴퓨터가 대신할 수 없어 돌아오기를 기다린다 */
  waiting?: boolean;
  /** 게임이 끝났다: 연결이 끊긴 사람을 기다리지도 대신하지도 않는다 */
  ended?: boolean;
  /** 내 기기가 이 자리의 부정을 찾았다 */
  accused?: boolean;
  bubble?: ReactNode;
  /** 포기했거나 다른 사람에게 밀린 공약 */
  bubbleDim?: boolean;
  /** 점수 카드를 글자 대신 장수로만 보인다 */
  compact?: boolean;
  /** 내 자리: 손패가 보이므로 장수를 뺀다 */
  mine?: boolean;
  /** 이름 옆에 더 붙일 표(예: 하트 넘기기를 골랐다는 ✓) */
  badges?: ReactNode;
  /** 장수 줄 오른쪽 끝에 보일 셈(하트 합 점수). 마이티는 이 자리에 돈이 온다 */
  total?: string;
  /**
   * 점수 카드 자리에 게임마다 보일 것(하트 이번 판 점수, 원카드 차례·등수). 주면 마이티 점수 카드 대신 이것을
   * 그린다. 글자 크기는 판이 정한다
   */
  extra?: ReactNode;
  /** 화면 읽기·시험용 이름표(예: 「민준 자리」) */
  label?: string;
  /** 자리 번호. 주면 판에 `data-seat`·`data-turn`, 장수에 `data-count`를 단다(화면 시험이 찾는다) */
  seat?: number;
  /** 연결이 끊겼을 때 보일 글(기본은 컴퓨터가 대신하는지·기다리는지) */
  offlineLabel?: string;
  /** 끊김·부정 감지 표를 다는 자리(`statusTags`) */
  tagPlace?: TagPlace;
  /** 끊김 표를 짧은 글로 쓴다 */
  shortTag?: boolean;
  /** 판 틀에 더할 class(예: 파산한 자리를 흐리게) */
  className?: string;
}

function isRed(card: Card): boolean {
  return card.startsWith("H") || card.startsWith("D");
}

/**
 * 자리 판(마이티·하트·원카드 공통). 어느 게임이든 같은 자리에 같은 것을 둔다: 첫 줄 이름·선(✓), 둘째 줄 장수와
 * 오른쪽 끝 돈(하트는 합), 그 아래 주공·프렌드(넓은 판은 이름 옆)와 딴 점수 카드(다른 게임은 `extra`).
 * 다른 사람 손패 뒷면은 판 쪽이 자리 판 뒤에 펼친다(`fanSlot`)
 */
export function SeatPlate(props: SeatPlateProps) {
  const { rect } = props;
  const pointCount = props.pointCount ?? 0;
  const money = props.money ?? null;
  const mine = props.mine ?? false;
  const { stacked, cards, density } = plateRows(rect, mine);
  // 줄 높이를 글자에 맞춘 남의 자리 판
  const dense = !mine && density !== "roomy";
  const tight = density === "tight";
  // 낮은 내 자리 판은 장수가 없으니 점수를 돈과 한 줄에 둔다(두 줄).
  const inline = mine && !cards;
  // 점수 카드 그림이 들지 않는 남의 자리 판은 늘 석 줄이고, 비어 있는 줄도 높이를 지킨다. 「차례」·「주공」·첫 점수가
  // 붙어도 이름과 장수가 움직이지 않는다. 남는 높이는 줄 사이와 위아래에 고르게 나눈다
  const fixed = dense && !cards;
  const tagged = stacked && Boolean(props.declarer || props.friend);
  const shortName = [...props.name].length <= 3;
  const total =
    props.total ?? (money !== null ? minusOnly(shownMoney(money), 0) : null);
  const tagClass = cn(
    "shrink-0 whitespace-nowrap rounded px-1 text-[10px] text-black no-underline",
    dense && "leading-3",
    (tight || fixed) && "leading-none",
  );
  const side = (
    <>
      {props.declarer && (
        <Term id="declarer" className={cn(tagClass, "bg-amber-400")}>
          주공
        </Term>
      )}
      {props.friend && (
        <Term id="friend" className={cn(tagClass, "bg-sky-300")}>
          프렌드
        </Term>
      )}
    </>
  );
  const wonLabel = (n: number) =>
    props.countsTricks ? `${n}턴 이김` : `점수 ${n}장`;
  const detail =
    props.extra !== undefined ? (
      props.extra
    ) : props.points == null || props.compact || !cards ? (
      <span className={inline ? "opacity-70" : "opacity-80"}>
        {pointCount > 0 ? wonLabel(pointCount) : ""}
      </span>
    ) : (
      <PointCards cards={props.points} label={wonLabel(props.points.length)} />
    );
  const lineClass = cn(
    "flex items-center justify-between gap-1 whitespace-nowrap text-[11px] tabular-nums",
    dense && "gap-0.5 leading-3",
    inline && "text-[10px]",
    tight && "text-[10px] leading-none",
    fixed && "h-[11px] shrink-0 leading-none",
  );
  return (
    <SeatPlateFrame
      rect={rect}
      ruling={props.ruling ?? false}
      active={props.active}
      dead={props.dead ?? false}
      accused={props.accused ?? false}
      offline={props.offline ?? false}
      waiting={props.waiting ?? false}
      ended={props.ended ?? false}
      bubble={props.bubble ?? null}
      bubbleDim={props.bubbleDim ?? false}
      {...(props.label ? { label: props.label } : {})}
      {...(props.offlineLabel ? { offlineLabel: props.offlineLabel } : {})}
      {...(props.tagPlace ? { tagPlace: props.tagPlace } : {})}
      shortTag={props.shortTag ?? false}
      className={cn(
        // 줄이 늘어도 이름·장수 줄이 움직이지 않게 위부터 쌓는다. 두 줄뿐인 낮은 내 판만 위아래로 벌린다
        !inline && "justify-start",
        mine && "px-1.5",
        mine && tight && "justify-center gap-px py-0 leading-none",
        dense && "gap-px px-1.5 py-0",
        dense && cards && "pt-0.5",
        fixed && "justify-evenly gap-0",
        props.className,
      )}
      {...(props.seat === undefined
        ? {}
        : { seat: props.seat, turn: props.active })}
    >
      <div
        className={cn("flex items-center gap-1", fixed && "h-[13px] shrink-0")}
      >
        <span
          className={cn(
            "font-semibold",
            // 줄 높이를 줄인 판에서 넘침을 자르면 글자 위아래가 깎인다
            mine && tight ? "shrink-0" : "truncate",
            dense && (fixed ? "leading-[13px]" : "leading-[15px]"),
            // 세 글자까지는 자르지 않는다. 내 자리 이름은 「나」 한 글자다
            mine || shortName ? "shrink-0" : "min-w-[3.5em]",
          )}
        >
          {props.name}
        </span>
        {!stacked && side}
        {props.leader && (
          <Term
            id="lead"
            className={cn(
              "shrink-0 whitespace-nowrap rounded bg-white/20 px-1 text-[10px] no-underline",
              dense && "leading-3",
              stacked && "px-0.5",
            )}
          >
            선
          </Term>
        )}
        {props.badges}
      </div>
      <div className={lineClass}>
        {!mine && (
          <span className="opacity-80" data-count={props.seat}>
            {props.dead ? "탈락" : `${props.handCount}장`}
          </span>
        )}
        {inline ? detail : mine && <span />}
        {total !== null && <span className="opacity-70">{total}</span>}
      </div>
      {tagged && !fixed && <div className="flex items-center">{side}</div>}
      {/* 주공과 공개된 프렌드 앞에는 점수 카드가 쌓이지 않아(엔진 `finishTrick`) 표시와 점수가 한 줄을 나눠 쓴다 */}
      {!inline && (
        <div className={lineClass}>{tagged && fixed ? side : detail}</div>
      )}
    </SeatPlateFrame>
  );
}

/**
 * 딴 점수 카드 한 줄. 줄에 다 들어가지 않으면 뒤쪽 카드를 말없이 자르는 대신 `label`(「점수 N장」)로 바꿔 몇 장인지 늘 보인다.
 * 카드 폭은 무늬 표기 설정과 글꼴마다 달라 그려서 잰다
 */
function PointCards({ cards, label }: { cards: Card[]; label: string }) {
  const row = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(true);
  useLayoutEffect(() => {
    const el = row.current;
    if (el) setFits(el.scrollWidth <= el.clientWidth);
  });
  return (
    <div
      ref={row}
      className="relative flex h-4 min-w-0 flex-1 flex-nowrap items-center gap-0.5 overflow-hidden"
    >
      {cards.map((card) => (
        <span
          key={card}
          aria-hidden={!fits}
          className={cn(
            "shrink-0 whitespace-nowrap rounded bg-white px-0.5 text-[10px] leading-4 font-semibold",
            isRed(card) ? "text-red-600" : "text-black",
            !fits && "invisible",
          )}
        >
          <SuitText text={cardLabel(card)} />
        </span>
      ))}
      {!fits && <span className="absolute left-0 opacity-80">{label}</span>}
    </div>
  );
}

/**
 * 자리 판 둘레에 뜨는 표(연결 끊김·부정 감지·말풍선). 위아래에 두면 판 가운데에 맞추되, 화면 끝 자리에서 화면 밖으로
 * 나가면 나간 만큼 안쪽으로 옮긴다. 긴 채팅은 화면 폭 안에서 줄을 바꾼다
 */
function PlateTag({
  rect,
  beside = false,
  className,
  title,
  children,
}: {
  rect: Rect;
  /** 판 옆에 둔다(가운데로 맞추지 않는다) */
  beside?: boolean;
  className: string;
  title?: string;
  children: ReactNode;
}) {
  const tag = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = tag.current;
    const stage = el?.parentElement?.offsetParent;
    if (!el || !stage) return;
    if (beside) {
      el.style.marginLeft = "";
      return;
    }
    const half = el.offsetWidth / 2 + 4;
    const middle = rect.x + rect.w / 2;
    const inside = Math.max(half, Math.min(stage.clientWidth - half, middle));
    el.style.marginLeft = `${inside - middle}px`;
  });
  return (
    <div
      ref={tag}
      data-plate-tag
      title={title}
      className={cn(
        "absolute w-max max-w-[min(14rem,calc(100vw-1rem))] wrap-anywhere break-keep text-center shadow",
        !beside && "left-1/2 -translate-x-1/2",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** 끊김·부정 감지 표의 자리. 판과의 틈 3px은 `layout/status-tags.ts`의 `TAG_GAP`이다 */
const TAG_PLACES: Record<TagPlace, string> = {
  above: "bottom-[calc(100%+3px)]",
  below: "top-[calc(100%+3px)]",
  right: "top-0 left-[calc(100%+3px)]",
  left: "top-0 right-[calc(100%+3px)]",
  inside: "bottom-0",
};

interface SeatPlateFrameProps {
  rect: Rect;
  /** 이번 판을 이끄는 사람(마이티 주공 쪽) */
  ruling?: boolean;
  /** 지금 차례 */
  active: boolean;
  dead?: boolean;
  accused?: boolean;
  offline?: boolean;
  waiting?: boolean;
  ended?: boolean;
  bubble?: ReactNode;
  bubbleDim?: boolean;
  children: ReactNode;
  /** 화면 읽기·시험용 이름표(예: 「민준 자리」) */
  label?: string;
  /** 판 안 내용 배치(기본: 위아래로 벌려 놓기) */
  className?: string;
  /** 연결이 끊겼을 때 보일 글 */
  offlineLabel?: string;
  /** 끊김·부정 감지 표를 다는 자리(기본은 판 위) */
  tagPlace?: TagPlace;
  /** 끊김 표를 짧은 글로 쓴다 */
  shortTag?: boolean;
  /** 자리 번호(`data-seat`)와 차례(`data-turn`) 표시 */
  seat?: number;
  turn?: boolean;
}

/**
 * 둘러앉은 판의 자리 판 틀(마이티·화투 공통): 놓일 자리, 차례 빛, 탈락·부정 감지·연결 끊김 표, 말풍선.
 * 안의 내용(이름·장수·딴 카드)은 게임마다 넣는다
 */
export function SeatPlateFrame(props: SeatPlateFrameProps) {
  const { rect } = props;
  const place = props.tagPlace ?? "above";
  const beside = place === "right" || place === "left";
  // 표가 판 아래에 있으면 말풍선을 표 아래로 내린다
  const bubbleUnderTag =
    place === "below" && Boolean(props.accused || props.offline);
  return (
    <div
      {...(props.label ? { role: "region", "aria-label": props.label } : {})}
      data-seat={props.seat}
      data-turn={props.turn || undefined}
      className={cn(
        "absolute flex flex-col justify-between overflow-visible rounded-xl border px-2 py-1 text-xs shadow-lg backdrop-blur-sm transition-[box-shadow,background-color,opacity] duration-300",
        props.ruling
          ? "border-amber-300/70 bg-amber-950/70"
          : "border-white/15 bg-black/45",
        props.active &&
          "shadow-[0_0_0_2px_#fde68a,0_0_20px_2px_rgba(253,230,138,0.55)]",
        props.dead && "opacity-40",
        props.accused &&
          "border-rose-400 shadow-[0_0_0_2px_#fb7185,0_0_22px_4px_rgba(244,63,94,0.6)]",
        props.className,
      )}
      // 손패 뒷면(z 1~13)보다 위, 바닥 카드(z 100~)보다 아래에 둔다.
      style={{
        left: rect.x,
        top: rect.y,
        width: rect.w,
        height: rect.h,
        // 말풍선이 있는 동안만 바닥 카드 위로 올려 글이 카드에 가리지 않게 한다(행동 패널 200보다는 아래).
        zIndex: props.bubble ? 150 : 20,
      }}
    >
      {props.children}
      {props.accused ? (
        <PlateTag
          rect={rect}
          beside={beside}
          className={cn(
            TAG_PLACES[place],
            "rounded-full bg-rose-600 px-2 py-0.5 font-bold text-[10px]",
          )}
          title="이 자리에서 규칙 위반이나 조작을 찾았어요"
        >
          ⚠ 부정 감지
        </PlateTag>
      ) : (
        props.offline && (
          <PlateTag
            rect={rect}
            beside={beside}
            className={cn(
              TAG_PLACES[place],
              "rounded-full bg-rose-600 px-2 py-0.5 font-semibold text-[10px]",
            )}
            title={
              props.ended
                ? "연결이 끊겼어요."
                : props.waiting
                  ? "연결이 끊겼어요. 이 사람 카드는 이 사람만 열 수 있어 돌아오기를 기다려요."
                  : "연결이 끊겨 컴퓨터가 대신 둬요."
            }
          >
            {props.offlineLabel ??
              (props.ended || props.shortTag
                ? "연결 끊김"
                : props.waiting
                  ? "연결 끊김 · 기다리는 중"
                  : "연결 끊김 · 컴퓨터가 대신")}
          </PlateTag>
        )
      )}
      {props.bubble && (
        <PlateTag
          rect={rect}
          className={cn(
            // 말풍선은 읽기만 하는 글이라 그 아래 카드를 누를 수 있게 둔다
            "pointer-events-none translate-y-full rounded-xl px-2 py-0.5 font-bold text-xs transition-opacity",
            bubbleUnderTag ? "-bottom-7" : "-bottom-3",
            props.bubbleDim
              ? "bg-white/60 text-black/60"
              : "bg-white text-black",
          )}
        >
          {typeof props.bubble === "string" ? (
            <SuitText text={props.bubble} />
          ) : (
            props.bubble
          )}
        </PlateTag>
      )}
    </div>
  );
}
