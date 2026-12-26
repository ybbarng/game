import type { ReactNode } from "react";

import { AWAY_LABEL, AWAY_SHORT } from "@/components/away-tag";
import {
  MIN_NAME_EM,
  type PlatePlan,
  type PlateText,
} from "@/hwatu/plate-plan";
import { cn } from "@/lib/cn";

/*
 * 화투 자리 판의 글(고스톱·민화투·나이롱뽕). 어느 게임이든 같은 자리에 같은 것을 둔다: 이름·선·표시, 장수, 오른쪽 끝에 점수.
 * 몇 줄로 나눌지는 `platePlan`이 정한다
 */

/** 자리 판 틀(`SeatPlateFrame`)에 줄 안쪽 배치. 여러 줄이면 위아래 여백을 줄여 먹은 패 크기를 지킨다 */
export const hwatuPlateClass = (plan: PlatePlan) =>
  plan.rows === 1
    ? "justify-start gap-1 py-1.5"
    : "justify-start gap-px px-1.5 py-0.5";

/** 이름 옆 작은 표시(선, 연결 끊김, 3고, 흔들 1, 초약) */
function PlateMark({
  small,
  className,
  children,
}: {
  small: boolean;
  className?: string | undefined;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "shrink-0 whitespace-nowrap rounded bg-white/15 text-[10px] text-white/90",
        small ? "px-0.5 leading-3" : "px-1",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function HwatuPlateHead({
  plan,
  text,
  seat,
  dataSeat = true,
  turn,
  dealerClass,
  markClass,
  revealed,
  lead,
  score,
}: {
  plan: PlatePlan;
  /** `plan`을 정한 글 */
  text: PlateText;
  seat: number;
  /** `data-seat`를 단다(화면 시험이 찾는다) */
  dataSeat?: boolean;
  turn: boolean;
  dealerClass?: string;
  markClass?: string;
  /** 펴 보인 손패(고스톱 흔들기) */
  revealed?: ReactNode;
  /** `text.lead`를 그린 것 */
  lead?: ReactNode;
  /** `text.score`를 그린 것 */
  score: ReactNode;
}) {
  const small = plan.rows > 1;
  const marks = (list: readonly string[]) =>
    list.map((t) => (
      <PlateMark
        key={t}
        small={small}
        className={
          t === AWAY_LABEL || t === AWAY_SHORT
            ? "bg-rose-600 font-semibold text-white"
            : markClass
        }
      >
        {t}
      </PlateMark>
    ));
  // 세 글자까지는 자르지 않는다
  const short = [...text.name].length <= 3;
  const who = (
    <>
      <span
        className={cn(
          "truncate font-semibold",
          small ? "text-[13px] leading-4" : "text-sm",
          short && "shrink-0",
        )}
        style={short ? undefined : { minWidth: `${MIN_NAME_EM}em` }}
      >
        {text.name}
      </span>
      {text.dealer && (
        <PlateMark small={small} className={dealerClass}>
          선
        </PlateMark>
      )}
      {marks(plan.first)}
    </>
  );
  const held = text.count !== undefined && (
    <span
      className="shrink-0 tabular-nums text-white/70"
      data-hand-count={seat}
    >
      {text.count}장
    </span>
  );
  const data = {
    ...(dataSeat ? { "data-seat": seat } : {}),
    "data-turn": turn || undefined,
  };
  const right = "ml-auto shrink-0 whitespace-nowrap tabular-nums text-white/80";
  const below = plan.hang && revealed && (
    <div className="absolute top-full right-1.5">{revealed}</div>
  );
  if (small)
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
          {marks(plan.second)}
          <span className={right}>{score}</span>
        </div>
        {plan.third.length > 0 && (
          <div className="flex h-3 gap-0.5">{marks(plan.third)}</div>
        )}
        {below}
      </div>
    );
  return (
    <div {...data} className="flex min-w-0 items-center gap-1.5">
      {who}
      {held}
      {!plan.hang && revealed}
      <span className={right}>
        {lead}
        {lead && " · "}
        {score}
      </span>
      {below}
    </div>
  );
}
