"use client";

import type { ComponentProps, ReactNode } from "react";

import type { Rect } from "@/layout/compute-layout";
import { cn } from "@/lib/cn";

import { at, HWATU_PRIMARY, HWATU_SECONDARY } from "./HwatuTable";

/** 단추 칸이 이보다 좁으면 두 줄로 채워 놓는다(제 폭으로 늘어놓으면 단추 셋이 세 줄이 된다) */
const NARROW_W = 170;

/**
 * 내 단추 칸. 넓으면 단추를 제 폭으로 늘어놓는다. 좁으면 첫 줄에 확정 단추와 「무르기」를 나란히, 다음 줄에 글이 긴
 * 단추를 통째로 놓아, 셋이 떠도 두 줄(84px)이다
 */
export function HwatuActions({
  rect,
  children,
}: {
  rect: Rect;
  children: ReactNode;
}) {
  const narrow = rect.w < NARROW_W;
  return (
    <div
      data-actions
      data-narrow={narrow || undefined}
      className={cn(
        "group/act absolute flex flex-wrap content-center items-center justify-center",
        narrow ? "gap-1" : "gap-2",
      )}
      style={at(rect)}
    >
      {children}
    </div>
  );
}

/** 좁은 칸에서의 자리 */
const NARROW_CELL = {
  /** 고른 카드를 내거나 버리는 단추, 「스톱」 */
  confirm: "group-data-narrow/act:order-1 group-data-narrow/act:flex-1",
  /** 「무르기」 */
  undo: "group-data-narrow/act:order-2 group-data-narrow/act:flex-1",
  /** 글이 긴 단추: 한 줄을 다 쓴다 */
  wide: "group-data-narrow/act:order-3 group-data-narrow/act:basis-full",
} as const;

/** 단추 칸의 단추 하나. 좁은 칸에서도 높이 40px를 지킨다 */
export function HwatuAct({
  cell,
  primary = false,
  className,
  ...props
}: Omit<ComponentProps<"button">, "type"> & {
  cell: keyof typeof NARROW_CELL;
  /** 가장 눈에 띄는 단추(노란 바탕) */
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      className={cn(
        primary ? HWATU_PRIMARY : HWATU_SECONDARY,
        "break-keep group-data-narrow/act:h-10 group-data-narrow/act:px-0.5 group-data-narrow/act:py-0 group-data-narrow/act:text-[13px] group-data-narrow/act:leading-4",
        NARROW_CELL[cell],
        className,
      )}
      {...props}
    />
  );
}
