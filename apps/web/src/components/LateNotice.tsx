"use client";

import { type Clock, realClock } from "@game/fair-play/clock";
import { useEffect } from "react";

import { cn } from "@/lib/cn";
import { useLateNotice } from "@/net/late-notice";

import { KeepJosa } from "./KeepJosa";
import { afterSeen } from "./lobby-change";

/** 알림을 보이는 시간. 규칙과 방 종류가 함께 바뀐 가장 긴 글도 읽을 수 있게 둔다 */
export const LATE_NOTICE_MS = 6_000;

/**
 * 온라인 판의 첫 화면: 방장이 시작 직전에 바꾼 것. 화면이 보이는 동안 `LATE_NOTICE_MS`가 지나면 사라진다.
 * 판을 가리지 않게 누르기는 아래로 보낸다. `floating`이면 판 위에 띄운다
 */
export function LateNotice({
  floating = false,
  clock = realClock,
}: {
  floating?: boolean;
  clock?: Clock;
}) {
  const text = useLateNotice((s) => s.text);
  useEffect(() => {
    if (!text) return;
    return afterSeen(clock, LATE_NOTICE_MS, () =>
      useLateNotice.setState({ text: null }),
    );
  }, [text, clock]);
  if (!text) return null;
  return (
    <div
      role="status"
      data-late-notice
      className={cn(
        "wrap-anywhere pointer-events-none! mx-auto w-fit max-w-[92%] break-keep rounded-2xl bg-black/85 px-4 py-3 text-center text-sm shadow-2xl",
        floating && "absolute inset-x-0 top-16 z-[350]",
      )}
    >
      <KeepJosa text={text} />
    </div>
  );
}
