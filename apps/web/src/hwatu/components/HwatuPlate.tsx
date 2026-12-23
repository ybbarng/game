import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

/*
 * 화투 자리 판의 글(고스톱·민화투·나이롱뽕). 어느 게임이든 같은 자리에 같은 것을 둔다: 이름·선·표시, 장수, 오른쪽 끝에 점수.
 * 한 줄에 다 들어가지 않는 좁은 판은 두 줄로 나눈다. 한 줄에 모두 두면 320px에서 「선」이 붙은 이름이 「민」의 일부만
 * 보였다(2026-12-23)
 */

/** 자리 판 틀(`SeatPlateFrame`)에 줄 안쪽 배치. 두 줄로 나눈 만큼 위아래 여백을 줄여 먹은 패 크기를 지킨다 */
export const hwatuPlateClass = (narrow: boolean) =>
  narrow ? "justify-start gap-px px-1.5 py-0.5" : "justify-start gap-1 py-1.5";

/** 자리 판 글이 쓰는 높이(테두리·여백 포함). 나머지에 카드를 놓는다 */
export const hwatuPlateHeadH = (narrow: boolean) => (narrow ? 37 : 32);

/** 이름 옆 작은 표시(선, 3고, 흔들 1, 초약) */
export function PlateMark({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "shrink-0 whitespace-nowrap rounded bg-white/15 px-0.5 text-[10px] text-white/90 leading-3",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function HwatuPlateHead({
  narrow,
  seat,
  dataSeat = true,
  turn,
  name,
  dealer,
  dealerClass,
  marks,
  count,
  countMarks,
  extraMarks,
  revealed,
  lead,
  score,
}: {
  /** 두 줄로 나눈다 */
  narrow: boolean;
  seat: number;
  /** `data-seat`를 단다(화면 시험이 찾는다) */
  dataSeat?: boolean;
  turn: boolean;
  name: string;
  /** 선 */
  dealer: boolean;
  dealerClass?: string;
  /** 이름 줄의 표시 */
  marks?: ReactNode;
  /** 손패 장수. 내 자리는 손패가 보이므로 주지 않는다 */
  count?: number | undefined;
  /** 장수 줄의 표시 */
  countMarks?: ReactNode;
  /** 두 줄에 들지 않아 셋째 줄에 두는 표시 */
  extraMarks?: ReactNode;
  /** 펴 보인 손패(고스톱 흔들기). 좁은 판은 판 아래 끝에 걸쳐 놓는다 */
  revealed?: ReactNode;
  /** 이름 줄 오른쪽 끝(고스톱 지금 점수) */
  lead?: ReactNode;
  /** 장수 줄 오른쪽 끝(합계) */
  score?: ReactNode;
}) {
  const short = [...name].length <= 3;
  const who = (
    <>
      <span
        className={cn(
          "truncate font-semibold",
          narrow ? "text-[13px] leading-4" : "text-sm",
          // 세 글자까지는 자르지 않는다
          short ? "shrink-0" : "min-w-[3.25em]",
        )}
      >
        {name}
      </span>
      {dealer && (
        <PlateMark {...(dealerClass ? { className: dealerClass } : {})}>
          선
        </PlateMark>
      )}
      {marks}
    </>
  );
  const held = count !== undefined && (
    <span
      className="shrink-0 tabular-nums text-white/70"
      data-hand-count={seat}
    >
      {count}장
    </span>
  );
  const data = {
    ...(dataSeat ? { "data-seat": seat } : {}),
    "data-turn": turn || undefined,
  };
  const right = "ml-auto shrink-0 whitespace-nowrap tabular-nums text-white/80";
  if (narrow)
    return (
      <div {...data} className="flex min-w-0 flex-col gap-px">
        <div className="flex h-4 min-w-0 items-center gap-1">
          {who}
          {lead && (
            <span className={cn(right, "text-[11px] leading-4")}>{lead}</span>
          )}
        </div>
        <div className="flex h-[13px] min-w-0 items-center gap-1 text-[11px] leading-[13px]">
          {held}
          {countMarks}
          {score && <span className={right}>{score}</span>}
        </div>
        {extraMarks && <div className="flex h-3 gap-0.5">{extraMarks}</div>}
        {revealed && (
          <div className="absolute right-1.5 bottom-0 translate-y-1/2">
            {revealed}
          </div>
        )}
      </div>
    );
  return (
    <div {...data} className="flex min-w-0 items-center gap-1.5">
      {who}
      {held}
      {countMarks}
      {extraMarks}
      {revealed}
      <span className={right}>
        {lead}
        {lead && score && " · "}
        {score}
      </span>
    </div>
  );
}
