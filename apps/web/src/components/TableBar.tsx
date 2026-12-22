import type { ReactNode } from "react";

import type { Rect } from "@/layout/compute-layout";
import { cn } from "@/lib/cn";

/**
 * 카드 판 위 상태 막대(마이티·하트·원카드). 가로 화면은 한 줄(제목·정보·수·단추)로 둔다.
 * 세로 화면(`stacked`)은 제목과 단추를 첫 줄, 정보와 수를 둘째 줄에 둔다. 한 줄에 모두 두면 320px에서 단추가 다음 줄로
 * 넘어가거나 정보가 「1판 · …」로 잘렸다(2026-12-23)
 */
export function TableBar({
  rect,
  stacked,
  title,
  info,
  count,
  className,
  children,
}: {
  rect: Rect;
  stacked: boolean;
  /** 공약이나 게임 이름 */
  title: ReactNode;
  /** 판 정보. 자리가 모자라면 한 줄 막대는 줄임표로 줄이고, 두 줄 막대는 한 줄 더 쓴다 */
  info: ReactNode;
  /** 줄이지 않는 수(남은 점수, 내 점수, 내 장수) */
  count: ReactNode;
  className?: string;
  /** 오른쪽 단추들 */
  children: ReactNode;
}) {
  // 단추의 넓힌 누르는 자리(44px)가 잘리지 않게 막대는 넘침을 자르지 않는다. 긴 글은 각 칸이 줄임표로 줄인다
  const box = cn(
    "absolute flex whitespace-nowrap rounded-xl bg-black/35 px-3 text-sm",
    className,
  );
  const style = { left: rect.x, top: rect.y, width: rect.w, height: rect.h };
  if (stacked)
    return (
      <div
        data-table-bar
        // 가장 긴 공약 이름(무늬 표기 「이름」의 「다이아몬드 20」)과 온라인의 「채팅」 단추까지 320px 한 줄에 들도록
        // 막대와 단추의 여백을 좁힌다
        className={cn(box, "flex-col justify-center gap-0.5 px-2")}
        style={style}
      >
        <div className="flex items-center gap-1.5 max-[359px]:[&>button]:px-1">
          <span className="min-w-0 flex-1 truncate">{title}</span>
          {children}
        </div>
        {/* 이름이 길면 정보가 수 아래로 한 줄 더 이어진다. 막대 높이에는 그 두 줄까지 들어간다 */}
        <div
          data-table-bar-info
          className="wrap-anywhere max-h-[2lh] overflow-hidden whitespace-normal break-keep text-xs leading-tight max-[359px]:text-[11px]"
        >
          <span className="float-right ml-2 whitespace-nowrap tabular-nums">
            {count}
          </span>
          <span className="opacity-80">{info}</span>
        </div>
      </div>
    );
  return (
    <div data-table-bar className={cn(box, "items-center gap-2")} style={style}>
      <span className="shrink-0">{title}</span>
      <span className="min-w-0 flex-1 truncate opacity-80">{info}</span>
      <span className="shrink-0 tabular-nums">{count}</span>
      {children}
    </div>
  );
}
